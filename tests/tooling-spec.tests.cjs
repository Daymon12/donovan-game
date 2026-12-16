'use strict';
// Tests the spec (tools/spec-file.cjs): each status needs its fields, ids and areas are checked, planned ideas point at real
// plan steps, the views group by area and list what Claude still owes, and the prompt hook (harness/prompt.cjs) catches ideas
// while the spec step is in hand. The real memory/spec.yaml must read clean.
const { REBUILD, run, assert } = require('./helpers/fixture.cjs');
const specs = require('../tools/spec-file.cjs');
const { parsePlan, readPlan } = require('../tools/plan-file.cjs');
const prompt = require('../harness/prompt.cjs');

const SPEC = [
  'game:', '  - "For the player"', 'pillars:', '  - id: P1', '    text: Back always works', '    status: agreed',
  'modes:', '  - name: farm', '    is: raise chickens', '    status: proposed', '    keep: the barn',
  'ideas:',
  '  - id: S1', '    said: golden eggs please', '    date: 2026-12-02', '    area: farm', '    kind: feature', '    status: raw',
  '  - id: S2', '    said: mower is too slow', '    date: 2026-12-02', '    area: farm', '    kind: feel', '    status: shaped',
  '    want: the mower moves at walking speed', '    questions: as fast as the jeep?',
  'questions:', '  - id: Q1', '    ask: how old is the player?', '    area: whole-game', '    status: open',
  'guardrails:', '  - id: G1', '    rule: saves upgrade', '    why: nothing lost', '    from: P1', '    status: proposed',
].join('\n');
const spec = parsePlan(SPEC, 'spec');
const PLAN = parsePlan('goal: g\nstatus: active\nsteps:\n  - id: R1\n    area: spec\n    title: Spec\n    status: doing\n    done_when: agreed\n');
const issues = s => specs.specIssues(s, PLAN).map(i => i.detail).join('\n');
const withIdea = (id, change) => ({ ...spec, ideas: spec.ideas.map(i => (i.id === id ? { ...i, ...change } : i)) });

run({
  'spec: a well-formed spec has no issues': () => assert.equal(issues(spec), ''),
  'spec: each status needs its fields': () => {
    assert.match(issues(withIdea('S1', { status: 'shaped' })), /S1 is shaped, so it needs want/);
    assert.match(issues(withIdea('S2', { status: 'agreed' })), /S2 is agreed, so it needs seen_when/);
    assert.match(issues(withIdea('S2', { status: 'planned', seen_when: 'x' })), /needs step/);
    assert.match(issues(withIdea('S1', { status: 'dropped' })), /S1 is dropped, so it needs why/);
  },
  'spec: planned ideas point at a real plan step': () => {
    assert.match(issues(withIdea('S2', { status: 'planned', seen_when: 'x', step: 'R9' })), /step R9, which is not in plan\.yaml/);
    assert.equal(issues(withIdea('S2', { status: 'planned', seen_when: 'x', step: 'R1' })), '');
  },
  'spec: ids, areas, kinds and statuses are checked': () => {
    assert.match(issues(withIdea('S1', { id: 'S2' })), /S2 is listed twice/);
    assert.match(issues(withIdea('S1', { area: 'moon' })), /area is one of/);
    assert.match(issues(withIdea('S1', { kind: 'wish' })), /kind is one of/);
    assert.match(issues(withIdea('S1', { status: 'maybe' })), /status is one of/);
  },
  'spec: the views group by area and list what is owed': () => {
    assert.match(specs.areaText(spec, 'farm'), /farm: raise chickens[\s\S]*S1 \[raw\][\s\S]*S2 \[shaped\]/);
    assert.match(specs.openText(spec), /To shape \(raw\):[\s\S]*S1[\s\S]*asks: as fast as the jeep\?[\s\S]*Q1 how old/);
    assert.match(specs.summary(spec), /2 ideas \(1 raw, 1 shaped\), 1 open questions, 1 of 1 pillars agreed/);
  },
  'spec: the real spec.yaml reads clean against the real plan': () => {
    assert.equal(specs.specIssues(specs.readSpec(REBUILD), readPlan(REBUILD)).map(i => i.detail).join('\n'), '');
  },
  'prompt hook: while the plan is active every prompt carries the idea catch, whatever the step': () => {
    assert.match(prompt.briefFor({ prompt: 'the chickens should fly' }, PLAN, { seen: 'x', full: true }), /Spec intake is open/);
    const core = { ...PLAN, steps: [{ ...PLAN.steps[0], area: 'core' }] };
    assert.match(prompt.briefFor({ prompt: 'the chickens should fly' }, core, { seen: 'x', full: true }), /Spec intake is open/);
    assert.equal(prompt.briefFor({ prompt: 'the chickens should fly' }, { ...PLAN, status: 'finished' }, { seen: 'x', full: true }), '');
  },
});
