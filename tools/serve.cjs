// The dev server for the preview (S175): serves the repo folder like `python -m http.server`, but tells the browser to check every
// file for a newer copy each time (Cache-Control: no-cache). With the plain server the browser kept its own copies of the game's
// modules and could run a fresh file against an old one (an update stopped the station loading: follow.reach is not a function).
// Usage: node tools/serve.cjs [port] [web-root] (defaults to port 8080 and the rebuild folder).
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.cjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.woff2': 'font/woff2', '.wasm': 'application/wasm',
  '.m4a': 'audio/mp4', '.txt': 'text/plain', '.md': 'text/plain',
};

// The file a request asks for, never outside the repo folder: { file, folder } (a folder means its index.html), or null.
function fileFor(url, root = ROOT) {
  const wanted = decodeURIComponent(new URL(url, 'http://local').pathname);
  const full = path.join(root, path.normalize(wanted));
  if (full !== root && !full.startsWith(root + path.sep)) return null;
  const folder = fs.existsSync(full) && fs.statSync(full).isDirectory();
  return { file: folder ? path.join(full, 'index.html') : full, folder };
}

// Answers one request: the file with no-cache, a folder's slash, 403 outside the repo, 404 when missing.
function answer(req, res, root = ROOT) {
  const found = fileFor(req.url, root);
  if (!found) return res.writeHead(403).end();
  const bare = req.url.split('?')[0];
  if (found.folder && !bare.endsWith('/')) return res.writeHead(301, { Location: `${bare}/` }).end(); // (so its relative paths work)
  if (!fs.existsSync(found.file)) return res.writeHead(404, { 'Cache-Control': 'no-cache' }).end('Not found');
  const type = TYPES[path.extname(found.file).toLowerCase()] || 'application/octet-stream';
  return res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' }).end(fs.readFileSync(found.file));
}

function serve(port = 8080, root = ROOT) {
  const server = http.createServer((req, res) => answer(req, res, root));
  server.listen(port);
  return server;
}

if (require.main === module) {
  const [port, root] = process.argv.slice(2);
  serve(Number(port) || 8080, root ? path.resolve(root) : ROOT);
}
module.exports = { serve, answer, fileFor, ROOT };
