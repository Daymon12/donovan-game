'use strict';
// The step gate: what must be true before a plan step can be marked done, and what keeps deferred work from getting
// lost. Every step lists its guards: (the spec guardrails it must leave built, or none). A done step must have every
// one of its guards built and every spec idea it carries (step: R<n>) built or dropped. Every guardrail that is not
// built yet must belong to exactly one step, so deferring one means moving it to a later step, never dropping it.
// Used by gate.cjs; each issue is {file, rule: 'plan', line, detail}.
const { listOf } = require('./plan-file.cjs');

const DONE_IDEA = ['built', 'dropped'];

function stepIssues(plan, spec) {
  const out = [], add = detail => out.push({ file: 'memory/plan.yaml', rule: 'plan', line: 1, detail });
  const guardrails = new Map((spec?.guardrails || []).map(g => [g.id, g]));
  const owner = new Map();
  for (const s of plan.steps || []) {
    if (!s.guards) { add(`${s.id} needs guards: (the spec guardrails it builds, or none)`); continue; }
    for (const g of listOf(s.guards)) {
      if (!guardrails.has(g)) add(`${s.id} guards ${g}, which is not a guardrail in spec.yaml`);
      else if (owner.has(g)) add(`${g} is in the guards of both ${owner.get(g)} and ${s.id}: one step builds it`);
      else owner.set(g, s.id);
      if (s.status === 'done' && guardrails.get(g)?.status !== 'built') add(`${s.id} is done but its guard ${g} is not built`);
    }
    if (s.status !== 'done') continue;
    for (const idea of (spec?.ideas || []).filter(i => i.step === s.id && !DONE_IDEA.includes(i.status))) {
      add(`${s.id} is done but spec idea ${idea.id} it carries is ${idea.status}, not built`);
    }
  }
  for (const g of guardrails.values()) {
    if (!['built', 'dropped'].includes(g.status) && !owner.has(g.id)) add(`guardrail ${g.id} is not built and no step's guards has it`);
  }
  return out;
}

module.exports = { stepIssues };
