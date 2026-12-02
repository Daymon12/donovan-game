'use strict';
// Claude Code Stop hook: before Claude hands a turn back, holds it once when the rebuild is not at a clean checkpoint:
//   - rebuild/ has uncommitted work: run the checks and ship it, or say in one line what is half done and why;
//   - a plan step says done but no "Rebuild R<n>:" commit names it;
//   - the plan was edited so it no longer reads (the gate would refuse the next commit anyway);
//   - checks failed since the problem log was last reviewed: log the real problems so they become guardrails.
// Holds only once in a row (Claude Code's stop_hook_active), so it can never loop. Silent when the rebuild is clean, so
// sessions about the old game are not touched. Wired in .claude/settings.json; tested by tests/tooling-harness.tests.cjs.
const { readInput, uncommitted, committedSteps, ROOT } = require('./state.cjs');
const { readPlan, planIssues } = require('../tools/plan-file.cjs');
const { readProblems, failuresSince } = require('../tools/problems.cjs');

function planProblems(plan, committed) {
  const out = planIssues(plan).map(i => i.detail);
  for (const s of (plan.steps || []).filter(s => s.status === 'done' && !committed.has(s.id))) {
    out.push(`${s.id} is marked done but no "Rebuild ${s.id}: ..." commit exists; ship it or set it back to doing`);
  }
  return out;
}

// The reason to hold the turn, or '' to let it end. unreviewed: failed check runs newer than problems.yaml's reviewed:.
function holdReason({ dirty, plan, planError, committed, unreviewed = [] }) {
  const out = [];
  if (unreviewed.length) {
    const seen = [...new Set(unreviewed.flatMap(r => (r.failed || []).map(f => f.first || f.suite)))].slice(0, 4);
    out.push(`${unreviewed.length} failed check run(s) not reviewed yet (${seen.join(' | ')}). Log each real problem in ` +
      'rebuild/memory/problems.yaml (what, caught_by, sooner, then a guard or why not), then set reviewed: to now.');
  }
  if (dirty.length) {
    const list = dirty.slice(0, 8).join(', ') + (dirty.length > 8 ? `, and ${dirty.length - 8} more` : '');
    out.push(`rebuild/ has uncommitted work (${list}). If the step's piece is finished: node rebuild/tools/check.cjs --quiet, fix what ` +
      'fails, then node rebuild/tools/ship.cjs R<n> "<what changed>". If it is not finished, say in one line what is half done.');
  }
  if (planError) out.push(`rebuild/memory/plan.yaml does not read: ${planError}`);
  else if (plan) out.push(...planProblems(plan, committed));
  if (!out.length) return '';
  return ['Rebuild checkpoint (rebuild/harness/stop.cjs):', ...out.map(l => '- ' + l),
    'When a step finishes: write its audited: line and any lesson or slip in the plan before the last ship.'].join('\n');
}

function unreviewedRuns() {
  try {
    return failuresSince(ROOT, Date.parse(readProblems(ROOT)?.reviewed || '') || 0);
  } catch {
    return []; // an unreadable log is reported by the gate; the hook stays quiet rather than guessing
  }
}

function main() {
  const input = readInput();
  if (input.stop_hook_active) return;
  let plan = null, planError = '';
  try {
    plan = readPlan(ROOT);
  } catch (error) {
    planError = error.message;
  }
  const reason = holdReason({ dirty: uncommitted(), plan, planError, committed: committedSteps(), unreviewed: unreviewedRuns() });
  if (reason) process.stdout.write(JSON.stringify({ decision: 'block', reason }));
}

module.exports = { holdReason, planProblems };
if (require.main === module) {
  try {
    main();
  } catch (error) {
    process.stderr.write('rebuild stop hook could not run: ' + error.message + '\n');
  }
}
