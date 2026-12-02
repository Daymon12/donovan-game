'use strict';
// The spec, memory/spec.yaml: what the owner wants the game to be, the front of the funnel before plan.yaml. Reads it (same
// small YAML shape as the plan), checks every entry has what its status needs (the gate runs this), and prints it grouped by
// area for the owner or for Claude. The file's own header says how ideas move: raw -> shaped -> agreed -> planned -> built.
// Usage: node rebuild/tools/spec-file.cjs [<area> | --open]    (--open: what Claude still has to shape or ask)
const fs = require('node:fs');
const path = require('node:path');
const { parsePlan, readPlan, stepById } = require('./plan-file.cjs');

const SPEC = 'memory/spec.yaml';
const IDEA_STATUS = ['raw', 'shaped', 'agreed', 'planned', 'built', 'dropped'];
const KINDS = ['feature', 'change', 'fix', 'feel', 'rule', 'remove'];
const AREAS = ['whole-game', 'core', 'kit', 'shell', 'station', 'universe', 'planets', 'assets', 'inventory', 'chickens', 'space', 'bird', 'zombie', 'logroad',
  'mountain', 'farm', 'coop'];
// For each section: id pattern, statuses, fields always needed, and fields needed from a status on.
const SECTIONS = {
  ideas: { id: /^S\d+$/, status: IDEA_STATUS, needs: ['said', 'date', 'area', 'kind'],
    from: { shaped: ['want', 'questions'], agreed: ['seen_when'], planned: ['step'] }, also: { dropped: ['why'] } },
  questions: { id: /^Q\d+$/, status: ['open', 'answered', 'parked'], needs: ['ask', 'area'], also: { answered: ['answer'], parked: ['why'] } },
  pillars: { id: /^P\d+$/, status: ['proposed', 'agreed', 'dropped'], needs: ['text'] },
  guardrails: { id: /^G\d+$/, status: ['proposed', 'agreed', 'built', 'dropped'], needs: ['rule', 'why', 'from'], also: { built: ['built_by'] } },
};
const ORDER = ['shaped', 'agreed', 'planned', 'built'];

function readSpec(root) {
  const file = path.join(root, SPEC);
  return fs.existsSync(file) ? parsePlan(fs.readFileSync(file, 'utf8'), SPEC) : null;
}

// The fields an entry needs at its status: its section's base fields, everything from earlier statuses, and its own extras.
function neededFields(rules, status) {
  const out = [...rules.needs];
  const at = ORDER.indexOf(status);
  for (const [from, fields] of Object.entries(rules.from || {})) if (at >= 0 && ORDER.indexOf(from) <= at) out.push(...fields);
  return [...out, ...((rules.also || {})[status] || [])];
}

function entryIssues(section, rules, entry, ids, add) {
  if (typeof entry !== 'object') return add(`${section}: "${entry}" must be a map (- id: ...)`);
  const id = entry.id || '(no id)';
  if (!rules.id.test(entry.id || '')) add(`${section}: ids look like ${rules.id.source.replace(/[\^$\\d+]/g, '')}1 (got ${id})`);
  else if (ids.has(entry.id)) add(`${id} is listed twice`);
  ids.add(entry.id);
  if (!rules.status.includes(entry.status)) add(`${id}: status is one of ${rules.status.join(', ')}`);
  for (const f of neededFields(rules, entry.status)) if (!entry[f]) add(`${id} is ${entry.status}, so it needs ${f}`);
  if (entry.area && !AREAS.includes(entry.area)) add(`${id}: area is one of ${AREAS.join(', ')}`);
}

function specIssues(spec, plan) {
  const out = [], add = detail => { out.push({ file: SPEC, rule: 'spec', line: 1, detail }); };
  for (const [section, rules] of Object.entries(SECTIONS)) {
    if (!Array.isArray(spec[section])) { add(`the spec needs a ${section}: list`); continue; }
    const ids = new Set();
    for (const entry of spec[section]) entryIssues(section, rules, entry, ids, add);
  }
  for (const idea of Array.isArray(spec.ideas) ? spec.ideas : []) {
    if (idea.kind && !KINDS.includes(idea.kind)) add(`${idea.id}: kind is one of ${KINDS.join(', ')}`);
    if (idea.step && plan && !stepById(plan, idea.step)) add(`${idea.id} names step ${idea.step}, which is not in plan.yaml`);
  }
  if (!Array.isArray(spec.modes)) add('the spec needs a modes: list');
  return out;
}

const count = (list, status) => (list || []).filter(e => e.status === status).length;

function summary(spec) {
  const ideas = spec.ideas || [];
  const parts = IDEA_STATUS.map(s => `${count(ideas, s)} ${s}`).filter(p => !p.startsWith('0 '));
  return `Spec: ${ideas.length} ideas (${parts.join(', ') || 'none yet'}), ${count(spec.questions, 'open')} open questions, ` +
    `${count(spec.pillars, 'agreed')} of ${(spec.pillars || []).length} pillars agreed, ${count(spec.guardrails, 'built')} guardrails built.`;
}

function ideaLine(i) {
  return `  ${i.id} [${i.status}] ${i.kind}: ${i.want || i.said}${i.step ? ` (${i.step})` : ''}`;
}

// Everything for one area (or all areas), grouped: ideas, then open questions.
function areaText(spec, area) {
  const out = [summary(spec)];
  for (const a of area ? [area] : AREAS) {
    const ideas = (spec.ideas || []).filter(i => i.area === a && i.status !== 'dropped');
    const qs = (spec.questions || []).filter(q => q.area === a && q.status === 'open');
    const mode = (spec.modes || []).find(m => m.name === a);
    if (!ideas.length && !qs.length && !mode) continue;
    out.push(`\n${a}${mode ? `: ${mode.is} [${mode.status}]` : ''}`, ...ideas.map(ideaLine), ...qs.map(q => `  ${q.id} ? ${q.ask}`));
  }
  return out.join('\n');
}

// What Claude still owes: raw ideas to shape, shaped ideas waiting on the owner, open questions, proposed pillars.
function openText(spec) {
  const pick = (list, status) => (list || []).filter(e => e.status === status);
  const out = [summary(spec)];
  const raw = pick(spec.ideas, 'raw'), shaped = pick(spec.ideas, 'shaped');
  if (raw.length) out.push('To shape (raw):', ...raw.map(ideaLine));
  if (shaped.length) out.push('Waiting on the owner (shaped):', ...shaped.map(i => `${ideaLine(i)}\n      asks: ${i.questions}`));
  const qs = pick(spec.questions, 'open');
  if (qs.length) out.push('Open questions:', ...qs.map(q => `  ${q.id} ${q.ask}`));
  const pillars = pick(spec.pillars, 'proposed');
  if (pillars.length) out.push('Pillars to agree:', ...pillars.map(p => `  ${p.id} ${p.text}`));
  return out.join('\n');
}

module.exports = { SPEC, AREAS, readSpec, specIssues, neededFields, summary, areaText, openText };
if (require.main === module) {
  const root = path.resolve(__dirname, '..'), spec = readSpec(root), arg = process.argv[2];
  if (!spec) console.log('No spec yet (memory/spec.yaml).');
  else if (arg === '--open') console.log(openText(spec));
  else console.log(areaText(spec, arg));
  if (spec && specIssues(spec, readPlan(root)).length) console.log('\n(the spec has problems: node rebuild/tools/gate.cjs names them)');
}
