// Sound: the one owner of audio. Sound files are loaded once and kept ready; the little sounds (drum, clap, boom, the
// chickens' clucks and bawks, wing flaps) are made in code. iPads allow sound only after a touch, so unlock() runs on
// every press (start-up wires it to the stage) and plays a tiny silent sound the first time. Before that, every sound
// quietly does nothing: the game always works without sound.
import { loadBytes, loadBlob } from './assets.js';

// Sound files by name, each by its whole path so the offline copy holds it (core/assets.js).
export const FILES = { wave: 'assets/audio/wave.m4a' };
const NOTHING = { stop() {} };

// A burst of hiss (for claps, explosions and wings), seconds long.
function noise(c, seconds, rand) {
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = rand() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  return src;
}

// A gain that starts at volume and dies away to nothing by t + len.
function fade(c, t, volume, len) {
  const g = c.createGain();
  g.gain.setValueAtTime(volume, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  return g;
}

function filter(c, type, frequency, q = 1) {
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  f.Q.value = q;
  return f;
}

// One "buk": a short squawky blip that drops in pitch (long: the big "ba-GAWK", up then down).
function buk(c, t, volume, pitch, long = 0) {
  const o = c.createOscillator(), len = 0.07 + long;
  o.type = 'sawtooth';
  o.frequency.setValueAtTime((long ? 620 : 760) * pitch, t);
  if (long) o.frequency.exponentialRampToValueAtTime(1150 * pitch, t + 0.07);
  o.frequency.exponentialRampToValueAtTime((long ? 680 : 430) * pitch, t + len);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + 0.008);
  g.gain.setValueAtTime(volume, t + len * 0.6);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(filter(c, 'bandpass', 1500 * pitch, 1.6)).connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + len + 0.02);
}

// One pitched hit that drops from f0 to f1 over len seconds.
function thump(c, t, volume, f0, f1, len) {
  const o = c.createOscillator();
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + len * 0.72);
  o.connect(fade(c, t, volume, len)).connect(c.destination);
  o.start(t);
  o.stop(t + len + 0.01);
}

// The little sounds made in code. c(): the running audio context, or null before the first touch.
function made(c, rand) {
  return {
    drum(high = false, volume = 0.5) {
      const x = c();
      if (x) thump(x, x.currentTime, volume, high ? 260 : 150, high ? 120 : 55, 0.25);
    },
    click(volume = 0.25) {
      const x = c();
      if (x) thump(x, x.currentTime, volume, 1500, 700, 0.05);
    },
    clap(volume = 0.35) {
      const x = c();
      if (!x) return;
      const t = x.currentTime, src = noise(x, 0.12, rand);
      src.connect(filter(x, 'bandpass', 1400, 1.2)).connect(fade(x, t, volume, 0.11)).connect(x.destination);
      src.start(t);
    },
    boom(volume = 0.8) {
      const x = c();
      if (!x) return;
      const t = x.currentTime, src = noise(x, 1.2, rand), f = filter(x, 'lowpass', 1200);
      f.frequency.setValueAtTime(1200, t);
      f.frequency.exponentialRampToValueAtTime(90, t + 1.1);
      src.connect(f).connect(fade(x, t, volume, 1.15)).connect(x.destination);
      src.start(t);
      thump(x, t, volume, 90, 30, 0.7);
    },
    // A chicken clucking to itself: "buk... buk-buk".
    cluck(volume = 0.2, pitch = 1) {
      const x = c();
      if (!x) return;
      const n = 1 + Math.floor(rand() * 3);
      for (let k = 0; k < n; k++) buk(x, x.currentTime + k * (0.1 + rand() * 0.05), volume, pitch * (0.95 + rand() * 0.12));
    },
    // An excited chicken: "buk buk buk ba-GAWK!"
    bawk(volume = 0.3, pitch = 1) {
      const x = c();
      if (!x) return;
      for (let k = 0; k < 3; k++) buk(x, x.currentTime + k * 0.11, volume * 0.8, pitch * (1 + k * 0.04));
      buk(x, x.currentTime + 0.36, volume, pitch, 0.26);
    },
    // Wings flapping: two soft puffs of air.
    flap(volume = 0.12) {
      const x = c();
      if (!x) return;
      for (let k = 0; k < 2; k++) {
        const at = x.currentTime + k * 0.09, src = noise(x, 0.07, rand);
        src.connect(filter(x, 'bandpass', 520, 0.8)).connect(fade(x, at, volume, 0.065)).connect(x.destination);
        src.start(at);
      }
    },
  };
}

// A looping song with a volume knob, streamed through an audio element (a long song is too big to unpack at once).
function song(win, c, file, startVolume, load) {
  const el = new win.Audio(), gain = c.createGain();
  el.loop = true;
  gain.gain.value = startVolume;
  let node = null, stopped = false;
  load(file).then(blob => {
    if (stopped) return;
    el.src = win.URL.createObjectURL(blob);
    node = c.createMediaElementSource(el);
    node.connect(gain).connect(c.destination);
    return el.play();
  }).catch(() => { /* no music if it will not load or play: the game still works */ });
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
      if (el.src) win.URL.revokeObjectURL(el.src);
      el.removeAttribute('src');
      if (node) node.disconnect();
    },
  };
}

// Stopping a sound that already finished throws in some browsers; that is fine, it has stopped either way.
function stopQuietly(src) {
  try {
    src.stop();
  } catch {
    return false;
  }
  return true;
}

// win: the page's window (its AudioContext and Audio). load/loadSong: fetch a file's bytes / a song's blob.
export function createSound({ win = globalThis.window, files = FILES, load = loadBytes, loadSong = loadBlob, rand = Math.random } = {}) {
  let ctx = null;
  const buffers = {};
  const context = () => {
    const AC = win?.AudioContext || win?.webkitAudioContext;
    if (!ctx && AC) ctx = new AC();
    return ctx;
  };
  const running = () => (ctx && ctx.state === 'running' ? ctx : null);
  return {
    // On every press: wake audio up, with the tiny silent sound iPads need.
    unlock() {
      const c = context();
      if (!c || c.state === 'running') return;
      c.resume();
      const src = c.createBufferSource();
      src.buffer = c.createBuffer(1, 1, 22050);
      src.connect(c.destination);
      src.start(0);
    },
    async loadAll() {
      const c = context();
      if (!c) return;
      await Promise.all(Object.entries(files).map(async ([name, file]) => {
        try {
          buffers[name] = await c.decodeAudioData(await load(file));
        } catch {
          delete buffers[name]; // no sound if it cannot load: the game still works
        }
      }));
    },
    duration: name => buffers[name]?.duration || 0,
    play(name) {
      const c = running();
      if (!c || !buffers[name]) return NOTHING;
      const src = c.createBufferSource();
      src.buffer = buffers[name];
      src.connect(c.destination);
      src.start(0);
      return { stop: () => stopQuietly(src) };
    },
    music(file, startVolume = 0.4) {
      const c = context();
      return c ? song(win, c, file, startVolume, loadSong) : { volume() {}, stop() {} };
    },
    ...made(running, rand),
  };
}
