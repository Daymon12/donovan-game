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
    fs.mkdirSync(path.join(dir, 'src'));
    fs.writeFileSync(path.join(dir, 'src/main.js'), '// old\n');
    const { analyze } = require('../tools/gate.cjs');
    const root = path.join(dir, 'rebuild');
    fs.mkdirSync(path.join(root, 'memory'), { recursive: true });
    fs.mkdirSync(path.join(root, 'tools'));
    fs.copyFileSync(path.join(REBUILD, 'tools/areas.json'), path.join(root, 'tools/areas.json'));
    fs.writeFileSync(path.join(root, 'memory/plan.yaml'), plan);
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
