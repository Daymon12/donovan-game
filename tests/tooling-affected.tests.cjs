'use strict';
// Tests the affected-test selector (tools/affected.cjs) and parallel check runner (tools/check.cjs runParallel).
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { REBUILD, run, assert } = require('./helpers/fixture.cjs');
const { affectedSuites, isStepClosing, requiresOf } = require('../tools/affected.cjs');
const { runParallel } = require('../tools/check.cjs');

function makeTempRepo(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rebuild-affected-'));
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  }
  return root;
}

run({
  'requiresOf extracts relative require paths and ignores comments and unrelated strings': () => {
    const src = [
      "// const x = require('./no.cjs');",
      "const a = require('./a.cjs');",
      "const b = require(\"../tools/b\");",
      "const c = require('node:fs');",
      "const s = \"require('./nope.cjs')\";",
    ].join('\n');
    assert.deepEqual(requiresOf(src), ['./a.cjs', '../tools/b']);
  },
  'isStepClosing detects status: done additions only': () => {
    assert.equal(isStepClosing('+    status: done\n'), true);
    assert.equal(isStepClosing('+    status: doing\n'), false);
    assert.equal(isStepClosing('-    status: done\n+    status: doing\n'), false);
    assert.equal(isStepClosing(''), false);
  },
  'affectedSuites walks transitive imports and always includes tools/gate.cjs': () => {
    const root = makeTempRepo({
      'src/core/a.js': 'export const a = 1;\n',
      'src/core/b.js': "import { a } from './a.js'; export const b = a + 1;\n",
      'src/kit/c.js': 'export const c = 3;\n',
      'tests/helpers/h.mjs': "export { b } from '../../src/core/b.js';\n",
      'tests/core-a.tests.mjs': "import { b } from './helpers/h.mjs'; console.log(b);\n",
      'tests/kit-c.tests.mjs': "import { c } from '../src/kit/c.js'; console.log(c);\n",
    });
    try {
      const res = affectedSuites(['src/core/a.js'], root);
      assert.equal(res.full, false);
      assert.deepEqual(res.suites, ['tools/gate.cjs', 'tests/core-a.tests.mjs']);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  },
  'affectedSuites forces full suite for broad config, lib/, or step closing': () => {
    const root = makeTempRepo({
      'src/core/a.js': 'export const a = 1;\n',
      'tests/core-a.tests.mjs': "import { a } from '../src/core/a.js'; console.log(a);\n",
      'tests/kit-c.tests.mjs': 'console.log(1);\n',
    });
    try {
      assert.equal(affectedSuites(['tools/areas.json'], root).full, true);
      assert.equal(affectedSuites(['package.json'], root).full, true);
      assert.equal(affectedSuites(['lib/babylon.js'], root).full, true);
      assert.equal(affectedSuites(['src/core/a.js'], root, { stepClosing: true }).full, true);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  },
  'affectedSuites falls back to full suite when a src file has no mapped tests': () => {
    const root = makeTempRepo({
      'src/core/orphan.js': 'export const x = 1;\n',
      'tests/core-other.tests.mjs': 'console.log(1);\n',
    });
    try {
      const res = affectedSuites(['src/core/orphan.js'], root);
      assert.equal(res.full, true);
      assert.match(res.reason, /no mapped tests/);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  },
  'affectedSuites narrows real repo leaf changes without running all suites': () => {
    const res = affectedSuites(['src/core/maps.js'], REBUILD);
    assert.equal(res.full, false);
    assert.ok(res.suites.includes('tools/gate.cjs'));
    assert.ok(res.suites.includes('tests/core-maps.tests.mjs'));
    const leaf = affectedSuites(['src/modes/farm/logjump.js'], REBUILD);
    assert.equal(leaf.full, false);
    assert.ok(leaf.suites.includes('tests/mode-farm-logjump.tests.mjs'));
    assert.ok(leaf.suites.length < res.suites.length, `expected fewer suites for logjump.js (${leaf.suites.length}) than maps.js (${res.suites.length})`);
  },
});

(async () => {
  const root = makeTempRepo({
    'tools/gate.cjs': '// pass\n',
    'tests/pass.tests.cjs': '// pass\n',
    'tests/fail.tests.cjs': '// fail\nprocess.exit(1);\n',
  });
  const log = console.log, err = console.error, write = process.stderr.write;
  console.log = console.error = () => {};
  process.stderr.write = () => true;
  try {
    const failed = await runParallel(['tools/gate.cjs', 'tests/pass.tests.cjs', 'tests/fail.tests.cjs'], true, root, { jobs: 2 });
    assert.deepEqual(failed, ['tests/fail.tests.cjs']);
  } catch (error) {
    console.log = log; console.error = err; process.stderr.write = write;
    console.error('not ok: runParallel reports failures\n  ' + error.message);
    process.exitCode = 1;
    return;
  } finally {
    console.log = log;
    console.error = err;
    process.stderr.write = write;
    fs.rmSync(root, { recursive: true, force: true });
  }
  console.log('runParallel: 1 of 1 passed');
})();
