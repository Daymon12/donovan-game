import { DurableObject } from 'cloudflare:workers';
import { Lobby, newPlayer } from './lobby.js';

function networkKey(address) {
  if (!address.includes(':')) return address;
  const [start, end] = address.split('::');
  const left = start ? start.split(':') : [];
  const right = end ? end.split(':') : [];
  const groups = end === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return groups.slice(0, 4).map((group) => parseInt(group || '0', 16).toString(16)).join(':');
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/lobby' || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Donovan’s Games pairing', { status: url.pathname === '/health' ? 200 : 404 });
    }
    const origin = request.headers.get('Origin');
    const allowDev = env.ALLOW_DEV === 'true' && /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin || '');
    const pcPreview = origin === 'http://localhost:8080' || origin === 'http://127.0.0.1:8080';
    if (origin !== env.APP_ORIGIN && !pcPreview && !allowDev) return new Response('Origin is unavailable', { status: 403 });
    const invite = url.searchParams.get('invite');
    const address = request.headers.get('CF-Connecting-IPv6') || request.headers.get('CF-Connecting-IP');
    if (!invite && !address && !allowDev) return new Response('Network is unavailable', { status: 400 });
    if (invite && !/^[0-9a-f]{64}$/.test(invite)) return new Response('Invalid invite', { status: 400 });
    let id;
    try {
      id = invite
        ? env.LOBBY.idFromString(invite)
        : env.LOBBY.idFromName(`network:${address ? networkKey(address) : 'development'}`);
    } catch {
      return new Response('Invalid invite', { status: 400 });
    }
    return env.LOBBY.get(id).fetch(request);
  },
};

export class PairingLobby extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.lobby = new Lobby(() => ctx.getWebSockets());
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  fetch() {
    if (this.ctx.getWebSockets().length >= 20) return new Response('Room is busy', { status: 503 });
    const [client, server] = Object.values(new WebSocketPair());
    server.serializeAttachment(newPlayer(crypto.randomUUID()));
    this.ctx.acceptWebSocket(server);
    this.lobby.status();
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(socket, data) {
    this.lobby.receive(socket, data);
  }

  webSocketClose(socket, code, reason) {
    this.lobby.release(socket, false);
    socket.close(code, reason);
    this.lobby.status();
  }

  webSocketError(socket) {
    this.lobby.release(socket, false);
    socket.close(1011, 'Connection closed');
    this.lobby.status();
  }
}
