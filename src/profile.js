// Co-op (lan.html): the PC runs a copy of the game for the player on the
// other device, inside a hidden frame. This runs first in that copy
// (index.html?profile=...), before the game:
//
// - Their own saves: stars, ship, levels... everything the game keeps on
//   the device is kept under their name instead, so the tablet earns its own.
// - Their sound goes to their device (lan.html sends it), not the PC speakers.
// - Drawn as sharp as their screen (dpr), not the PC's.
// (A plain script, not a module, so it's in place before the game starts.)
(function () {
  const params = new URLSearchParams(location.search);
  const profile = params.get('profile');
  if (!profile || !/^[a-z0-9]{6,40}$/.test(profile)) return;
  window.remotePlayer = profile;

  // ---- Saves, under this player's name ----
  const real = window.localStorage;
  const prefix = `player:${profile}:`;
  const own = () => {
    const keys = [];
    for (let i = 0; i < real.length; i++) {
      const k = real.key(i);
      if (k && k.startsWith(prefix)) keys.push(k.slice(prefix.length));
    }
    return keys;
  };
  const storage = {
    getItem: (k) => real.getItem(prefix + k),
    setItem: (k, v) => real.setItem(prefix + k, String(v)),
    removeItem: (k) => real.removeItem(prefix + k),
    clear: () => own().forEach((k) => real.removeItem(prefix + k)),
    key: (i) => own()[i] ?? null,
    get length() { return own().length; },
  };
  try {
    Object.defineProperty(window, 'localStorage', { configurable: true, get: () => storage });
  } catch { /* falls back to the PC's saves */ }

  // ---- Sound: into a stream for the other device ----
  for (const name of ['AudioContext', 'webkitAudioContext']) {
    const Base = window[name];
    if (!Base) continue;
    window[name] = class extends Base {
      constructor(...args) {
        super(...args);
        this.remoteOut = this.createMediaStreamDestination();
        window.remoteAudio = this.remoteOut.stream;
      }

      get destination() { return this.remoteOut; }
    };
  }

  // ---- Sharpness ----
  const dpr = Number(params.get('dpr'));
  if (dpr > 0 && dpr <= 4) {
    try { Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => dpr }); } catch { /* fine */ }
  }
}());
