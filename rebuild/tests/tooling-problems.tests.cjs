'use strict';
// Tests the problem log (tools/problems.cjs): entries need what each status needs, guards must point at a real
// guardrail, test or gate rule, a done step cannot leave an open problem, failing check runs are counted and grouped,
// the Stop hook (harness/stop.cjs) holds for unreviewed failures, hooks survive a byte-order mark, and the gate
// refuses a plan step that replaces an old file which does not exist.
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { REBUILD, run, assert, gateFindings } = require('./helpers/fixture.cjs');
const problems = require('../tools/problems.cjs');
const { parsePlan, readPlan } = require('../tools/plan-file.cjs');
const { readSpec } = require('../tools/spec-file.cjs');
const stop = require('../harness/stop.cjs');
const { stepIssues } = require('../tools/gate-steps.cjs');
const { reviewProblem } = require('../tools/commit-guard.cjs');

// A plan and spec for the step gate: R1 builds G1 and carries S1; G2 belongs to R2.
const stepPlan = (r1 = {}, r2 = {}) => ({ steps: [
  { id: 'R1', status: 'done', guards: 'G1', ...r1 }, { id: 'R2', status: 'todo', guards: 'G2', ...r2 }] });
const stepSpec = (g1 = 'built', s1 = 'built') => ({
  guardrails: [{ id: 'G1', status: g1 }, { id: 'G2', status: 'proposed' }], ideas: [{ id: 'S1', step: 'R1', status: s1 }] });
const stepDetails = (plan, spec) => stepIssues(plan, spec).map(i => i.detail).join('\n');

const ENTRY = ['  - id: B1', '    date: 2026-12-02', '    step: R1', '    what: it broke', '    caught_by: test', '    sooner: a test'];
const logOf = (...extra) => parsePlan(['reviewed: 2026-12-02T00:00:00Z', 'problems:', ...ENTRY, ...extra].join('\n'));
const ctx = { spec: { guardrails: [{ id: 'G1' }] }, plan: parsePlan('steps:\n  - id: R1\n    status: doing\n'), testsText: 'run({ "a real test": 1 })' };
const issues = log => problems.problemIssues(log, ctx).map(i => i.detail).join('\n');

