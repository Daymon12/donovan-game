// Stars ⭐: one pile, shared by every game. You earn them by playing
// (smashing asteroids, zombie points...) and spend them in the ship builder
// to unlock parts. Two players playing together simply earn twice as many.
// Saved on this device. Never bought with real money.

const KEY = 'donovan-stars';
const START = 30; // a few to start with, so there's something to try

export function count() {
  try {
    const v = localStorage.getItem(KEY);
    return v === null ? START : Math.max(0, parseInt(v, 10) || 0);
  } catch { return START; }
}

function set(n) {
  try { localStorage.setItem(KEY, String(n)); } catch { /* not remembered */ }
}

export function add(n) {
  if (n > 0) set(count() + n);
}

// Spend n stars if there are enough. Returns true if it worked.
export function spend(n) {
  const have = count();
  if (have < n) return false;
  set(have - n);
  return true;
}
