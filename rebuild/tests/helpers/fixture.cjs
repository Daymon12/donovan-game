'use strict';
// Test helpers for the funnel's own tests: a tiny test runner, and throwaway rebuild folders (in the system temp folder)
// holding the real tools/areas.json plus whatever files a test writes, so the gate can be run against known-bad code.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');

const REBUILD = path.resolve(__dirname, '..', '..');

// Runs each named case; prints one line per failure and sets the exit code.
function run(cases) {
  let failed = 0;
  for (const [name, fn] of Object.entries(cases)) {
    try {
      fn();
    } catch (error) {
      failed++;
      console.error(`not ok: ${name}\n  ${String(error.message).split('\n').join('\n  ')}`);
    }
  }
  console.log(`${Object.keys(cases).length - failed} of ${Object.keys(cases).length} passed`);
  if (failed) process.exitCode = 1;
}

// A fresh rebuild folder with the real area map and package.json; files is {path: text}.
function fixture(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rebuild-gate-'));
  const put = (rel, text) => {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  };
  put('tools/areas.json', fs.readFileSync(path.join(REBUILD, 'tools/areas.json'), 'utf8'));
  put('package.json', '{ "type": "module" }\n');
  for (const [rel, text] of Object.entries(files)) put(rel, text);
  return root;
}

const PURPOSE = '// A test file that says what it is for, as every file must.\n';

// "file [rule]" strings for every issue the gate finds in a fixture.
function gateFindings(files) {
  const { analyze } = require(path.join(REBUILD, 'tools/gate.cjs'));
  const root = fixture(files);
  try {
    return analyze(root).issues.map(i => `${i.file} [${i.rule}]`);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

// Asserts the gate reports rule on file (and, when only is set, nothing else at all).
function expectRule(files, file, rule, only = false) {
  const found = gateFindings(files);
  assert.ok(found.includes(`${file} [${rule}]`), `expected ${file} [${rule}], got:\n${found.join('\n') || '(nothing)'}`);
  if (only) assert.deepEqual([...new Set(found)], [`${file} [${rule}]`]);
}

module.exports = { REBUILD, PURPOSE, run, fixture, gateFindings, expectRule, assert };
