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
  put('lib/babylonjs.serializers.min.js', '');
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
  'offline: with no internet only its own saved copy answers, never one another game left at the same address': async () => {
    const seen = [], on = {}, own = { match: async req => { seen.push(req); return 'ours'; } };
    const caches = { open: async name => (assert.match(name, /^rebuild-/), own), match: async () => 'somebody else' };
    const self = { addEventListener: (type, fn) => { on[type] = fn; } };
    const load = new Function('self', 'caches', 'fetch', 'location', 'Request', offline.serviceWorker(REBUILD));
    load(self, caches, async () => { throw Error('offline'); }, { origin: 'http://here' }, class {});
    let answer;
    on.fetch({ request: { method: 'GET', url: 'http://here/' }, respondWith: p => { answer = p; } });
    assert.equal(await answer, 'ours');
    assert.equal(seen.length, 1);
  },
  'offline: the real rebuild sw.js is up to date': () => assert.deepEqual(offline.offlineIssues(REBUILD), []),
  'installable: the game page links a manifest Chrome installs as an app, with its icons kept offline (S327, B56)': () => {
    const page = fs.readFileSync(path.join(REBUILD, 'index.html'), 'utf8');
    assert.match(page, /<link rel="manifest" href="manifest\.webmanifest">/);
    const app = JSON.parse(fs.readFileSync(path.join(REBUILD, 'manifest.webmanifest'), 'utf8'));
    assert.ok(app.name && app.short_name, 'a name and a short name');
    assert.ok(['standalone', 'fullscreen'].includes(app.display), 'opens as an app, not a browser tab');
    for (const url of [app.start_url, app.scope, ...app.icons.map(i => i.src)]) {
      assert.ok(!/^(\/|https?:)/.test(url), `${url} is relative, so it works under a GitHub Pages folder`);
    }
    assert.equal(app.scope, './');
    assert.equal(app.start_url, './', 'it starts on the game page, with nothing added to the address');
    const size = file => { const b = fs.readFileSync(path.join(REBUILD, file)); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };
    for (const want of ['192x192', '512x512']) {
      const icon = app.icons.find(i => i.sizes === want && i.type === 'image/png' && (i.purpose || 'any') === 'any');
      assert.ok(icon, `a ${want} png icon`);
      assert.equal(size(icon.src), want, `${icon.src} really is ${want}`);
    }
    assert.ok(app.icons.some(i => i.purpose === 'maskable'), 'a maskable icon for Android');
    const files = offline.offlineFiles(REBUILD);
    for (const f of ['manifest.webmanifest', ...app.icons.map(i => i.src)]) assert.ok(files.includes(f), `${f} is kept offline`);
    assert.match(offline.serviceWorker(REBUILD), /addEventListener\('fetch'/);
  },
});
