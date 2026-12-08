'use strict';
// Claude Code UserPromptSubmit hook: brings the rebuild's memory into the conversation. Whatever this prints is added to the
// turn as context. First prompt of a session: one line on where the rebuild stands. The first prompt that is about the
// rebuild (it says "rebuild" or names a step like R3): the full brief, once per session: the step in hand, what is next,
// old-game changes to port, the latest lessons and slips, and the rules to read. Never fails a prompt: errors print nothing.
// Wired in the repo's .claude/settings.json; tested by tests/tooling-harness.tests.cjs.
const { readInput, touchSession, sessionRecord, ROOT } = require('./state.cjs');
const { readPlan, currentStep, stepLine, statusText } = require('../tools/plan-file.cjs');
const { readSpec, summary } = require('../tools/spec-file.cjs');
const { readProblems } = require('../tools/problems.cjs');

const ABOUT_REBUILD = /\brebuild\b|\bR\d{1,2}\b|\bspec\b/i;
// While the plan is active every prompt carries this (the spec takes ideas during every step), so none said in passing is lost.
const SPEC_CATCH = 'Spec intake is open: if this message gives an idea, change, like or dislike for the game (not a request to ' +
  'change the old game today), file it in rebuild/memory/spec.yaml as raw this turn, in the owner\'s words (rules at the top of that file).';

function shortLine(plan) {
  const now = currentStep(plan);
  return `Rebuild (rebuild/): ${now ? stepLine(now) : 'no open step'}. Working in rebuild/ means reading rebuild/CLAUDE.md first.`;
}

function specLine() {
  try {
    const spec = readSpec(ROOT);
    return spec ? summary(spec) + ' From the rebuild folder, run node tools/spec-file.cjs --open for open items.' : '';
  } catch (error) {
    return `rebuild/memory/spec.yaml does not read: ${error.message}`;
  }
}

// The problem log in brief: open ones, and the last few with the check that now catches them sooner.
function problemsLine() {
  try {
    const all = readProblems(ROOT)?.problems || [], open = all.filter(p => p.status === 'open');
    const recent = all.slice(-4).map(p => `  - ${p.id} ${p.what} -> ${p.status === 'guarded' ? p.guard : p.why || p.status}`);
    return [`Problem log (rebuild/memory/problems.yaml): ${all.length} logged, ${open.length} open. Recent:`, ...recent].join('\n');
  } catch (error) {
    return `rebuild/memory/problems.yaml does not read: ${error.message}`;
  }
}

function tail(list, n) {
  return (Array.isArray(list) ? list : []).slice(-n).map(x => '  - ' + (typeof x === 'string' ? x : JSON.stringify(x)));
}

function fullBrief(plan) {
  const out = ['REBUILD BRIEF (the game: rebuild/memory/SPEC.md; memory: plan.yaml, spec.yaml (inbox); rules: rebuild/CLAUDE.md, read before editing)',
    statusText(ROOT), specLine()].filter(Boolean);
  const lessons = tail(plan.lessons, 8), decisions = tail(plan.decisions, 6);
  if (decisions.length) out.push('Owner decisions:', ...decisions);
  if (lessons.length) out.push('Lessons so far:', ...lessons);
  out.push(problemsLine());
  out.push('From the rebuild folder, run node tools/check.cjs --quiet, then node tools/ship.cjs R<n> "<what changed>".');
  return out.join('\n');
}

// The text to add for this prompt ('' adds nothing).
function briefFor(input, plan, record) {
  if (!plan) return '';
  const intake = plan.status === 'active' ? SPEC_CATCH : '';
  let text = '';
  if (ABOUT_REBUILD.test(input.prompt || '') && !record?.full) text = fullBrief(plan);
  else if (!record) text = shortLine(plan);
  return [text, intake].filter(Boolean).join('\n');
}

function main() {
  const input = readInput(), id = input.session_id || 'unknown';
  const plan = readPlan(ROOT), text = briefFor(input, plan, sessionRecord(id));
  touchSession(id, text.startsWith('REBUILD BRIEF') ? { full: true } : {});
  if (text) process.stdout.write(text + '\n');
}

module.exports = { briefFor, fullBrief, shortLine };
if (require.main === module) {
  try {
    main();
  } catch (error) {
    process.stdout.write(`(rebuild prompt hook could not run: ${error.message}; say so to the owner in one line)\n`);
  }
}
