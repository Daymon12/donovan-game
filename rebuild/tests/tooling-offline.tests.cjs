'use strict';
// Tests the offline file list (tools/offline.cjs, guardrail G4): it lists the rebuild's own files, Babylon and every
// asset the code names; a new game file makes sw.js out of date, which the gate refuses; writing it fixes that; and
// the cache name follows the version in src/core/version.js. The real rebuild's sw.js must be up to date.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { REBUILD, run, assert } = require('./helpers/fixture.cjs');
const offline = require('../tools/offline.cjs');

function tempRebuild() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rebuild-offline-'));
  const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), t); };
  put('index.html', '<!doctype html>');
  put('src/core/version.js', "export const VERSION = '2.3.4';\n");
  put('src/kit/hen.js', "const model = 'assets/kenney/hen.glb';\n");
  put('assets/kenney/hen.glb', '');
  put('lib/babylon.js', '');
  put('lib/babylonjs.loaders.min.js', '');
  return { root, put };
}

run({
  'offline: lists own files, Babylon, and the assets the code names': () => {
    const { root } = tempRebuild();
    const files = offline.offlineFiles(root);
    assert.ok(files.includes('src/kit/hen.js'));
    assert.ok(files.includes('lib/babylon.js'));
    assert.ok(files.includes('assets/kenney/hen.glb'));
    assert.ok(files.every(file => !file.startsWith('../')));
    assert.match(offline.serviceWorker(root), /const CACHE = 'rebuild-2\.3\.4';/);
  },
  'offline: a missing bundled asset is refused even when sw.js is current': () => {
    const { root } = tempRebuild();
    offline.write(root);
    fs.unlinkSync(path.join(root, 'assets/kenney/hen.glb'));
    assert.match(offline.offlineIssues(root)[0].detail, /missing.*assets\/kenney\/hen\.glb/i);
  },
  'offline: a new game file makes sw.js out of date until it is written again': () => {
    const { root, put } = tempRebuild();
    assert.equal(offline.offlineIssues(root).length, 1);
    offline.write(root);
    assert.deepEqual(offline.offlineIssues(root), []);
    put('src/kit/crate.js', '// a crate\n');
    assert.match(offline.offlineIssues(root)[0].detail, /out of date/);
    assert.equal(offline.write(root), true);
    assert.equal(offline.write(root), false);
  },
  'offline: the real rebuild sw.js is up to date': () => assert.deepEqual(offline.offlineIssues(REBUILD), []),
});
