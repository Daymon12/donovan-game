// Space Rocks is the big galaxy, and every other game is a planet in it.
//
// Fly over a game's planet and a rocket drops you off in that game, at the
// furthest you've got there (the planet's "top level": Zombie Jeep's wave,
// Mountain Climb's peak). Each game has a spaceship parked in it (Zombie
// Jeep from wave 9, Mountain Climb on top of every peak): get in and you lift
// off from that game's planet, out into space, and can fly to any planet.
// The map shows them all, and your space station (fly in to customize
// your ship). Space Rocks starts you where your ship was last; the Zombie
// Jeep and Mountain tiles are wormholes that drop you out next to their planet.
//
// Saved on the device (so it survives closing the app):
//   - each planet's top level: { zombie: { wave, ... }, mountain: { peak, ... } }
//   - the trip: which planet you lifted off from, while you're out in space.
//     Open the app mid trip and you're back out in space.

const TRIP = 'donovan-trip';
const LEVELS = 'donovan-planets';

// The game planets: where each one is in space (from where space starts),
// what it looks like, and how to tell which level is further on.
export const PLANETS = {
  zombie: {
    name: 'Zombie Planet', icon: '🧟', color: '#5fae3e', kind: 'craters', dx: -1300, dy: 450,
    level: (s) => s.wave || 1,
    levelName: (s) => `Wave ${s.wave || 1}`,
  },
  mountain: {
    name: 'Mountain Planet', icon: '⛰️', color: '#b8743f', kind: 'bands', dx: 1300, dy: -450,
    level: (s) => s.peak || 0,
    levelName: (s) => `Peak ${(s.peak || 0) + 1}`,
  },
  chicken: {
    name: 'Chicken Planet', icon: '🐔', color: '#d4af58', kind: 'bands', dx: 2630, dy: -870,
    level: () => 1,
    levelName: () => '',
  },
};

const CHICKEN_PLANET = 'donovan-chicken-planet';

export function chickenPlanetUnlocked() {
  return read(CHICKEN_PLANET) === true;
}

export function unlockChickenPlanet() {
  write(CHICKEN_PLANET, true);
}

// Your space station: where you customize your ship (the Hangar). Fly in
// to dock. It's out in space too, between the planets.
export const STATION = { name: 'My Space Station', icon: '🛠️', color: '#ffd84d', dx: 0, dy: -750 };

// ---------- Where your ship was last (Space Rocks starts you there) ----------

const SPOT = 'donovan-space-spot';

export function saveSpot(x, y) {
  write(SPOT, { x: Math.round(x), y: Math.round(y) });
}

export function lastSpot() {
  const p = read(SPOT);
  return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? p : null;
}

// ---------- Rock damage (only the space station fixes it) ----------

const DAMAGE = 'donovan-space-damage';

// How many health blocks each ship has lost: { Blue: 3, Orange: 0 }.
export function saveDamage(name, lost) {
  write(DAMAGE, { ...(read(DAMAGE) || {}), [name]: Math.max(0, Math.round(lost)) });
}

export function lastDamage(name) {
  const n = (read(DAMAGE) || {})[name];
  return Number.isFinite(n) ? n : 0;
}

// ---------- The trip (while you're out in space) ----------

export function save(trip) {
  write(TRIP, trip);
}

export function load() {
  const trip = read(TRIP);
  if (!trip || !PLANETS[trip.from]) return null;
  // (An older trip carried the game's level with it: keep that.)
  if (trip.state) saveLevel(trip.from, trip.state);
  return trip;
}

export function clear() {
  try { localStorage.removeItem(TRIP); } catch { /* fine */ }
}

// ---------- Each planet's top level ----------

// Where a game had got to when you got in its spaceship. Only kept if it's
// at least as far as before (the planet is your top level in that game).
export function saveLevel(key, state) {
  const all = read(LEVELS) || {};
  const old = all[key];
  if (!old || PLANETS[key].level(state) >= PLANETS[key].level(old)) {
    all[key] = state;
    write(LEVELS, all);
  }
}

export function level(key) {
  return (read(LEVELS) || {})[key] || null;
}

// "Wave 9", "Peak 2"... (or '' if you haven't been there yet).
export function levelName(key) {
  const s = level(key);
  return s ? PLANETS[key].levelName(s) : '';
}

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* no storage: not remembered */ }
}
