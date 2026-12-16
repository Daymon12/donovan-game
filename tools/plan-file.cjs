'use strict';
// The rebuild plan, memory/plan.yaml: reads its small YAML shape, checks it, and says where it stands. The plan is the rebuild's
// memory: goal, decisions, steps (R0, R1, ...), lessons and slips. Commits name a step ("Rebuild R3: ..."), so the plan,
// the commits and the gate stay tied together.
// Usage: node tools/plan-file.cjs [status]     (run from the game folder; prints the step in hand and what is next)
const fs = require('node:fs');
const path = require('node:path');

const PLAN = 'memory/plan.yaml';
const STEP_STATUS = ['todo', 'doing', 'done'];
const unquote = v => v.trim().replace(/^(['"])(.*)\1$/, '$2');

// The shape: top-level `key: value`, or `key:` then a list of `- text` or `- key: value` maps (continued at 4 spaces).
// memory/spec.yaml uses the same shape (tools/spec-file.cjs); name is the file named in errors.
function parsePlan(text, name = PLAN) {
  const plan = {};
  let list = null, item = null;
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/\s+$/, '');
    if (!line || /^\s*#/.test(line)) return;
    const fail = why => { throw Error(`${name} line ${i + 1}: ${why}`); };
    let m;
    if ((m = line.match(/^([a-z_]+):\s*(.*)$/))) {
      list = item = null;
      if (m[2] === '' || m[2] === '[]') plan[m[1]] = list = [];
      else plan[m[1]] = unquote(m[2]);
    } else if ((m = line.match(/^ {2}- (?:([a-z_]+):\s*(.*)|(.*))$/))) {
      if (!list) fail('a list item outside a list');
      if (m[1]) list.push(item = { [m[1]]: unquote(m[2]) });
      else { list.push(unquote(m[3])); item = null; }
    } else if ((m = line.match(/^ {4}([a-z_]+):\s*(.*)$/))) {
      if (!item) fail('a field outside a list item');
      item[m[1]] = unquote(m[2]);
    } else fail('not a plan line (top-level key, "  - item" or "    field: value")');
  });
  return plan;
}

function planIssues(plan) {
  const out = [], ids = new Set();
  const add = detail => out.push({ file: PLAN, rule: 'plan', line: 1, detail });
  if (!plan.goal) add('the plan needs a goal');
  if (!['active', 'finished'].includes(plan.status)) add('status is active or finished');
  const steps = Array.isArray(plan.steps) ? plan.steps : [];
  if (!steps.length) add('the plan needs steps');
  for (const s of steps) {
    if (typeof s !== 'object') { add(`step "${s}" must be a map with id, area, title, status, done_when`); continue; }
    if (!/^R\d+$/.test(s.id || '')) add(`step ids are R0, R1, ... (got "${s.id}")`);
    else if (ids.has(s.id)) add(`step ${s.id} is listed twice`);
    ids.add(s.id);
    for (const k of ['area', 'title', 'done_when']) if (!s[k]) add(`step ${s.id} needs ${k}`);
    if (!STEP_STATUS.includes(s.status)) add(`step ${s.id} status is ${STEP_STATUS.join(', ')}`);
    if (s.status === 'done' && !/^\d{4}-\d{2}-\d{2} \| .+/.test(s.audited || '')) {
      add(`step ${s.id} is done, so it needs "audited: <date> | <what the audit fixed, or clean>"`);
    }
  }
  if (steps.filter(s => s.status === 'doing').length > 1) add('only one step is doing at a time');
  return out;
}

function readPlan(root) {
  const file = path.join(root, PLAN);
  return fs.existsSync(file) ? parsePlan(fs.readFileSync(file, 'utf8')) : null;
}

const stepById = (plan, id) => (plan?.steps || []).find(s => s.id === id);
const currentStep = plan => (plan?.steps || []).find(s => s.status === 'doing') || (plan?.steps || []).find(s => s.status === 'todo');
const listOf = v => String(v || '').split(',').map(s => s.trim()).filter(s => s && s !== 'none');

function stepLine(s) {
  return `${s.id} [${s.status}] ${s.area}: ${s.title}`;
}

function statusText(root) {
  const plan = readPlan(root);
  if (!plan) return 'No rebuild plan (memory/plan.yaml).';
  const now = currentStep(plan), out = [`Rebuild plan: ${plan.goal}`];
  if (now) out.push(`In hand: ${stepLine(now)}`, `  done when: ${now.done_when}`);
  const next = (plan.steps || []).filter(s => s.status === 'todo' && s !== now).slice(0, 2);
  if (next.length) out.push('Next: ' + next.map(s => `${s.id} ${s.title}`).join('; '));
  return out.join('\n');
}

module.exports = { PLAN, parsePlan, planIssues, readPlan, stepById, currentStep, listOf, stepLine, statusText };
if (require.main === module) console.log(statusText(path.resolve(__dirname, '..')));
