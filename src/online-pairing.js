export function connectPairing(address, { invite, onMessage, onStatus }) {
  const url = new URL(address);
  if (invite && /^[a-f0-9]{64}$/.test(invite)) url.searchParams.set('invite', invite);
  let socket;
  let heartbeat;
  let retry;
  let stopped = false;

  function connect() {
    socket = new WebSocket(url);
    socket.onopen = () => {
      onStatus(true);
      heartbeat = setInterval(() => {
        if (socket.readyState === WebSocket.OPEN) socket.send('ping');
      }, 15_000);
    };
    socket.onmessage = ({ data }) => {
      if (data === 'pong') return;
      let message;
      try { message = JSON.parse(data); } catch { return; }
      onMessage(message);
    };
    socket.onclose = () => {
      clearInterval(heartbeat);
      if (stopped) return;
      onStatus(false);
      retry = setTimeout(connect, 2500);
    };
  }

  connect();
  return {
    send(type, payload) {
      if (socket.readyState !== WebSocket.OPEN) return false;
      socket.send(JSON.stringify({ type, ...payload }));
      return true;
    },
    close() {
      stopped = true;
      clearTimeout(retry);
      clearInterval(heartbeat);
      socket.close();
    },
  };
}

// The same lobby on the home Wi-Fi server (tools/local-coop.mjs): messages
// come in as server events and go out as small posts, one at a time, in order.
export function connectLan(base, { onMessage, onStatus }) {
  let key = null;
  let events;
  let retry;
  let stopped = false;
  let queue = Promise.resolve();

  async function connect() {
    try {
      const response = await fetch(new URL('/api/enter', base), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      if (stopped) return;
      key = result.key;
    } catch {
      if (!stopped) retry = setTimeout(connect, 2500);
      return;
    }
    const url = new URL('/api/events', base);
    url.searchParams.set('key', key);
    events = new EventSource(url);
    events.onopen = () => onStatus(true);
    events.onmessage = ({ data }) => {
      let message;
      try { message = JSON.parse(data); } catch { return; }
      onMessage(message);
    };
    events.onerror = () => {
      if (events.readyState !== EventSource.CLOSED || stopped) return;
      key = null;
      onStatus(false);
      retry = setTimeout(connect, 2500);
    };
  }

  function post(path, body) {
    return fetch(new URL(path, base), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
  }

  void connect();
  return {
    get key() { return key; },
    send(type, payload) {
      if (!key) return false;
      const body = { key, message: { type, ...payload } };
      queue = queue.then(() => post('/api/send', body)).then((r) => {
        if (r.status === 404 && body.key === key) { events?.close(); key = null; onStatus(false); retry = setTimeout(connect, 2500); }
      }).catch(() => {});
      return true;
    },
    close() {
      stopped = true;
      clearTimeout(retry);
      events?.close();
      if (key) navigator.sendBeacon(new URL('/api/leave', base), new Blob([JSON.stringify({ key })], { type: 'text/plain' }));
    },
  };
}
