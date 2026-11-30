// Sounds, played with the Web Audio API.
//
// iPads only allow sound after the first touch, so the first tap anywhere
// "unlocks" audio. Sounds are loaded once at startup and kept ready.
//
//   sound.play('wave')  -> starts it, returns something with .stop()
//   sound.duration('wave') -> length in seconds (0 if not loaded yet)

const FILES = {
  wave: 'assets/audio/wave.m4a', // the wave track (plays at the start and before each wave)
};

let ctx = null;
const buffers = {};

function context() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  return ctx;
}

// First touch: wake up audio (and play a tiny silent sound, which iPads need).
function unlock() {
  const c = context();
  if (!c) return;
  if (c.state !== 'running') c.resume();
  const silent = c.createBuffer(1, 1, 22050);
  const src = c.createBufferSource();
  src.buffer = silent;
  src.connect(c.destination);
  src.start(0);
}
window.addEventListener('pointerdown', unlock, { capture: true });

export async function loadAll() {
  const c = context();
  if (!c) return;
  await Promise.all(Object.entries(FILES).map(async ([name, url]) => {
    try {
      const data = await (await fetch(url)).arrayBuffer();
      buffers[name] = await c.decodeAudioData(data);
    } catch { /* no sound if it can't load - the game still works */ }
  }));
}

export function duration(name) {
  return buffers[name]?.duration || 0;
}

const NOTHING = { stop() {} };

export function play(name) {
  const c = context();
  if (!c || !buffers[name]) return NOTHING;
  if (c.state !== 'running') c.resume();
  const src = c.createBufferSource();
  src.buffer = buffers[name];
  src.connect(c.destination);
  src.start(0);
  return { stop() { try { src.stop(); } catch { /* already finished */ } } };
}

// Background music that loops, with a volume knob.
//   const m = sound.music('assets/audio/music.mp3', 0.4)
//   m.volume(0.1, 0.6)  -> slide to 0.1 over 0.6 seconds
//   m.stop()
// It streams from a file (a long song would take too much memory to
// unpack in one go like the short sounds above).
export function music(url, startVolume = 0.4) {
  const c = context();
  if (!c) return { volume() {}, stop() {} };
  if (c.state !== 'running') c.resume();
  const el = new Audio();
  el.loop = true;
  const gain = c.createGain();
  gain.gain.value = startVolume;
  let node = null;
  let stopped = false;
  // Load it as one blob first (iPads can be fussy streaming songs through the offline cache).
  fetch(url).then((r) => r.blob()).then((blob) => {
    if (stopped) return;
    el.src = URL.createObjectURL(blob);
    node = c.createMediaElementSource(el);
    node.connect(gain).connect(c.destination);
    el.play().catch(() => { /* no music if it won't play - the game still works */ });
  }).catch(() => {});
  return {
    volume(v, seconds = 0.5) {
      const t = c.currentTime;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(gain.gain.value, t);
      gain.gain.linearRampToValueAtTime(v, t + seconds);
    },
    stop() {
      stopped = true;
      el.pause();
      if (el.src) URL.revokeObjectURL(el.src);
      el.removeAttribute('src');
      if (node) node.disconnect();
    },
  };
}

// ---------- Little sounds made in code (no files needed) ----------

// A burst of hiss (for claps and explosions), `seconds` long.
function noise(c, seconds) {
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  return src;
}

function ready() {
  const c = context();
  if (!c || c.state !== 'running') return null; // (no sound before the first tap)
  return c;
}

// One drum hit: a "boom" that drops in pitch. high = the smaller drum.
export function drum(high = false, volume = 0.5) {
  const c = ready();
  if (!c) return;
  const t = c.currentTime;
  const o = c.createOscillator();
  const g = c.createGain();
  o.frequency.setValueAtTime(high ? 260 : 150, t);
  o.frequency.exponentialRampToValueAtTime(high ? 120 : 55, t + 0.18);
  g.gain.setValueAtTime(volume, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + 0.26);
}

// A hand clap: a short snap of hiss.
export function clap(volume = 0.35) {
  const c = ready();
  if (!c) return;
  const t = c.currentTime;
  const src = noise(c, 0.12);
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 1400;
  f.Q.value = 1.2;
  const g = c.createGain();
  g.gain.setValueAtTime(volume, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
  src.connect(f).connect(g).connect(c.destination);
  src.start(t);
}

// A big explosion: a deep thump and a rumble that dies away.
export function boom(volume = 0.8) {
  const c = ready();
  if (!c) return;
  const t = c.currentTime;
  const src = noise(c, 1.2);
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(1200, t);
  f.frequency.exponentialRampToValueAtTime(90, t + 1.1);
  const g = c.createGain();
  g.gain.setValueAtTime(volume, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 1.15);
  src.connect(f).connect(g).connect(c.destination);
  src.start(t);
  const o = c.createOscillator();
  const og = c.createGain();
  o.frequency.setValueAtTime(90, t);
  o.frequency.exponentialRampToValueAtTime(30, t + 0.6);
  og.gain.setValueAtTime(volume, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
  o.connect(og).connect(c.destination);
  o.start(t);
  o.stop(t + 0.72);
}

// ---------- Chickens 🐔 ----------

// One "buk": a short squawky blip that drops in pitch.
function buk(c, t, volume, pitch, long = 0) {
  const o = c.createOscillator();
  o.type = 'sawtooth';
  const len = 0.07 + long;
  if (long) {
    // (the big "ba-GAWK": up, then down)
    o.frequency.setValueAtTime(620 * pitch, t);
    o.frequency.exponentialRampToValueAtTime(1150 * pitch, t + 0.07);
    o.frequency.exponentialRampToValueAtTime(680 * pitch, t + len);
  } else {
    o.frequency.setValueAtTime(760 * pitch, t);
    o.frequency.exponentialRampToValueAtTime(430 * pitch, t + len);
  }
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 1500 * pitch;
  f.Q.value = 1.6;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + 0.008);
  g.gain.setValueAtTime(volume, t + len * 0.6);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(f).connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + len + 0.02);
}

// A chicken clucking to itself: "buk... buk-buk".
export function cluck(volume = 0.2, pitch = 1) {
  const c = ready();
  if (!c) return;
  const t = c.currentTime;
  const n = 1 + Math.floor(Math.random() * 3);
  for (let k = 0; k < n; k++) buk(c, t + k * (0.1 + Math.random() * 0.05), volume, pitch * (0.95 + Math.random() * 0.12));
}

// An excited chicken: "buk buk buk ba-GAWK!"
export function bawk(volume = 0.3, pitch = 1) {
  const c = ready();
  if (!c) return;
  const t = c.currentTime;
  for (let k = 0; k < 3; k++) buk(c, t + k * 0.11, volume * 0.8, pitch * (1 + k * 0.04));
  buk(c, t + 0.36, volume, pitch, 0.26);
}

// Wings flapping: two soft puffs of air.
export function flap(volume = 0.12) {
  const c = ready();
  if (!c) return;
  const t = c.currentTime;
  for (let k = 0; k < 2; k++) {
    const at = t + k * 0.09;
    const src = noise(c, 0.07);
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 520;
    f.Q.value = 0.8;
    const g = c.createGain();
    g.gain.setValueAtTime(volume, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.065);
    src.connect(f).connect(g).connect(c.destination);
    src.start(at);
  }
}
