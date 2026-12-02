'use strict';
// The problem log, memory/problems.yaml: every real problem found while building (a bug, a wrong claim, a check that
// failed for a real reason) is written down with who caught it, the check that would have caught it sooner, and what
// now guards against it. This is how the funnel learns: a problem ends as a guardrail (a test, a gate rule, a G-id in
// the spec) or as an accepted one-off with a reason. The gate checks the log (guards must exist; a done step has no
// open problems), check.cjs records every failing run in memory/log/checks.jsonl, and this script shows both.
// Usage: node rebuild/tools/problems.cjs     (open problems, then the checks that failed most, which point at gaps)
const fs = require('node:fs');
const path = require('node:path');
const { parsePlan } = require('./plan-file.cjs');

const FILE = 'memory/problems.yaml';
const CHECKS_LOG = 'memory/log/checks.jsonl';
const STATUS = ['open', 'guarded', 'accepted'];
const CAUGHT_BY = ['gate', 'test', 'check', 'hook', 'preview', 'audit', 'claude', 'owner'];
const GATE_RULES = ['file-size', 'function-size', 'line-length', 'purpose', 'syntax', 'debug', 'unfinished', 'empty-catch',
  'html-string', 'import', 'owner', 'mode', 'untested', 'area', 'plan', 'spec', 'problems', 'offline'];

function readProblems(root) {
  const file = path.join(root, FILE);
  return fs.existsSync(file) ? parsePlan(fs.readFileSync(file, 'utf8'), FILE) : null;
}

// Does the guard point at something real? G-ids in the spec, test:"name" in a test file, rule:name in the gate.
function guardExists(guard, { spec, testsText }) {
  const g = String(guard).trim(), m = g.match(/^(G\d+)$|^test: *"(.+)"$|^rule: *([a-z-]+)$/);
  if (!m) return 'a guard is G<n>, test: "<test name>" or rule: <gate rule>';
  if (m[1] && !(spec?.guardrails || []).some(x => x.id === m[1])) return `${m[1]} is not a guardrail in spec.yaml`;
  if (m[2] && !testsText.includes(m[2])) return `no test is named "${m[2]}"`;
  if (m[3] && !GATE_RULES.includes(m[3])) return `${m[3]} is not a gate rule`;
  return '';
}

function entryIssues(p, ids, ctx, add) {
  const id = p.id || '(no id)';
  if (!/^B\d+$/.test(p.id || '')) add(`problem ids are B1, B2, ... (got ${id})`);
  else if (ids.has(p.id)) add(`${id} is listed twice`);
  ids.add(p.id);
  for (const k of ['date', 'step', 'what', 'caught_by', 'sooner', 'status']) if (!p[k]) add(`${id} needs ${k}`);
  if (p.status && !STATUS.includes(p.status)) add(`${id}: status is one of ${STATUS.join(', ')}`);
  if (p.caught_by && !CAUGHT_BY.includes(p.caught_by)) add(`${id}: caught_by is one of ${CAUGHT_BY.join(', ')}`);
  if (p.status === 'guarded') {
    const why = p.guard ? guardExists(p.guard, ctx) : 'a guarded problem names its guard';
    if (why) add(`${id}: ${why}`);
  }
  if (p.status === 'accepted' && !p.why) add(`${id} is accepted, so it needs why (why no guard is worth building)`);
}

// ctx: {spec, plan, testsText}. A done step may not leave open problems behind.
function problemIssues(log, ctx) {
  const out = [], add = detail => out.push({ file: FILE, rule: 'problems', line: 1, detail });
  if (!Array.isArray(log.problems)) return [{ file: FILE, rule: 'problems', line: 1, detail: 'the log needs a problems: list' }];
  if (!log.reviewed) add('the log needs reviewed: <time>, set whenever failed checks have been looked at');
  const ids = new Set();
  for (const p of log.problems) {
    if (typeof p !== 'object') { add(`"${p}" must be a map (- id: B<n> ...)`); continue; }
    entryIssues(p, ids, ctx, add);
    const step = (ctx.plan?.steps || []).find(s => s.id === p.step);
    if (p.status === 'open' && step?.status === 'done') add(`${p.id} is still open but its step ${p.step} is done: guard it or accept it`);
  }
  return out;
}

// Failing check runs recorded by check.cjs, newest last: [{time, step, failed: [{suite, first}]}].
function failedRuns(root) {
  const file = path.join(root, CHECKS_LOG);
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => {
    try { return JSON.parse(l); } catch { return null; } // a torn last line is skipped, the rest still count
  }).filter(Boolean);
}

// The failures that happened after `since` (ms), for the stop hook and ship.
const failuresSince = (root, since) => failedRuns(root).filter(r => Date.parse(r.time) > since);

// Gate rules the log already knows (a problem names them as its guard): a repeat of a known kind teaches nothing new.
const knownRules = log => new Set((log?.problems || []).map(p => (String(p.guard || '').match(/^rule: *([a-z-]+)$/) || [])[1]).filter(Boolean));

// The failures that still need a look, so the loop asks only when there is something to learn. Passed by itself:
// a gate rule the log already knows, and a test file being changed right now (red while it is written). Still asked:
// a new kind of failure, and any test failing in a file nobody touched (a regression).
function needsReview(root, changed = []) {
  const log = readProblems(root), known = knownRules(log), touched = new Set(changed.map(f => f.replace(/^rebuild\//, '')));
  const runs = failuresSince(root, Date.parse(log?.reviewed || '') || 0);
  const open = f => {
    const rule = (String(f.first).match(/\[([a-z-]+)\]/) || [])[1];
    if (f.suite === 'tools/gate.cjs' && rule && known.has(rule)) return false;
    return !touched.has(f.suite);
  };
  return runs.map(r => ({ ...r, failed: (r.failed || []).filter(open) })).filter(r => r.failed.length);
}

// Which suites and gate rules failed most: repeats point at a check that should run earlier or a rule that is unclear.
function recurring(runs) {
  const counts = {};
  for (const r of runs) for (const f of r.failed || []) {
    const rule = (String(f.first).match(/\[([a-z-]+)\]/) || [])[1];
    const key = rule ? `gate rule ${rule}` : f.suite;
    counts[key] = (counts[key] || 0) + 1;
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1]);
}

function report(root) {
  const log = readProblems(root), out = [];
  const open = (log?.problems || []).filter(p => p.status === 'open');
  out.push(`Problems: ${(log?.problems || []).length} logged, ${open.length} open.`);
  for (const p of open) out.push(`  ${p.id} (${p.step}) ${p.what}\n     sooner: ${p.sooner}`);
  const top = recurring(failedRuns(root)).slice(0, 8);
  if (top.length) out.push('Checks that failed most (repeats point at a missing earlier check):', ...top.map(([k, n]) => `  ${n}x ${k}`));
  return out.join('\n');
}

module.exports = { FILE, CHECKS_LOG, readProblems, problemIssues, guardExists, failedRuns, failuresSince, knownRules, needsReview, recurring,
  report };
if (require.main === module) console.log(report(path.resolve(__dirname, '..')));
