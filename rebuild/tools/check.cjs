'use strict';
// Runs every rebuild check: the gate (tools/gate.cjs), then every tests/*.tests.{cjs,mjs} file, each in its own node process.
// The pre-commit hook runs this, so a commit only lands when all of it passes. Failing runs are logged for
// tools/problems.cjs (memory/log/checks.jsonl).
// Usage: node rebuild/tools/check.cjs [--quiet]    (--quiet: one line per pass, and only the failing output)
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const { readPlan, currentStep } = require('./plan-file.cjs');
const { CHECKS_LOG } = require('./problems.cjs');

const ROOT = path.resolve(__dirname, '..');

function suites(root = ROOT) {
  const dir = path.join(root, 'tests');
  const tests = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /\.tests\.(cjs|mjs)$/.test(f)).sort().map(f => 'tests/' + f) : [];
  return ['tools/gate.cjs', ...tests];
}

// Each suite gets a time limit, so a test that never finishes is a failure, never a funnel that hangs (problem B15).
const SUITE_MS = 120000;

function runAll(quiet, root = ROOT, { suiteMs = SUITE_MS } = {}) {
  const failed = [];
  for (const file of suites(root)) {
    if (!quiet) console.log('== ' + file);
    const r = spawnSync(process.execPath, [path.join(root, file)],
      { cwd: root, stdio: quiet ? 'pipe' : 'inherit', encoding: 'utf8', timeout: suiteMs, killSignal: 'SIGKILL' });
    if (r.status === 0) { console.log('PASS: ' + file); continue; }
    const timedOut = r.error?.code === 'ETIMEDOUT' || (r.status === null && r.signal);
    const output = [r.stdout, r.stderr].filter(Boolean).join('\n') + (timedOut ? `\nFAIL: timed out after ${suiteMs / 1000} s (it never finished)` : '');
    if (quiet) process.stderr.write(output.split('\n').slice(-30).join('\n') + '\n');
    console.error('FAIL: ' + file);
    failed.push({ suite: file, first: quiet ? firstError(output) : 'see the output above' });
  }
  console.log(failed.length ? `${failed.length} failed: ${failed.map(f => f.suite).join(', ')}` : 'All rebuild checks passed.');
  if (failed.length) recordFailure(root, failed);
  return failed.map(f => f.suite);
}

// Every failing run goes in memory/log/checks.jsonl (local), so tools/problems.cjs can show what keeps failing.
function recordFailure(root, failed) {
  let step = '';
  try {
    step = currentStep(readPlan(root))?.id || '';
  } catch (error) {
    step = 'plan unreadable: ' + error.message;
  }
  const file = path.join(root, CHECKS_LOG);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, JSON.stringify({ time: new Date().toISOString(), step, failed }) + '\n');
}

// The first line that says what went wrong, for the log.
function firstError(text) {
  const lines = String(text || '').split('\n').map(l => l.trim()).filter(Boolean);
  return (lines.find(l => /\[[a-z-]+\]|not ok|Error|FAIL/.test(l)) || lines[0] || '').slice(0, 200);
}

module.exports = { suites, runAll };
if (require.main === module) process.exitCode = runAll(process.argv.includes('--quiet')).length ? 1 : 0;
