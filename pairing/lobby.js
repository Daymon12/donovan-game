// The co-op lobby: everyone on the same network shows up as a player.
//
//   idle    - just standing in the lobby
//   ready   - hosting: other players can tap them to join their party
//   guest   - in someone's party (partner = the host's id)
//   playing - the party started the game
//
// A party is two players: a host and one guest. The server only passes
// lobby events and WebRTC offers along; the host's device runs the game.
// (Used by the Cloudflare pairing worker and the home Wi-Fi server.)
const ROLES = ['idle', 'ready', 'guest', 'playing'];

export class Lobby {
  constructor(peers) {
    this.peers = peers;
  }

  send(peer, type, details = {}) {
    if (peer?.readyState === 1) peer.send(JSON.stringify({ type, ...details }));
  }

  info(peer) {
    return peer.deserializeAttachment();
  }

  set(peer, changes) {
    peer.serializeAttachment({ ...this.info(peer), ...changes });
  }

  open() {
    return this.peers().filter((peer) => peer.readyState === 1);
  }

  byId(id) {
    return id ? this.open().find((peer) => this.info(peer).id === id) : null;
  }

  status() {
    const players = this.open().map((peer) => {
      const { id, name, device, role, partner, host, aspect } = this.info(peer);
      return { id, name, device, role, partner, host: !!host, aspect };
    });
    for (const peer of this.open()) {
      this.send(peer, 'lobby', { you: this.info(peer).id, players });
    }
  }

  // Leave whatever party this player is in (and stop hosting).
  release(peer, notify = true) {
    const { role, partner } = this.info(peer);
    const other = this.byId(partner);
    this.set(peer, { role: 'idle', partner: null, host: false });
    if (other) {
      if (this.info(other).host) {
        // The guest left: the host keeps hosting (or goes back to the lobby if they were playing).
        this.set(other, { partner: null, role: this.info(other).role === 'playing' ? 'playing' : 'ready' });
        this.send(other, 'guest-left');
      } else {
        this.set(other, { role: 'idle', partner: null, host: false });
        this.send(other, 'ended');
      }
    } else if (role === 'playing') {
      this.set(peer, { role: 'idle' });
    }
    if (notify) this.status();
  }

  receive(peer, raw) {
    if (typeof raw !== 'string' || raw.length > 24_000) return;
    let data;
    try { data = JSON.parse(raw); } catch { return; }
    if (!data || typeof data !== 'object') return;
    const me = this.info(peer);
    const partner = this.byId(me.partner);
    switch (data.type) {
      case 'hello': {
        const name = String(data.name || '').replace(/[^\p{L}\p{N} '_-]/gu, '').trim().slice(0, 16);
        const device = data.device === 'tablet' ? 'tablet' : 'computer';
        const aspect = Math.min(3, Math.max(0.3, Number(data.aspect) || 1.5)); // (screen shape: the host makes the game this shape)
        this.set(peer, { name: name || (device === 'tablet' ? 'Tablet' : 'Computer'), device, aspect });
        this.status();
        break;
      }
      case 'ready':
        if (me.role !== 'idle') return;
        this.set(peer, { role: 'ready', host: true, partner: null });
        this.status();
        break;
      case 'unready':
        if (me.role !== 'ready') return;
        this.release(peer);
        break;
      case 'join': {
        const leader = this.byId(data.host);
        if (me.role !== 'idle' || !leader || leader === peer) return;
        const them = this.info(leader);
        if (them.role !== 'ready' || them.partner) {
          return this.send(peer, 'error', { message: `${them.name} isn’t taking players right now.` });
        }
        this.set(leader, { partner: me.id });
        this.set(peer, { role: 'guest', partner: them.id, host: false });
        this.send(leader, 'joined', { guest: me.id });
        this.send(peer, 'joined', { host: them.id });
        this.status();
        break;
      }
      case 'start':
        // The host starts: alone, or with their guest.
        if (!me.host || me.role !== 'ready') return;
        this.set(peer, { role: 'playing' });
        if (partner) {
          this.set(partner, { role: 'playing' });
          this.send(partner, 'start');
        }
        this.status();
        break;
      case 'signal':
        if (partner && ['description', 'candidate'].includes(data.signal?.kind)) {
          this.send(partner, 'signal', { signal: data.signal });
        }
        break;
      case 'relay':
        // Small game messages for the compatibility picture mode (home Wi-Fi server).
        if (partner && me.role === 'playing' && ['fallback', 'input', 'state'].includes(data.kind)) {
          this.send(partner, 'relay', { kind: data.kind, data: data.data });
        }
        break;
      case 'leave':
        this.release(peer);
        break;
    }
  }
}

export function newPlayer(id) {
  return { id, name: '', device: 'computer', role: ROLES[0], partner: null, host: false };
}
