'use strict';
// Tests the rest of the funnel without touching git: the plan reader (tools/plan-file.cjs), the commit guard's rules
// (tools/commit-guard.cjs), the check runner's order (tools/check.cjs), the lexer (tools/gate-lex.cjs), and the Claude Code
// hooks' decisions (harness/prompt.cjs, harness/stop.cjs, harness/state.cjs). ship.cjs is exercised by the R0 commit itself.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { REBUILD, run, assert } = require('./helpers/fixture.cjs');
const plans = require('../tools/plan-file.cjs');
const guard = require('../tools/commit-guard.cjs');
const { suites } = require('../tools/check.cjs');
const { repoLayout } = require('../tools/layout.cjs');
const { importsOf, jsFunctions } = require('../tools/gate-lex.cjs');
const prompt = require('../harness/prompt.cjs');
const stop = require('../harness/stop.cjs');
const { committedSteps } = require('../harness/state.cjs');

const PLAN = [
  'goal: Test plan', 'status: active', 'steps:',
  '  - id: R0', '    area: tooling', '    title: Setup', '    status: done', '    done_when: it works', '    audited: 2026-12-02 | clean',
  '  - id: R1', '    area: core', '    title: Core', '    status: doing', '    done_when: it runs',
  '  - id: R2', '    area: kit', '    title: Kit', '    status: todo', '    done_when: it is shared',
  'lessons:', '  - "gate: catches long functions"', 'slips: []',
].join('\n');
const plan = plans.parsePlan(PLAN);
const details = p => plans.planIssues(p).map(i => i.detail);
const withStep = (id, change) => ({ ...plan, steps: plan.steps.map(s => (s.id === id ? { ...s, ...change } : s)) });

