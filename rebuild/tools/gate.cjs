'use strict';
// The rebuild gate: every rule in gate-files.cjs (size, purpose, syntax, code that must never ship), gate-areas.cjs
// (areas, import layers, owners, mode contract, tests), plan-file.cjs and spec-file.cjs (plan and spec are well formed). All rules
// Read-only. All rules are hard: the rebuild starts clean, so there is no debt baseline. A failure means fix the code.
// Usage: node tools/gate.cjs [--areas]      (run from anywhere; it checks the rebuild folder it lives in)
const fs = require('node:fs');
const path = require('node:path');
const { fileIssues } = require('./gate-files.cjs');
const { areaIssues, areaReport } = require('./gate-areas.cjs');
const { readPlan, planIssues } = require('./plan-file.cjs');
const { SPEC, readSpec, specIssues } = require('./spec-file.cjs');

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
      else if (CHECKED.test(e.name)) out.push(path.relative(root, full).split(path.sep).join('/'));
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
  return { files, issues };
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
