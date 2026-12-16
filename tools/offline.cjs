'use strict';
// The offline file list (guardrail G4): writes sw.js, the service worker that keeps the game playable with no
// internet, from the files that are really there: the game page, scripts and stylesheet, bundled Babylon from
// lib/, and every assets/ file the game's code names. Nobody keeps the list by hand: ship.cjs runs this before
// each commit, and the gate fails when sw.js is out of date. The cache name carries the version from src/core/version.js.
// Usage: node tools/offline.cjs [--check]      (--check: exit 1 if sw.js is out of date, write nothing)
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SW = 'sw.js';
const LIBRARIES = ['lib/babylon.js', 'lib/babylonjs.loaders.min.js', 'lib/babylonjs.serializers.min.js'];

function walk(dir, rel = '') {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const r = rel ? `${rel}/${e.name}` : e.name;
    return e.isDirectory() ? walk(path.join(dir, e.name), r) : [r];
  });
}

// Every file the game needs offline, sorted so the list only changes when the files do.
function offlineFiles(root = ROOT) {
  const own = ['index.html', ...walk(path.join(root, 'src'), 'src').filter(f => /\.(js|css)$/.test(f))]
    .filter(f => fs.existsSync(path.join(root, f)));
  const code = own.filter(f => f.endsWith('.js')).map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
  const page = own.includes('index.html') ? fs.readFileSync(path.join(root, 'index.html'), 'utf8') : '';
  const assets = [...(code + '\n' + page).matchAll(/['"`](assets\/[^'"`\s]+\.[a-z0-9]+)['"`]/gi)].map(m => m[1]);
  const app = installFiles(root);
  return ['./', ...own.sort(), ...LIBRARIES, ...[...new Set([...assets, ...app.icons])].sort(), ...app.manifest];
}

// The web app manifest (what lets Chrome install the game as an app) and the icons it names.
function installFiles(root) {
  const file = path.join(root, 'manifest.webmanifest');
  if (!fs.existsSync(file)) return { manifest: [], icons: [] };
  const icons = (JSON.parse(fs.readFileSync(file, 'utf8')).icons || []).map(i => i.src);
  return { manifest: ['manifest.webmanifest'], icons };
}

function version(root = ROOT) {
  const file = path.join(root, 'src/core/version.js');
  const m = fs.existsSync(file) && fs.readFileSync(file, 'utf8').match(/VERSION\s*=\s*'([^']+)'/);
  return m ? m[1] : '0';
}

function serviceWorker(root = ROOT) {
  const files = offlineFiles(root).map(f => `  '${f}',`).join('\n');
  return `// The rebuild's service worker: keeps the game playable offline. Written by tools/offline.cjs from the files that
// are really there; do not edit by hand (the gate checks it). Network first, so updates arrive on the next launch,
// and its own saved copy (never another game's) when there is no internet. The cache name follows src/core/version.js.
const CACHE = 'rebuild-${version(root)}';
const FILES = [
${files}
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('rebuild-') && k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  event.respondWith(fetch(new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' }))
    .then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req, copy));
      return res;
    })
    .catch(() => caches.open(CACHE).then(c => c.match(req, { ignoreSearch: true }))));
});
`;
}

// For the gate: an issue when sw.js is missing or differs from what would be written now.
function offlineIssues(root = ROOT) {
  const file = path.join(root, SW);
  if (!fs.existsSync(path.join(root, 'index.html'))) return [];
  const missing = offlineFiles(root).filter(f => !fs.existsSync(path.join(root, f)));
  const issues = missing.map(f => ({ file: SW, rule: 'offline', line: 1, detail: `Missing offline file: ${f}` }));
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== serviceWorker(root)) {
    issues.push({ file: SW, rule: 'offline', line: 1, detail: 'sw.js is out of date: run node tools/offline.cjs from the game folder' });
  }
  return issues;
}

function write(root = ROOT) {
  const text = serviceWorker(root), file = path.join(root, SW);
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === text) return false;
  fs.writeFileSync(file, text);
  return true;
}

module.exports = { LIBRARIES, offlineFiles, serviceWorker, offlineIssues, write };
if (require.main === module) {
  if (process.argv.includes('--check')) process.exitCode = offlineIssues().length ? 1 : 0;
  else console.log(write() ? 'offline: sw.js written' : 'offline: sw.js already up to date');
}
