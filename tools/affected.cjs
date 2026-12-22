'use strict';
// Picks the test suites affected by a list of changed files so pre-commit stays fast without skipping what matters.
// Always includes tools/gate.cjs. Walks the reverse import/require graph across src/, tools/, harness/, and tests/
// (including tests/helpers/), and falls back to the full suite for broad config/library changes, step-closing commits
// (status: done in memory/plan.yaml), or source files with no direct/indirect test edges.
const fs = require('node:fs');
const path = require('node:path');
const { lexJs, importsOf } = require('./gate-lex.cjs');

const CODE_DIRS = ['src', 'tools', 'harness', 'tests'];
const CODE_EXT = /\.(js|mjs|cjs)$/;
const TEST_FILE = /^tests\/[^/]+\.tests\.(cjs|mjs)$/;
const FULL_TRIGGERS = new Set(['package.json', 'tools/areas.json']);

function normalizeRel(file, prefix = '') {
  const clean = String(file || '').replace(/\\/g, '/').trim();
  if (!clean) return '';
  return prefix && clean.startsWith(prefix) ? clean.slice(prefix.length) : clean;
}

function listCodeFiles(root) {
  const out = [];
  const visit = dir => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) visit(full);
      else if (CODE_EXT.test(entry.name)) out.push(path.relative(root, full).split(path.sep).join('/'));
    }
  };
  for (const d of CODE_DIRS) visit(path.join(root, d));
  return out.sort();
}

// Extracts relative require('...') specs from JS/CJS using lexJs so comments and unrelated strings are ignored.
function requiresOf(src) {
  const { code, strings } = lexJs(src);
  const out = [];
  for (const s of strings) {
    const before = code.slice(Math.max(0, s.at - 24), s.at);
    if (/\brequire\s*\(\s*['"]$/.test(before) && s.text.startsWith('.')) out.push(s.text);
  }
  return out;
}

function resolveSpec(fromFile, spec, known) {
  if (!spec || !spec.startsWith('.')) return '';
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), spec));
  if (known.has(base)) return base;
  for (const ext of ['.js', '.cjs', '.mjs']) if (known.has(base + ext)) return base + ext;
  return '';
}

function buildReverseGraph(root) {
  const files = listCodeFiles(root);
  const known = new Set(files);
  const reverse = new Map();
  for (const file of files) {
    const src = fs.readFileSync(path.join(root, file), 'utf8');
    const specs = [...importsOf(src).map(i => i.spec), ...requiresOf(src)];
    for (const spec of specs) {
      const target = resolveSpec(file, spec, known);
      if (!target) continue;
      if (!reverse.has(target)) reverse.set(target, new Set());
      reverse.get(target).add(file);
    }
  }
  return { files, reverse };
}

function testsReachableFrom(startFile, reverse) {
  const seen = new Set([startFile]), queue = [startFile], tests = [];
  while (queue.length) {
    const cur = queue.shift();
    if (TEST_FILE.test(cur)) tests.push(cur);
    for (const parent of reverse.get(cur) || []) {
      if (!seen.has(parent)) { seen.add(parent); queue.push(parent); }
    }
  }
  return tests;
}

function allTestSuites(files) {
  return files.filter(f => TEST_FILE.test(f)).sort();
}

function isStepClosing(planDiff) {
  return /^\+\s*status:\s*done\b/m.test(String(planDiff || ''));
}

function addExisting(target, names, testSet) {
  for (const name of names) if (testSet.has(name)) target.add(name);
}

function selectForNonCode(file, toolingTests, testSet, selected) {
  if (file.startsWith('assets/maps/')) { addExisting(selected, ['tests/core-maps.tests.mjs', 'tests/shell-smoke.tests.mjs'], testSet); return true; }
  if (file.startsWith('assets/') || file === 'sw.js') { addExisting(selected, ['tests/tooling-offline.tests.cjs'], testSet); return true; }
  if (file === 'index.html' || file === 'smoke.html' || file === 'src/style.css') {
    addExisting(selected, ['tests/shell-smoke.tests.mjs', 'tests/tooling-offline.tests.cjs'], testSet);
    return true;
  }
  if (file.startsWith('memory/') || file.startsWith('.claude/') || file === 'RULES.md' || file.endsWith('.md')) {
    addExisting(selected, toolingTests, testSet);
    return true;
  }
  return false;
}

function affectedSuites(changedFiles, root, { prefix = '', full = false, stepClosing = false, ratioThreshold = 0.75 } = {}) {
  const { files, reverse } = buildReverseGraph(root);
  const allTests = allTestSuites(files);
  const fullResult = reason => ({ suites: ['tools/gate.cjs', ...allTests], full: true, reason });
  if (full) return fullResult('full check requested');
  if (stepClosing) return fullResult('step marked done in memory/plan.yaml');

  const changed = [...new Set(changedFiles.map(f => normalizeRel(f, prefix)).filter(Boolean))];
  if (!changed.length) return { suites: ['tools/gate.cjs'], full: false, reason: 'no game files changed' };

  const testSet = new Set(allTests);
  const toolingTests = allTests.filter(f => f.startsWith('tests/tooling-'));
  const selected = new Set();

  for (const file of changed) {
    if (FULL_TRIGGERS.has(file) || file.startsWith('lib/')) return fullResult(`broad change (${file})`);
    if (TEST_FILE.test(file)) { if (testSet.has(file)) selected.add(file); continue; }
    if (selectForNonCode(file, toolingTests, testSet, selected)) continue;
    if (file.startsWith('tools/') || file.startsWith('harness/')) {
      for (const t of toolingTests) selected.add(t);
    }
    const found = testsReachableFrom(file, reverse);
    if (found.length) { for (const t of found) selected.add(t); continue; }
    if (file.startsWith('src/') && CODE_EXT.test(file)) return fullResult(`no mapped tests for ${file}`);
  }

  const ordered = [...selected].sort();
  if (allTests.length >= 8 && ordered.length / allTests.length >= ratioThreshold) {
    return fullResult(`${ordered.length}/${allTests.length} tests affected`);
  }
  return { suites: ['tools/gate.cjs', ...ordered], full: false, reason: `${ordered.length}/${allTests.length} tests affected` };
}

module.exports = { affectedSuites, buildReverseGraph, isStepClosing, normalizeRel, requiresOf };
