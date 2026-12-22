'use strict';
// Runs rebuild checks: the gate (tools/gate.cjs), then tests/*.tests.{cjs,mjs} files, each in its own node process.
// Full runs remain the default (`node tools/check.cjs`). Pass --affected to run only tests affected by staged files
// (used by pre-commit). Failing runs are logged for tools/problems.cjs (memory/log/checks.jsonl).
// Usage: node tools/check.cjs [--quiet] [--affected] [--jobs N]
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const { readPlan, currentStep } = require('./plan-file.cjs');
const { CHECKS_LOG } = require('./problems.cjs');
const { affectedSuites, isStepClosing } = require('./affected.cjs');
const { repoLayout } = require('./layout.cjs');

const ROOT = path.resolve(__dirname, '..');

function defaultJobs() {
  return Math.min(4, Math.max(1, os.cpus().length || 1));
}

function suites(root = ROOT) {
  const dir = path.join(root, 'tests');
  const tests = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /\.tests\.(cjs|mjs)$/.test(f)).sort().map(f => 'tests/' + f) : [];
  return ['tools/gate.cjs', ...tests];
}

// Each suite gets a time limit, so a test that never finishes is a failure, never a funnel that hangs (problem B15).
const SUITE_MS = 120000;

function handleResult(file, { status, stdout, stderr, timedOut }, quiet, suiteMs) {
  if (status === 0) { console.log('PASS: ' + file); return null; }
  const output = [stdout, stderr].filter(Boolean).join('\n')
    + (timedOut ? `\nFAIL: timed out after ${suiteMs / 1000} s (it never finished)` : '');
  if (quiet) process.stderr.write(output.split('\n').slice(-30).join('\n') + '\n');
  console.error('FAIL: ' + file);
  return { suite: file, first: quiet ? firstError(output) : 'see the output above' };
}

function runAll(quiet, root = ROOT, { suiteMs = SUITE_MS } = {}) {
  const failed = [];
  for (const file of suites(root)) {
    if (!quiet) console.log('== ' + file);
    const r = spawnSync(process.execPath, [path.join(root, file)],
      { cwd: root, stdio: quiet ? 'pipe' : 'inherit', encoding: 'utf8', timeout: suiteMs, killSignal: 'SIGKILL' });
    const timedOut = r.error?.code === 'ETIMEDOUT' || (r.status === null && Boolean(r.signal));
    const fail = handleResult(file, { status: r.status, stdout: r.stdout, stderr: r.stderr, timedOut }, quiet, suiteMs);
    if (fail) failed.push(fail);
  }
  console.log(failed.length ? `${failed.length} failed: ${failed.map(f => f.suite).join(', ')}` : 'All rebuild checks passed.');
  if (failed.length) recordFailure(root, failed);
  return failed.map(f => f.suite);
}

function spawnSuite(file, quiet, root, suiteMs) {
  return new Promise(resolve => {
    if (!quiet) console.log('== ' + file);
    const chunks = { out: [], err: [] };
    let timedOut = false, settled = false;
    const child = spawn(process.execPath, [path.join(root, file)], { cwd: root, stdio: quiet ? 'pipe' : 'inherit' });
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, suiteMs);
    const done = status => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const out = Buffer.concat(chunks.out).toString('utf8'), err = Buffer.concat(chunks.err).toString('utf8');
      resolve(handleResult(file, { status, stdout: out, stderr: err, timedOut }, quiet, suiteMs));
    };
    if (quiet) {
      child.stdout.on('data', d => chunks.out.push(d));
      child.stderr.on('data', d => chunks.err.push(d));
    }
    child.on('error', err => { chunks.err.push(Buffer.from(err.message + '\n')); done(1); });
    child.on('close', code => done(code));
  });
}

async function runParallel(list, quiet, root = ROOT, { suiteMs = SUITE_MS, jobs = defaultJobs() } = {}) {
  const failed = [], rest = [];
  for (const file of list) {
    if (file === 'tools/gate.cjs') {
      const f = await spawnSuite(file, quiet, root, suiteMs);
      if (f) failed.push(f);
    } else rest.push(file);
  }
  let next = 0;
  const workers = Array.from({ length: Math.min(Math.max(1, jobs), rest.length) }, async () => {
    while (next < rest.length) {
      const file = rest[next++];
      const f = await spawnSuite(file, quiet, root, suiteMs);
      if (f) failed.push(f);
    }
  });
  await Promise.all(workers);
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

function stagedPlan(root) {
  const layout = repoLayout(root);
  if (!layout) return { suites: suites(root), full: true, reason: 'not in a git repo' };
  const files = (spawnSync('git', ['-C', layout.repo, 'diff', '--cached', '--name-only', '-z'], { encoding: 'utf8' }).stdout || '')
    .split('\0').filter(Boolean).filter(f => f.startsWith(layout.prefix));
  const diff = spawnSync('git', ['-C', layout.repo, 'diff', '--cached', '--', `${layout.prefix}memory/plan.yaml`], { encoding: 'utf8' }).stdout || '';
  return affectedSuites(files, root, { prefix: layout.prefix, stepClosing: isStepClosing(diff) });
}

async function cli(args) {
  const quiet = args.includes('--quiet');
  const affected = args.includes('--affected');
  const ji = args.indexOf('--jobs');
  const jobs = ji >= 0 ? Math.max(1, Number(args[ji + 1]) || defaultJobs()) : defaultJobs();
  const plan = affected ? stagedPlan(ROOT) : { suites: suites(ROOT), full: true, reason: 'full check' };
  if (affected) console.log(`check: ${plan.full ? 'full' : 'affected'} (${plan.suites.length} suites: ${plan.reason})`);
  const failed = await runParallel(plan.suites, quiet, ROOT, { jobs });
  return failed.length ? 1 : 0;
}

module.exports = { suites, runAll, runParallel, defaultJobs };
if (require.main === module) cli(process.argv.slice(2)).then(code => { process.exitCode = code; });
