'use strict';
// The funnel's door: git runs this before every commit in the repo (tools/git-hooks/). Should the game sit one folder down in a bigger
// repository (layout.cjs), commits that touch nothing of the game pass straight through. A commit that touches the game must:
//   1. hold only the game's files (plus the harness wiring in WIRING);
//   2. have everything staged, so the checks see exactly what gets committed;
//   3. pass the gate (tools/gate.cjs) plus the tests affected by the staged files (or all tests when a plan step is
//      marked done, a broad config/lib file changes, or on git push via pre-push);
//   4. be named "Rebuild R<n>: <what changed>" for a step in memory/plan.yaml that is doing or done;
//   5. come after every failed check that teaches something new has been reviewed (logged in memory/problems.yaml,
//      reviewed: moved on). Known gate rules and tests being written pass by themselves (problems.cjs needsReview).
// Every verdict is logged to memory/log/gate.jsonl (local, out of git), so it shows what the funnel caught.
// Usage (git hooks only): node tools/commit-guard.cjs pre | msg <message file> | push
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { readPlan, stepById } = require('./plan-file.cjs');
const { suites, runParallel } = require('./check.cjs');
const { affectedSuites, isStepClosing } = require('./affected.cjs');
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
  if (others.length) out.push(`A rebuild commit holds only ${prefix} files. Commit these on their own: ${others.join(', ')}`);
  const loose = statusLines.filter(l => l.slice(1, 2) !== ' ' || l.startsWith('??')).map(l => l.slice(3));
  if (loose.length) out.push(`Stage all of the rebuild so the checks see what is committed (ship.cjs does this): ${loose.join(', ')}`);
  return out;
}

// Rule 5: failed check runs newer than problems.yaml's reviewed: must be looked at before anything else is committed.
function reviewProblem(runs) {
  if (!runs.length) return '';
  const seen = [...new Set(runs.flatMap(r => (r.failed || []).map(f => f.first || f.suite)))].slice(0, 3).join(' | ');
  return `${runs.length} failed check run(s) not reviewed (${seen}). Log each real problem in memory/problems.yaml ` +
    'with its guard, set reviewed: to now, and commit again.';
}

// Rule 4 on the first line of a commit message.
function messageProblem(message, plan) {
  const first = String(message).split(/\r?\n/)[0].trim();
  const m = first.match(MESSAGE);
  if (!m) return `Name a rebuild commit "Rebuild R<n>: <what changed for the player or the rebuild>" (got "${first}")`;
  const step = stepById(plan, m[1]);
  if (!step) return `${m[1]} is not a step in memory/plan.yaml`;
  if (step.status === 'todo') return `${m[1]} is still todo: set it to doing in the plan first (one step at a time)`;
  return '';
}

async function pre() {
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
  const planDiff = git(['diff', '--cached', '--', `${layout.prefix}memory/plan.yaml`]);
  const plan = affectedSuites(files, ROOT, { prefix: layout.prefix, stepClosing: isStepClosing(planDiff) });
  console.log(`commit-guard: ${plan.full ? 'full' : 'affected'} check (${plan.suites.length} suites: ${plan.reason})`);
  const failed = await runParallel(plan.suites, true, ROOT);
  log({ hook: 'pre', ok: !failed.length, mode: plan.full ? 'full' : 'affected', reason: plan.reason,
    suitesRun: plan.suites.length, files: files.length, failed });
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

async function push() {
  const stdin = fs.readFileSync(0, 'utf8').trim();
  const lines = stdin ? stdin.split(/\r?\n/).filter(Boolean) : [];
  const allDeletes = lines.length > 0 && lines.every(l => /^0+$/.test(l.trim().split(/\s+/)[1] || ''));
  if (allDeletes) return 0;
  const list = suites(ROOT);
  console.log(`commit-guard: pre-push full check (${list.length} suites)`);
  const failed = await runParallel(list, true, ROOT);
  log({ hook: 'push', ok: !failed.length, suitesRun: list.length, failed });
  if (failed.length) console.error('rebuild push refused: the full checks failed. Fix the code, commit, then push again.');
  return failed.length ? 1 : 0;
}

module.exports = { WIRING, MESSAGE, shapeProblems, messageProblem, reviewProblem };
if (require.main === module) {
  const [mode, file] = process.argv.slice(2);
  if (!layout) {
    console.error('rebuild commit refused: Git worktree not found.');
    process.exitCode = 1;
  } else if (mode === 'pre') {
    pre().then(code => { process.exitCode = code; });
  } else if (mode === 'push') {
    push().then(code => { process.exitCode = code; });
  } else {
    process.exitCode = mode === 'msg' ? msg(file) : 2;
  }
}
