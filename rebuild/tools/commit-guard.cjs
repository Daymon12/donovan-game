'use strict';
// The funnel's door: git runs this before every commit in the repo (tools/git-hooks/). Commits that touch nothing in rebuild/
// pass straight through, so the old game keeps working as before. A commit that touches rebuild/ must:
//   1. hold only rebuild/ files (plus the harness wiring in WIRING), so each rebuild commit is about the rebuild alone;
//   2. have everything in rebuild/ staged, so the checks see exactly what gets committed;
//   3. pass node rebuild/tools/check.cjs (the gate and every test);
//   4. be named "Rebuild R<n>: <what changed>" for a step in memory/plan.yaml that is doing or done;
//   5. come after every failed check that teaches something new has been reviewed (logged in memory/problems.yaml,
//      reviewed: moved on). Known gate rules and tests being written pass by themselves (problems.cjs needsReview).
// Every verdict is logged to rebuild/memory/log/gate.jsonl (local, out of git), so it shows what the funnel caught.
// Usage (git hooks only): node rebuild/tools/commit-guard.cjs pre | msg <message file>
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { readPlan, stepById } = require('./plan-file.cjs');
const { runAll } = require('./check.cjs');
const { needsReview } = require('./problems.cjs');
const { repoLayout } = require('./layout.cjs');

const ROOT = path.resolve(__dirname, '..');
const layout = repoLayout(ROOT);
const WIRING = new Set(['.claude/settings.json', '.gitignore']);
const MESSAGE = /^Rebuild (R\d+): (\S.{7,})$/;

const git = args => spawnSync('git', ['-C', layout.repo, ...args], { encoding: 'utf8' }).stdout || '';
const staged = () => git(['diff', '--cached', '--name-only', '-z']).split('\0').filter(Boolean);

function log(entry) {
  const dir = path.join(ROOT, 'memory', 'log');
  fs.mkdirSync(dir, { recursive: true });
  fs.appendFileSync(path.join(dir, 'gate.jsonl'), JSON.stringify({ time: new Date().toISOString(), ...entry }) + '\n');
}

// Rule 1 and 2. Returns the reasons the commit may not go ahead ([] = fine).
function shapeProblems(files, statusLines, prefix = 'rebuild/') {
  const out = [];
  const others = files.filter(f => !f.startsWith(prefix) && !WIRING.has(f));
  if (others.length) out.push(`A rebuild commit holds only rebuild/ files. Commit these on their own: ${others.join(', ')}`);
  const loose = statusLines.filter(l => l.slice(1, 2) !== ' ' || l.startsWith('??')).map(l => l.slice(3));
  if (loose.length) out.push(`Stage all of the rebuild so the checks see what is committed (ship.cjs does this): ${loose.join(', ')}`);
  return out;
}

// Rule 5: failed check runs newer than problems.yaml's reviewed: must be looked at before anything else is committed.
function reviewProblem(runs) {
  if (!runs.length) return '';
  const seen = [...new Set(runs.flatMap(r => (r.failed || []).map(f => f.first || f.suite)))].slice(0, 3).join(' | ');
  return `${runs.length} failed check run(s) not reviewed (${seen}). Log each real problem in rebuild/memory/problems.yaml ` +
    'with its guard, set reviewed: to now, and commit again.';
}

// Rule 4 on the first line of a commit message.
function messageProblem(message, plan) {
  const first = String(message).split(/\r?\n/)[0].trim();
  const m = first.match(MESSAGE);
  if (!m) return `Name a rebuild commit "Rebuild R<n>: <what changed for the player or the rebuild>" (got "${first}")`;
  const step = stepById(plan, m[1]);
  if (!step) return `${m[1]} is not a step in rebuild/memory/plan.yaml`;
  if (step.status === 'todo') return `${m[1]} is still todo: set it to doing in the plan first (one step at a time)`;
  return '';
}

function pre() {
  const files = staged();
  if (!files.some(f => f.startsWith(layout.prefix))) return 0;
  const status = git(['status', '--porcelain', '--', layout.scope]).split('\n').filter(Boolean);
  const problems = shapeProblems(files, status, layout.prefix);
  const review = reviewProblem(needsReview(ROOT, files));
  if (review) problems.push(review);
  if (problems.length) {
    log({ hook: 'pre', ok: false, reason: 'shape', problems });
    problems.forEach(p => console.error('rebuild commit refused: ' + p));
    return 1;
  }
  const failed = runAll(true);
  log({ hook: 'pre', ok: !failed.length, files: files.length, failed });
  if (failed.length) console.error('rebuild commit refused: the checks failed. Fix the code (never the rules), then commit again.');
  return failed.length ? 1 : 0;
}

function msg(file) {
  if (!staged().some(f => f.startsWith(layout.prefix))) return 0;
  const problem = messageProblem(fs.readFileSync(file, 'utf8'), readPlan(ROOT));
  log({ hook: 'msg', ok: !problem, problem: problem || undefined });
  if (problem) console.error('rebuild commit refused: ' + problem);
  return problem ? 1 : 0;
}

module.exports = { WIRING, MESSAGE, shapeProblems, messageProblem, reviewProblem };
if (require.main === module) {
  const [mode, file] = process.argv.slice(2);
  if (!layout) {
    console.error('rebuild commit refused: Git worktree not found.');
    process.exitCode = 1;
  } else {
    process.exitCode = mode === 'pre' ? pre() : mode === 'msg' ? msg(file) : 2;
  }
}