run({
  'problems: a guarded problem names a real guard': () => {
    assert.equal(issues(logOf('    status: guarded', '    guard: G1')), '');
    assert.equal(issues(logOf('    status: guarded', '    guard: test: "a real test"')), '');
    assert.equal(issues(logOf('    status: guarded', '    guard: rule: line-length')), '');
    assert.match(issues(logOf('    status: guarded', '    guard: G9')), /G9 is not a guardrail/);
    assert.match(issues(logOf('    status: guarded', '    guard: test: "made up"')), /no test is named "made up"/);
    assert.match(issues(logOf('    status: guarded', '    guard: rule: vibes')), /vibes is not a gate rule/);
    assert.match(issues(logOf('    status: guarded')), /names its guard/);
  },
  'problems: accepted needs why, caught_by is a known catcher, and a done step leaves none open': () => {
    assert.match(issues(logOf('    status: accepted')), /needs why/);
    const lucky = logOf('    status: open');
    lucky.problems[0].caught_by = 'luck';
    assert.match(issues(lucky), /caught_by is one of/);
    const done = { ...ctx, plan: parsePlan('steps:\n  - id: R1\n    status: done\n') };
    assert.match(problems.problemIssues(logOf('    status: open'), done).map(i => i.detail).join(), /still open but its step R1 is done/);
  },
  'problems: the real log reads clean': () => {
    const testsText = require('node:fs').readdirSync(path.join(REBUILD, 'tests')).filter(f => f.includes('.tests.'))
      .map(f => require('node:fs').readFileSync(path.join(REBUILD, 'tests', f), 'utf8')).join('\n');
    const real = problems.problemIssues(problems.readProblems(REBUILD), { spec: readSpec(REBUILD), plan: readPlan(REBUILD), testsText });
    assert.deepEqual(real.map(i => i.detail), []);
  },
  'problems: failing runs are grouped by gate rule or suite, most first': () => {
    const runs = [
      { failed: [{ suite: 'tools/gate.cjs', first: 'rebuild/a.js:3 [line-length] 170 characters' }] },
      { failed: [{ suite: 'tools/gate.cjs', first: 'rebuild/b.js:9 [line-length] 161 characters' }, { suite: 'tests/x.tests.mjs', first: 'not ok' }] },
    ];
    assert.deepEqual(problems.recurring(runs), [['gate rule line-length', 2], ['tests/x.tests.mjs', 1]]);
  },
  'stop hook: holds once for failed checks nobody has reviewed': () => {
    const clean = { dirty: [], plan: null, planError: '', committed: new Set() };
    assert.equal(stop.holdReason(clean), '');
    const reason = stop.holdReason({ ...clean, unreviewed: [{ failed: [{ suite: 'tools/gate.cjs', first: '[owner] saving' }] }] });
    assert.match(reason, /1 failed check run\(s\) not reviewed yet \(\[owner\] saving\)/);
  },
  'step gate: a step is done only when its guards and the ideas it carries are built': () => {
    assert.equal(stepDetails(stepPlan(), stepSpec()), '');
    assert.match(stepDetails(stepPlan(), stepSpec('proposed')), /R1 is done but its guard G1 is not built/);
    assert.match(stepDetails(stepPlan(), stepSpec('built', 'planned')), /spec idea S1 it carries is planned, not built/);
    assert.equal(stepDetails(stepPlan({ status: 'doing' }), stepSpec('proposed', 'planned')), '');
  },
  'step gate: every unbuilt guardrail belongs to exactly one step, and every step says its guards': () => {
    assert.match(stepDetails(stepPlan({}, { guards: 'none' }), stepSpec()), /guardrail G2 is not built and no step's guards has it/);
    assert.match(stepDetails(stepPlan({}, { guards: 'G1, G2' }), stepSpec()), /G1 is in the guards of both R1 and R2/);
    assert.match(stepDetails(stepPlan({}, { guards: 'G9' }), stepSpec()), /R2 guards G9, which is not a guardrail/);
    assert.match(stepDetails(stepPlan({}, { guards: undefined }), stepSpec()), /R2 needs guards:/);
  },
  'review gate: a commit waits until failed checks are reviewed': () => {
    assert.equal(reviewProblem([]), '');
    const runs = [{ failed: [{ suite: 'tools/gate.cjs', first: '[owner] saving' }] }];
    assert.match(reviewProblem(runs), /1 failed check run\(s\) not reviewed \(\[owner\] saving\)/);
  },
  'review gate asks only about new kinds of failure and tests broken in files nobody touched': () => {
    const fs = require('node:fs'), os = require('node:os');
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rebuild-review-'));
    fs.mkdirSync(path.join(root, 'memory/log'), { recursive: true });
    const known = ['reviewed: 2020-01-01T00:00:00Z', 'problems:', ...ENTRY, '    status: guarded', '    guard: rule: line-length'].join('\n');
    fs.writeFileSync(path.join(root, 'memory/problems.yaml'), known);
    const failed = [{ suite: 'tools/gate.cjs', first: 'a.js:1 [line-length] 170' }, { suite: 'tests/x.tests.mjs', first: 'not ok' },
      { suite: 'tests/y.tests.mjs', first: 'not ok' }, { suite: 'tools/gate.cjs', first: 'b.js:2 [owner] saving' }];
    fs.writeFileSync(path.join(root, 'memory/log/checks.jsonl'), JSON.stringify({ time: new Date().toISOString(), failed }) + '\n');
    const left = problems.needsReview(root, ['rebuild/tests/x.tests.mjs']).flatMap(r => r.failed.map(f => f.first));
    assert.deepEqual(left, ['not ok', 'b.js:2 [owner] saving']);
    fs.rmSync(root, { recursive: true, force: true });
  },
  'a test that never finishes fails on time instead of hanging the funnel': () => {
    const fs = require('node:fs'), os = require('node:os');
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rebuild-hang-'));
    fs.mkdirSync(path.join(root, 'tests'));
    fs.mkdirSync(path.join(root, 'tools'));
    fs.writeFileSync(path.join(root, 'tools/gate.cjs'), '// stand-in gate for this test\n');
    fs.writeFileSync(path.join(root, 'tests/hangs.tests.cjs'), '// never finishes\nsetInterval(() => {}, 1000);\n');
    const { runAll } = require('../tools/check.cjs');
    const log = console.log, err = console.error, write = process.stderr.write;
    console.log = console.error = () => {};
    process.stderr.write = () => true;
    let failed;
    try { failed = runAll(true, root, { suiteMs: 1500 }); } finally { console.log = log; console.error = err; process.stderr.write = write; }
    assert.deepEqual(failed, ['tests/hangs.tests.cjs']);
    const logged = fs.readFileSync(path.join(root, 'memory/log/checks.jsonl'), 'utf8');
    assert.match(logged, /timed out/);
    fs.rmSync(root, { recursive: true, force: true });
  },
  'hooks read input that starts with a byte-order mark': () => {
    const r = spawnSync(process.execPath, [path.join(REBUILD, 'harness/stop.cjs')], { input: '﻿{"stop_hook_active":true}', encoding: 'utf8' });
    assert.equal(r.status, 0);
    assert.equal(r.stdout, '');
  },
  'a done step names its replaced files in the code that ports them': () => {
    const plan = 'goal: g\nstatus: active\nsteps:\n  - id: R1\n    area: core\n    title: t\n    status: done\n    done_when: d\n' +
      '    audited: 2026-12-02 | clean\n    replaces: src/main.js\n';
    const fs = require('node:fs'), os = require('node:os');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rebuild-old-'));
    const { analyze } = require('../tools/gate.cjs');
    const root = path.join(dir, 'rebuild');
    fs.mkdirSync(path.join(root, 'memory'), { recursive: true });
    fs.mkdirSync(path.join(root, 'tools'));
    fs.copyFileSync(path.join(REBUILD, 'tools/areas.json'), path.join(root, 'tools/areas.json'));
    fs.writeFileSync(path.join(root, 'memory/plan.yaml'), plan);
    fs.writeFileSync(path.join(root, 'memory/legacy.json'), JSON.stringify({ paths: { 'src/main.js': 1 } }));
    const detail = () => analyze(root).issues.filter(i => i.rule === 'plan').map(i => i.detail).join();
    assert.match(detail(), /R1 is done but no rebuild code says it ports src\/main\.js/);
    fs.mkdirSync(path.join(root, 'src/core'), { recursive: true });
    fs.writeFileSync(path.join(root, 'src/core/x.js'), '// Ported from the old src/main.js, which it replaces.\nexport const x = 1;\n');
    assert.equal(detail(), '');
    fs.rmSync(dir, { recursive: true, force: true });
  },
  'gate: a plan step that replaces an old file which does not exist is refused': () => {
    const plan = 'goal: g\nstatus: active\nsteps:\n  - id: R1\n    area: core\n    title: t\n    status: todo\n    done_when: d\n    replaces: src/nope.js\n';
    assert.ok(gateFindings({ 'memory/plan.yaml': plan }).includes('memory/plan.yaml [plan]'));
  },
});
