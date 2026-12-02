'use strict';
// Runs every rebuild check: the gate (tools/gate.cjs), then every tests/*.tests.{cjs,mjs} file, each in its own node process.
// The pre-commit hook runs this, so a commit only lands when all of it passes.
// Usage: node rebuild/tools/check.cjs [--quiet]    (--quiet: one line per pass, and only the failing output)
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');

function suites(root = ROOT) {
  const dir = path.join(root, 'tests');
  const tests = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /\.tests\.(cjs|mjs)$/.test(f)).sort().map(f => 'tests/' + f) : [];
  return ['tools/gate.cjs', ...tests];
}

function runAll(quiet, root = ROOT) {
  const failed = [];
  for (const file of suites(root)) {
    if (!quiet) console.log('== ' + file);
    const r = spawnSync(process.execPath, [path.join(root, file)], { cwd: root, stdio: quiet ? 'pipe' : 'inherit', encoding: 'utf8' });
    if (r.status === 0) { console.log('PASS: ' + file); continue; }
    if (quiet) process.stderr.write([r.stdout, r.stderr].filter(Boolean).join('\n').split('\n').slice(-30).join('\n') + '\n');
    console.error('FAIL: ' + file);
    failed.push(file);
  }
  console.log(failed.length ? `${failed.length} failed: ${failed.join(', ')}` : 'All rebuild checks passed.');
  return failed;
}

module.exports = { suites, runAll };
if (require.main === module) process.exitCode = runAll(process.argv.includes('--quiet')).length ? 1 : 0;