run({
  'plan: reads steps, lists and quoted items': () => {
    assert.equal(plan.steps.length, 3);
    assert.equal(plan.steps[0].audited, '2026-12-02 | clean');
    assert.deepEqual(plan.lessons, ['gate: catches long functions']);
    assert.deepEqual(plan.slips, []);
    assert.deepEqual(details(plan), []);
  },
  'plan: a line it cannot read names its line number': () => assert.throws(() => plans.parsePlan('goal: x\n bad indent'), /line 2/),
  'plan: done needs an audit, ids are unique, one doing at a time': () => {
    assert.match(details(withStep('R0', { audited: '' })).join(), /needs "audited:/);
    assert.match(details(withStep('R2', { id: 'R1' })).join(), /listed twice/);
    assert.match(details(withStep('R2', { status: 'doing' })).join(), /one step is doing/);
  },
  'plan: the step in hand is the doing one': () => assert.equal(plans.currentStep(plan).id, 'R1'),
  'plan: the real plan reads clean': () => assert.deepEqual(details(plans.readPlan(REBUILD)), []),
  'guard: a rebuild commit holds only rebuild files and the wiring': () => {
    assert.deepEqual(guard.shapeProblems(['rebuild/a.js', '.claude/settings.json', '.gitignore'], ['M  rebuild/a.js']), []);
    assert.match(guard.shapeProblems(['rebuild/a.js', 'notes/other.js'], []).join(), /only rebuild\/ files.*notes\/other\.js/);
  },
  'guard: everything in the game folder must be staged': () => {
    assert.match(guard.shapeProblems(['rebuild/a.js'], [' M rebuild/b.js']).join(), /Stage all.*rebuild\/b\.js/);
    assert.match(guard.shapeProblems(['rebuild/a.js'], ['?? rebuild/new.js']).join(), /rebuild\/new\.js/);
  },
  'guard: commit messages name a live step': () => {
    assert.equal(guard.messageProblem('Rebuild R1: core screen manager', plan), '');
    assert.match(guard.messageProblem('core stuff', plan), /Name a rebuild commit/);
    assert.match(guard.messageProblem('Rebuild R9: something real', plan), /not a step/);
    assert.match(guard.messageProblem('Rebuild R2: kit started early', plan), /still todo/);
  },
  'check: the gate runs first, then every test': () => {
    const list = suites();
    assert.equal(list[0], 'tools/gate.cjs');
    assert.ok(list.includes('tests/tooling-funnel.tests.cjs'));
  },
  'lex: finds static, re-export, side-effect and dynamic imports, not ones in strings': () => {
    const src = "import a from './a.js';\nexport { b } from \"./b.js\";\nimport './c.js';\nconst s = \"import x from './no.js'\";\nimport(name);\n";
    assert.deepEqual(importsOf(src).map(i => i.spec), ['./a.js', './b.js', './c.js', '']);
  },
  'lex: a nested function does not count toward its parent': () => {
    const fns = jsFunctions('function outer() {\n  const inner = () => {\n    a();\n  };\n}\n');
    assert.deepEqual(fns.map(f => `${f.name}:${f.lines}`), ['(arrow):3', 'outer:2']);
  },
  'prompt hook: a short line first, the full brief once when the rebuild comes up': () => {
    assert.match(prompt.briefFor({ prompt: 'fix the farm' }, plan, null), /^Space Chickens: R1 \[doing\]/);
    assert.match(prompt.briefFor({ prompt: 'fix the farm' }, plan, { seen: 'x' }), /^Spec intake is open/);
    assert.match(prompt.briefFor({ prompt: 'carry on with the rebuild' }, plan, { seen: 'x' }), /^REBUILD BRIEF/);
    assert.match(prompt.briefFor({ prompt: 'now R1 again' }, plan, { seen: 'x', full: true }), /^Spec intake is open/);
  },
  'layout: the rebuild is its own repository, or sits one folder down in one, whatever the folders are called': () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rebuild-layout-')), root = path.join(dir, 'space-chickens');
    fs.mkdirSync(root);
    assert.equal(repoLayout(root), null, 'no repository');
    fs.mkdirSync(path.join(dir, '.git'));
    assert.deepEqual(repoLayout(root), { repo: dir, prefix: 'space-chickens/', scope: 'space-chickens' });
    fs.mkdirSync(path.join(root, '.git'));
    assert.deepEqual(repoLayout(root), { repo: root, prefix: '', scope: '.' }, 'its own comes first');
    fs.rmSync(dir, { recursive: true, force: true });
  },
  'stop hook: every done step counts as shipped, even in a fresh repository with none of the old commits': () => {
    const done = plans.readPlan(REBUILD).steps.filter(s => s.status === 'done').map(s => s.id), ids = committedSteps();
    for (const id of done) assert.ok(ids.has(id), id);
  },
  'stop hook: silent when clean, holds for uncommitted work or an unshipped done step': () => {
    const clean = { dirty: [], plan, planError: '', committed: new Set(['R0']) };
    assert.equal(stop.holdReason(clean), '');
    assert.match(stop.holdReason({ ...clean, dirty: ['rebuild/src/core/a.js'] }), /uncommitted work \(rebuild\/src\/core\/a\.js\)/);
    assert.match(stop.holdReason({ ...clean, committed: new Set() }), /R0 is marked done but no "Rebuild R0: \.\.\." commit/);
    assert.match(stop.holdReason({ ...clean, plan: null, planError: 'line 3: bad' }), /does not read: line 3/);
  },
  'hooks are wired in the rebuild project settings': () => {
    const settings = require(path.join(REBUILD, '.claude', 'settings.json'));
    const { command: promptHook } = settings.hooks.UserPromptSubmit[0].hooks[0];
    const { command: stopHook } = settings.hooks.Stop[0].hooks[0];
    assert.equal(promptHook, 'node "$CLAUDE_PROJECT_DIR/harness/prompt.cjs"');
    assert.equal(stopHook, 'node "$CLAUDE_PROJECT_DIR/harness/stop.cjs"');
  },
});
