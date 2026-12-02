// The old game's saves, read once into a new save (guardrail G2: nothing Donovan earned is lost, pillar P2). Every old
// key is kept word for word in save.legacy.keys, so a later step can read anything not lifted yet (the farm layout,
// mountain peaks, co-op players' saves); what the station needs now is lifted into the new shape: stars, the ship,
// owned parts, the jeep, the chickens, settings and each planet's progress. Pure: no storage here (core/save.js owns it).
import { RULES } from './rules.js';
import { makeContainer, put } from './inventory.js';
import { makeStation } from './members.js';

// Every key the old game writes (a test scans the old src/ so a new one cannot slip by unnoticed).
export const LEGACY_KEYS = ['donovan-stars', 'donovan-owned', 'donovan-jeep', 'donovan-chicken-farm', 'donovan-chicken-passengers',
  'donovan-chicken-planet', 'donovan-planets', 'donovan-trip', 'donovan-space-spot', 'donovan-space-damage', 'donovan-settings',
  'donovan-players', 'donovan-mountain-zombies', 'donovan-lobby-name', 'donovan-profile', 'birdWon', 'birdPick', 'birdSentence'];
export const LEGACY_PREFIXES = ['donovan-ship2-', 'donovan-ship-', 'donovan-planet-', 'player:'];
// Strings in the old code that look like keys but are not (setting names stored inside donovan-settings).
export const NOT_KEYS = ['birdControls', 'birdFlying'];

const json = text => {
  try {
    return JSON.parse(text);
  } catch {
    return null; // an unreadable old value is still kept word for word in legacy.keys
  }
};
const num = (text, fallback) => (text == null || text === '' || Number.isNaN(Number(text)) ? fallback : Number(text));

function chickensFrom(keys) {
  const farm = json(keys['donovan-chicken-farm']) || {}, away = json(keys['donovan-chicken-passengers']) || [];
  const hen = (h, at) => ({ color: h.color ?? 0, xp: h.xp ?? 0, age: h.age ?? 1, soldier: !!h.soldier, farmer: !!h.farmer, at });
  const list = [...(farm.hens || []).map(h => hen(h, 'farm')), ...away.map(h => hen(h, 'ship'))];
  return list.map((h, i) => ({ id: `c${i + 1}`, ...h }));
}

function planetsFrom(keys) {
  return {
    levels: json(keys['donovan-planets']) || {},
    chickenPlanet: json(keys['donovan-chicken-planet']),
    bird: { won: num(keys.birdWon, 1), pick: num(keys.birdPick, 0), sentence: num(keys.birdSentence, 0) },
    mountainZombies: keys['donovan-mountain-zombies'] !== 'off',
  };
}

// keys: every old key and its raw text. lists: the stock lists. Returns a version 1 save.
export function fromLegacy(keys, lists, { player = 'me', now = new Date().toISOString() } = {}) {
  const chickens = chickensFrom(keys);
  const ship = makeContainer(RULES.shipSlotsDefault);
  for (const c of chickens.filter(c => c.at === 'ship')) if (put(ship, lists, 'chicken', 1, { who: c.id })) c.at = 'farm';
  const home = { ...makeStation('home', player), floor: makeContainer(RULES.stationSpotsAtFirst), pen: [] };
  return {
    version: 1,
    player,
    wallet: { stars: Math.max(0, Math.floor(num(keys['donovan-stars'], RULES.startingStars))) },
    ship,
    // Player one is "blue" in the old game (orange is player two's ship, kept in legacy.keys for co-op).
    shipParts: json(keys['donovan-ship2-blue']) || json(keys['donovan-ship-blue']),
    ownedParts: json(keys['donovan-owned']) || [],
    garage: { jeep: json(keys['donovan-jeep']) || { owned: [], on: [] } },
    chickens,
    stations: [home],
    skin: 'classic',
    settings: json(keys['donovan-settings']) || {},
    planets: planetsFrom(keys),
    trip: null,
    legacy: { importedAt: now, keys: { ...keys } },
  };
}

// True for any key the old game could have written.
export const isLegacyKey = key => LEGACY_KEYS.includes(key) || LEGACY_PREFIXES.some(p => key.startsWith(p));
