'use strict';
// Tests the dev server (tools/serve.cjs, S175): every file it serves tells the browser to check for a newer copy (no-cache), so
// the preview never runs a fresh module against an old one; a folder redirects to its slash and serves its index.html; it never
// serves outside the repo folder; a missing file is a 404.
const { run, assert } = require('./helpers/fixture.cjs');
const { answer, fileFor, ROOT } = require('../tools/serve.cjs');

// One request straight to the server's answer, with a stand-in response that records what it was sent.
function get(url) {
  const out = { status: 0, headers: {}, body: '' };
  const res = {
    writeHead(status, headers = {}) { out.status = status; out.headers = headers; return res; },
    end(body = '') { out.body = String(body); return res; },
  };
  answer({ url }, res);
  return out;
}

run({
  'the dev server serves the game with no-cache on every file, folders by their index, and nothing outside the repo (S175)': () => {
    const page = get('/rebuild/');
    assert.equal(page.status, 200);
    assert.match(page.headers['Content-Type'], /text\/html/);
    assert.equal(page.headers['Cache-Control'], 'no-cache', 'the browser checks for a newer copy every time');
    const module = get('/rebuild/src/main.js');
    assert.equal(module.headers['Content-Type'], 'text/javascript', 'modules are served as JavaScript');
    assert.equal(module.headers['Cache-Control'], 'no-cache');
    const bare = get('/rebuild');
    assert.equal(bare.status, 301, 'a folder without its slash is sent to it, so its relative paths work');
    assert.equal(bare.headers.Location, '/rebuild/');
    assert.equal(get('/rebuild/nothing-here.js').status, 404);
    for (const sneaky of ['/../../outside.txt', '/%2e%2e/%2e%2e/outside.txt']) {
      assert.ok(fileFor(sneaky).file.startsWith(ROOT), 'a path climbing up still stays inside the repo folder');
    }
    assert.ok(fileFor('/rebuild/').file.startsWith(ROOT));
  },
});
