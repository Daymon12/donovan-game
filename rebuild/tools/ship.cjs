'use strict';
// Ship one piece of a rebuild step: stages all of rebuild/ and commits it as "Rebuild R<n>: <message>". The git hooks then
// run the whole funnel (commit-guard.cjs): rebuild-only, fully staged, checks pass, named after a live plan step. Never pushes:
// pushing is the owner's call. Ends with one line: committed or not, and why.
// Usage: node rebuild/tools/ship.cjs R3 "Kit: one joystick for every mode" [--trailer "Co-Authored-By: ..."]
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { readPlan, stepById } = require('./plan-file.cjs');
const { needsReview } = require('./problems.cjs');
const { write: writeOffline } = require('./offline.cjs');

const ROOT = path.resolve(__dirname, '..');
const REPO = path.resolve(ROOT, '..');

function git(args) {
  const r = spawnSync('git', ['-C', REPO, ...args], { encoding: 'utf8' });
  return { ok: r.status === 0, out: ((r.stdout || '') + (r.stderr || '')).trim() };
}

// --trailer "<line>" (any number) adds a trailer such as a Co-Authored-By line after a blank line.
function main([id, ...rest]) {
  const words = [], trailers = [];
  for (let i = 0; i < rest.length; i++) (rest[i] === '--trailer' ? trailers.push(rest[++i] || '') : words.push(rest[i]));
  const message = words.join(' ').trim();
  if (!/^R\d+$/.test(id || '') || !message) {
    console.error('usage: node rebuild/tools/ship.cjs R<n> "<what changed>"');
    return 2;
  }
  const step = stepById(readPlan(ROOT), id);
  if (!step) { console.error(`ship: ${id} is not in rebuild/memory/plan.yaml; nothing committed.`); return 1; }
  if (git(['config', '--get', 'core.hooksPath']).out !== 'rebuild/tools/git-hooks') {
    console.error('ship: the funnel hooks are off. Run: git config core.hooksPath rebuild/tools/git-hooks');
    return 1;
  }
  if (writeOffline()) console.log('ship: the offline file list (sw.js) was out of date, so it was rewritten');
  const add = git(['add', '-A', '--', 'rebuild']);
  if (!add.ok) { console.error(add.out + '\nship: nothing committed.'); return 1; }
  const extra = trailers.filter(Boolean).length ? ['-m', trailers.filter(Boolean).join('\n')] : [];
  const commit = git(['commit', '-q', '-m', `Rebuild ${id}: ${message}`, ...extra]);
  if (!commit.ok) { console.error(commit.out + '\nship: nothing committed (the funnel refused it; fix what it says).'); return 1; }
  const hash = git(['rev-parse', '--short', 'HEAD']).out;
  console.log(`ship: committed ${hash} for ${id} (${step.title}); not pushed.`);
  const runs = needsReview(ROOT);
  if (runs.length) console.log(`ship: ${runs.length} failed check run(s) not reviewed: log real problems in memory/problems.yaml.`);
  return 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { main };
