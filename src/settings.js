// Game settings, saved on the device so they stay the same next time.
// Each setting is a list of choices; we store which one is picked.

export const OPTIONS = {
  controls: {
    label: 'Steering',
    choices: [
      { name: 'Follow finger', value: 'finger' },   // the ship flies to your finger
      { name: 'Joystick',      value: 'joystick' }, // drag from where you touch, like a stick
    ],
    default: 0,
  },
  bulletSpeed: {
    label: 'Bullet speed',
    choices: [
      { name: 'Very slow', value: 200 },
      { name: 'Slow',      value: 300 },
      { name: 'Medium',    value: 400 },
      { name: 'Fast',      value: 550 },
      { name: 'Very fast', value: 750 },
    ],
    default: 2,
  },
  bulletSize: {
    label: 'Bullet size',
    choices: [
      { name: 'Small',  value: 0.75 },
      { name: 'Normal', value: 1 },
      { name: 'Big',    value: 1.3 },
      { name: 'Bigger', value: 1.6 },
      { name: 'Huge',   value: 2 },
    ],
    default: 1,
  },
  // Bird Words: Flap (tap to flap up, she drops when you stop) or Tap to go
  // (tap anywhere, or on a word, and she flies there herself).
  birdControls: {
    label: 'Controls',
    choices: [
      { name: 'Flap',      value: 'flap' },
      { name: 'Tap to go', value: 'go' },
    ],
    default: 0,
  },
  // Bird Words: how fast Momma Bird drops, and how hard a tap pushes her up.
  // Easier = slower fall (each tap still lifts her about the same height).
  birdFlying: {
    label: 'Flying',
    choices: [
      { name: 'Very easy', value: { gravity: 650, flap: -360, maxFall: 280 } },
      { name: 'Easy',      value: { gravity: 950, flap: -440, maxFall: 420 } },
      { name: 'Medium',    value: { gravity: 1300, flap: -530, maxFall: 620 } },
      { name: 'Hard',      value: { gravity: 1700, flap: -600, maxFall: 850 } },
    ],
    default: 1,
  },
};

const STORAGE_KEY = 'donovan-settings';
let picked = load();

function load() {
  const result = {};
  for (const key of Object.keys(OPTIONS)) result[key] = OPTIONS[key].default;
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    for (const key of Object.keys(OPTIONS)) {
      const i = saved[key];
      if (Number.isInteger(i) && i >= 0 && i < OPTIONS[key].choices.length) result[key] = i;
    }
  } catch { /* storage unavailable: use defaults */ }
  return result;
}

function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(picked)); } catch { /* ignore */ }
}

// The chosen choice for a setting, e.g. get('bulletSpeed') -> { name: 'Medium', value: 400 }
export function get(key) {
  return OPTIONS[key].choices[picked[key]];
}

// Pick choice number i for a setting. Returns the new choice.
export function set(key, i) {
  picked[key] = Math.min(OPTIONS[key].choices.length - 1, Math.max(0, i));
  save();
  return get(key);
}

// Which choice number is picked for a setting.
export function index(key) {
  return picked[key];
}

// The next choice, going back to the first after the last. Returns the new choice.
export function cycle(key) {
  picked[key] = (picked[key] + 1) % OPTIONS[key].choices.length;
  save();
  return get(key);
}

// Move a setting one step up (+1) or down (-1). Returns the new choice.
export function step(key, delta) {
  const max = OPTIONS[key].choices.length - 1;
  picked[key] = Math.min(max, Math.max(0, picked[key] + delta));
  save();
  return get(key);
}
