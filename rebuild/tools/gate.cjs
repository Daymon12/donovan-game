'use strict';
// The rebuild gate: every rule in gate-files.cjs (size, purpose, syntax, code that must never ship), gate-areas.cjs
// (areas, import layers, owners, mode contract, tests), plan-file.cjs, spec-file.cjs and problems.cjs (the memory files
// are well formed, guards point at real checks, replaced old files exist). All rules
// Read-only. All rules are hard: the rebuild starts clean, so there is no debt baseline. A failure means fix the code.
// Usage: node tools/gate.cjs [--areas]      (run from anywhere; it checks the rebuild folder it lives in)
const fs = require('node:fs');
const path = require('node:path');
const { fileIssues } = require('./gate-files.cjs');
const { areaIssues, areaReport } = require('./gate-areas.cjs');
const { readPlan, planIssues, listOf, legacyLineCounts } = require('./plan-file.cjs');
const { SPEC, readSpec, specIssues } = require('./spec-file.cjs');
const { FILE: PROBLEMS, readProblems, problemIssues } = require('./problems.cjs');
const { stepIssues } = require('./gate-steps.cjs');
const { LIBRARIES, offlineIssues } = require('./offline.cjs');

const ROOT = path.resolve(__dirname, '..');
const SKIP = new Set(['node_modules', '.git', 'log']);
const CHECKED = /\.(js|cjs|mjs|css|html)$/;

// Every checked file under the rebuild, as rebuild-relative paths with forward slashes.
function inventory(root) {
  const out = [];
  const visit = dir => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (SKIP.has(e.name)) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) visit(full);
      else if (CHECKED.test(e.name)) {
        const file = path.relative(root, full).split(path.sep).join('/');
        if (!LIBRARIES.includes(file)) out.push(file); // Babylon is distributed as-is.
      }
    }
  };
  visit(root);
  return out.sort();
}

function analyze(root = ROOT) {
  const files = inventory(root);
  const sources = Object.fromEntries(files.map(f => [f, fs.readFileSync(path.join(root, f), 'utf8')]));
  const issues = [];
  for (const f of files) for (const i of fileIssues(f, sources[f], path.join(root, f))) issues.push({ file: f, ...i });
  issues.push(...areaIssues(root, files, sources));
  const plan = readSafe(() => readPlan(root), 'memory/plan.yaml', 'plan', issues);
  if (plan) issues.push(...planIssues(plan));
  const spec = readSafe(() => readSpec(root), SPEC, 'spec', issues);
  if (spec) issues.push(...specIssues(spec, plan));
  if (plan && spec) issues.push(...stepIssues(plan, spec));
  issues.push(...offlineIssues(root));
  const log = readSafe(() => readProblems(root), PROBLEMS, 'problems', issues);
  const testsText = files.filter(f => f.startsWith('tests/')).map(f => sources[f]).join('\n');
  if (log) issues.push(...problemIssues(log, { spec, plan, testsText }));
  if (plan) issues.push(...replacesIssues(root, plan, files.filter(f => f.startsWith('src/')).map(f => sources[f]).join('\n')));
  return { files, issues };
}

// Every old-game file a step replaces must exist, and once the step is done the rebuild code that ports it must name
// it ("Ported from the old src/stars.js"). Guards problems B8 and B12: a step claiming old files it does not cover.
function replacesIssues(root, plan, gameText) {
  const paths = legacyLineCounts(root, plan), out = [];
  const add = detail => out.push({ file: 'memory/plan.yaml', rule: 'plan', line: 1, detail });
  for (const s of plan.steps || []) for (const f of listOf(s.replaces)) {
    if (!Object.hasOwn(paths, f)) add(`${s.id} replaces ${f}, which is not a known file in the old game`);
    else if (s.status === 'done' && !gameText.includes(f)) add(`${s.id} is done but no rebuild code says it ports ${f} (name it in a comment)`);
  }
  return out;
}

function readSafe(read, file, rule, issues) {
  try {
    return read();
  } catch (error) {
    issues.push({ file, rule, line: 1, detail: error.message });
    return null;
  }
}

function main(args) {
  if (args[0] === '--areas') {
    const files = inventory(ROOT);
    console.log(areaReport(ROOT, files, Object.fromEntries(files.map(f => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]))));
    return 0;
  }
  const { files, issues } = analyze();
  for (const i of issues) console.error(`rebuild/${i.file}:${i.line} [${i.rule}] ${i.detail}`);
  console.log(`Rebuild gate: ${files.length} files checked, ${issues.length} problems.`);
  return issues.length ? 1 : 0;
}

module.exports = { ROOT, inventory, analyze };
if (require.main === module) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error('Rebuild gate could not run: ' + error.message);
    process.exitCode = 1;
  }
}
