import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { randomUUID } from 'node:crypto';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Lobby, newPlayer } from '../pairing/lobby.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.argv.find((a) => a.startsWith('--port='))?.slice(7) || process.env.DONOVAN_LAN_PORT || 8080);
const addresses = Object.values(networkInterfaces()).flat()
  .filter((address) => address.family === 'IPv4' && !address.internal)
  .map((address) => address.address);
const localNames = new Set(['localhost', '127.0.0.1', ...addresses]);
// Everyone on the Wi-Fi is a player in one lobby (pairing/lobby.js). Each
// player has a secret key (for their own requests) and a public id.
const clients = new Map(); // key -> peer
const frames = new Map();  // host id -> { image, number } (compatibility picture mode)
const lobby = new Lobby(() => [...clients.values()]);

const contentTypes = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
  '.glb': 'model/gltf-binary', '.woff2': 'font/woff2',
};

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

// A lobby player, shaped like a Cloudflare WebSocket so the lobby can use it.
function makePeer() {
  let attachment = newPlayer(randomUUID());
  const peer = {
    key: randomUUID(), stream: null, queue: [], seen: Date.now(), readyState: 1,
    send(text) {
      const event = `data: ${text}\n\n`;
      if (peer.stream) peer.stream.write(event);
      else if (peer.queue.length < 64) peer.queue.push(event);
    },
    serializeAttachment(value) { attachment = value; },
    deserializeAttachment() { return attachment; },
  };
  return peer;
}

function remove(peer) {
  if (!peer || !clients.has(peer.key)) return;
  lobby.release(peer, false);
  frames.delete(peer.deserializeAttachment().id);
  clients.delete(peer.key);
  peer.readyState = 3;
  peer.stream?.end();
  lobby.status();
}

async function readBody(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error('Message too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function api(req, res, url) {
  if (req.method === 'GET' && url.pathname === '/api/hello') return json(res, 200, { lobby: true });
  if (req.method === 'GET' && url.pathname === '/api/frame') {
    const peer = clients.get(url.searchParams.get('key'));
    if (!peer) return json(res, 403, { error: 'Join first.' });
    const frame = frames.get(peer.deserializeAttachment().partner);
    if (!frame || frame.number === Number(url.searchParams.get('after'))) {
      res.writeHead(204, { 'Cache-Control': 'no-store' }).end();
    } else {
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store', 'X-Frame': frame.number }).end(frame.image);
    }
    return;
  }
  if (req.method === 'GET' && url.pathname === '/api/events') {
    const peer = clients.get(url.searchParams.get('key'));
    if (!peer) return json(res, 404, { error: 'This session ended.' });
    peer.stream?.end();
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
    peer.stream = res;
    res.write(': connected\n\n');
    for (const message of peer.queue.splice(0)) res.write(message);
    lobby.status();
    res.once('close', () => {
      if (peer.stream !== res) return;
      peer.stream = null;
      peer.seen = Date.now();
    });
    return;
  }
  if (req.method !== 'POST' || req.headers.origin !== url.origin) {
    return json(res, 403, { error: 'Open this game from its local address.' });
  }
  if (url.pathname === '/api/frame') {
    const peer = clients.get(req.headers['x-session']);
    const me = peer?.deserializeAttachment();
    if (!me?.host || me.role !== 'playing') return json(res, 403, { error: 'Start the game first.' });
    const image = await readBody(req, 300_000);
    frames.set(me.id, { image, number: (frames.get(me.id)?.number || 0) + 1 });
    return json(res, 200, {});
  }
  const body = JSON.parse(await readBody(req, 32_768));
  if (url.pathname === '/api/enter') {
    if (clients.size >= 20) return json(res, 409, { error: 'The lobby is full.' });
    const peer = makePeer();
    clients.set(peer.key, peer);
    return json(res, 200, { key: peer.key });
  }
  const peer = clients.get(body.key);
  if (!peer) return json(res, 404, { error: 'This session ended.' });
  peer.seen = Date.now();
  if (url.pathname === '/api/leave') remove(peer);
  else if (url.pathname === '/api/send' && body.message && typeof body.message === 'object') {
    lobby.receive(peer, JSON.stringify(body.message));
  } else return json(res, 404, { error: 'That action is unavailable.' });
  return json(res, 200, {});
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (!localNames.has(url.hostname)) return json(res, 403, { error: 'Use the PC’s local address.' });
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (!['GET', 'HEAD'].includes(req.method)) return json(res, 405, { error: 'Method unavailable.' });
    const path = decodeURIComponent(url.pathname === '/' ? '/lan.html' : url.pathname);
    if (!/^\/(?:lan\.html|index\.html|manifest\.webmanifest|(?:src|lib|assets|icons|planets)\/.+)$/.test(path)
      || path.split('/').some((part) => part.startsWith('.')) || path.includes('\\')) {
      return json(res, 404, { error: 'File not found.' });
    }
    const file = resolve(root, `.${path}`);
    if (!file.startsWith(root + sep)) return json(res, 404, { error: 'File not found.' });
    const info = await stat(file).catch(() => null);
    if (!info?.isFile()) return json(res, 404, { error: 'File not found.' });
    res.writeHead(200, {
      'Content-Type': contentTypes[extname(file)] || 'application/octet-stream',
      'Content-Length': info.size, 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'HEAD') res.end();
    else createReadStream(file).on('error', () => res.destroy()).pipe(res);
  } catch {
    if (!res.headersSent) json(res, 400, { error: 'Could not open that request.' });
    else res.end();
  }
}).listen(port, '0.0.0.0', () => {
  console.log(`This PC: http://localhost:${port}/`);
  for (const address of addresses) console.log(`iPad:    http://${address}:${port}/`);
});

setInterval(() => {
  for (const client of clients.values()) {
    if (client.stream) client.stream.write(': keepalive\n\n');
    else if (Date.now() - client.seen > 15_000) remove(client);
  }
}, 5_000).unref();
