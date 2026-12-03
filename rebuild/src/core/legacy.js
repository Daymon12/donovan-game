// The old game's saves, read once into a new save (guardrail G2: nothing the player earned is lost, pillar P2). Every
// old key is kept word for word in save.legacy.keys, so a later step can read anything not lifted yet (the farm layout,
// mountain peaks, co-op players' saves); what the station needs now is lifted into the new shape: stars, the ship,
// owned parts, the jeep, the chickens, settings and each planet's progress. Pure: no storage here (core/save.js owns it).
// The old game names its saves "<one word>-<name>"; they are found by the name after the dash, whatever the word.
import { RULES } from './rules.js';
import { makeContainer, putChicken } from './inventory.js';
import { makeStation } from './members.js';

// Every save name the old game writes, after its prefix word (a test scans the old src/ so a new one cannot slip by).
export const LEGACY_NAMES = ['stars', 'owned', 'jeep', 'chicken-farm', 'chicken-passengers', 'chicken-planet', 'planets', 'trip',
  'space-spot', 'space-damage', 'settings', 'players', 'mountain-zombies', 'lobby-name', 'profile'];
export const LEGACY_FAMILIES = ['ship2-', 'ship-', 'planet-'];   // names that go on (ship2-blue, planet-lava)
export const LEGACY_PLAIN = ['birdWon', 'birdPick', 'birdSentence'];   // keys with no prefix word
// Strings in the old code that look like keys but are not (setting names stored inside the settings save).
export const NOT_KEYS = ['birdControls', 'birdFlying'];

// The save name an old key holds ("stars", "ship2-blue", "birdWon"), the whole key for a co-op player's save, or null.
export function legacyName(key) {
  if (LEGACY_PLAIN.includes(key) || key.startsWith('player:')) return key;
  const m = key.match(/^[a-z]+-(.+)$/);
  return m && (LEGACY_NAMES.includes(m[1]) || LEGACY_FAMILIES.some(f => m[1].startsWith(f))) ? m[1] : null;
}
export const isLegacyKey = key => legacyName(key) !== null;

const json = text => {
  try {
    return JSON.parse(text);
  } catch {
    return null; // an unreadable old value is still kept word for word in legacy.keys
  }
};
const num = (text, fallback) => (text == null || text === '' || Number.isNaN(Number(text)) ? fallback : Number(text));

function chickensFrom(k) {
  const farm = json(k['chicken-farm']) || {}, away = json(k['chicken-passengers']) || [];
  const hen = (h, at) => ({ color: h.color ?? 0, xp: h.xp ?? 0, age: h.age ?? 1, soldier: !!h.soldier, farmer: !!h.farmer, at });
  const list = [...(farm.hens || []).map(h => hen(h, 'farm')), ...away.map(h => hen(h, 'ship'))];
  return list.map((h, i) => ({ id: `c${i + 1}`, ...h }));
}

function planetsFrom(k) {
  return {
    levels: json(k.planets) || {},
    chickenPlanet: json(k['chicken-planet']),
    bird: { won: num(k.birdWon, 1), pick: num(k.birdPick, 0), sentence: num(k.birdSentence, 0) },
    mountainZombies: k['mountain-zombies'] !== 'off',
  };
}

// keys: every old key and its raw text. lists: the stock lists. Returns a version 1 save.
export function fromLegacy(keys, lists, { player = 'me', now = new Date().toISOString() } = {}) {
  const k = {};
  for (const [key, value] of Object.entries(keys)) if (!key.startsWith('player:') && legacyName(key)) k[legacyName(key)] = value;
  const chickens = chickensFrom(k);
  const ship = makeContainer(RULES.shipSlotsDefault);
  for (const c of chickens.filter(c => c.at === 'ship')) {
    if (!putChicken(ship, lists, chickens, c.id, { emptySlot: ship.slots.indexOf(null) })) c.at = 'farm';
  }
  const home = { ...makeStation('home', player), floor: makeContainer(RULES.stationSpotsAtFirst), pen: [] };
  return {
    version: 1,
    player,
    wallet: { stars: Math.max(0, Math.floor(num(k.stars, RULES.startingStars))) },
    ship,
    // Player one is "blue" in the old game (orange is player two's ship, kept in legacy.keys for co-op).
    shipParts: json(k['ship2-blue']) || json(k['ship-blue']),
    ownedParts: json(k.owned) || [],
    garage: { jeep: json(k.jeep) || { owned: [], on: [] } },
    chickens,
    stations: [home],
    skin: 'classic',
    settings: json(k.settings) || {},
    planets: planetsFrom(k),
    trip: null,
    legacy: { importedAt: now, keys: { ...keys } },
  };
}
