// The save: the one owner of storage on the device. One versioned save under one key. The first time, it is a brand-new
// one (core/new-save.js). Every later version has an upgrade from the one before (guardrail G2: each has a test).
// Saving happens only at home (S21): while a trip is going, write() refuses, so quitting away can never keep what the rules say
// is lost.
import { RULES } from './rules.js';
import { brandNewSave } from './new-save.js';
import { chickenRank, RANK_XP, LEADER_RANK } from './chickens.js';
import { chickenIds } from './inventory.js';
import { withTractor } from './tractor.js';
import { withCruiser } from './cruiser.js';
import { withGarage, withGrass } from './board.js';
import { chickenOutOfHands } from './home.js';

export const SAVE_KEY = 'rebuild-save';
export const VERSION = 18;
// UPGRADES[n] turns a version n save into version n + 1. Add one (and its test) with every change to the save's shape.
export const UPGRADES = {
  // 2 (R6): what the player is carrying is kept in the save, so a crate or a chicken in their arms is never lost.
  1: s => ({ ...s, hands: null }),
  // 3 (R6, S94): a ship with nothing to carry anywhere gets the starting cargo, so the station has crates to move.
  2: s => withStartingCargo(s),
  // 4: carry the jeep's stowed direction with the ship. Earlier saves always stowed it nose-in.
  3: s => (s.ship && s.stations?.some(station => station.jeep?.at === 'ship') && !s.ship.jeep
    ? { ...s, ship: { ...s.ship, jeep: { facingOut: false } } }
    : s),
  // 5 (S186, S187): the jeep's own chicken is someone too (guardrail G9): it is saved like every chicken, at 'jeep' while it rides in
  // the jeep or follows him, so it can go into the pen or the ship and is never lost.
  4: s => (!s.chickens || s.chickens.some(c => c.id === JEEP_CHICKEN.id) ? s : { ...s, chickens: [...s.chickens, { ...JEEP_CHICKEN }] }),
  // 6: the station's veteran becomes a rank-five hen, even in an existing save.
  5: upgradeVeterans,
  // 7: ten shuttle slots and the packed rig's passenger limits. Excess hens wait in the station.
  6: upgradeStockRig,
  // 8 (S204): the ship holds six boxes: what was in a slot past that is set down in the station, never lost.
  7: upgradeSixSlots,
  // 9 (S217): planets keep what is left on their docks: each dock that has been landed on is kept here by its id, like a station.
  8: s => ({ ...s, sites: s.sites ?? {} }),
  // 10 (S218): the tractor, a riding mower, stands in his station (core/tractor.js).
  9: withTractor,
  // 11 (S250): no floor spots, on the station or a planet's dock: storages keep things now. What sat on them goes with them (the
  // owner's call, 2026-12-03); loose crates on the floor stay.
  10: withoutFloorSpots,
  // 12 (S446): the scanner's known kinds: the Force lifts only those. Every save starts from the kinds a new one knows.
  11: s => ({ ...s, known: s.known ?? [...RULES.knownAtFirst] }),
  // 13 (S494): the cruiser, his hover bike, stands in his station (core/cruiser.js).
  12: withCruiser,
  // 14 (S616): no tools to find or keep: he can do it all from the start. The four are gone from wherever they were left.
  13: withoutTools,
  // 15 (S617): no docks built from the ship: a place has the one dock, where the ship stood last.
  14: s => ({ ...s, stations: s.stations?.map(withoutDocks),
    ...(s.sites ? { sites: Object.fromEntries(Object.entries(s.sites).map(([id, site]) => [id, withoutDocks(site)])) } : {}) }),
  // 16 (S617): no pen in the station: the chickens in it live in chicken planet's pen now (modes/farm/arrival.js finds them by at: 'pen'
  // when he next lands there); no other building of the station's is kept either.
  15: withoutStationPen,
  // 17 (S697, S705): the vehicles at home are in the garage capsule, on the pod in the big ship's left room (core/board.js).
  16: withGarage,
  // 18 (S707): the grass capsule lies by the pod (core/board.js).
  17: withGrass,
};

function withoutStationPen(s) {
  const clear = ({ pen, ...kept }) => {
    if (!kept.layout) return kept;
    const { pen: at, 'changing-room': booth, dock, ...layout } = kept.layout; // (the ship's spot and the parking places stay)
    return { ...kept, layout };
  };
  return { ...s, stations: s.stations?.map(clear) };
}

const withoutDocks = place => {
  if (!place?.docks) return place;
  const { docks, ...kept } = place;
  return kept;
};

const TOOLS = ['axe', 'shovel', 'pickaxe', 'fence-tool'];
const isTool = thing => TOOLS.includes(thing?.item ?? thing);
const noTool = thing => (isTool(thing) ? null : thing);
const trailerClear = trailer => (trailer?.slots ? { trailer: { ...trailer, slots: trailer.slots.map(noTool) } } : {});
const placeClear = place => (place ? { ...place, ...trailerClear(place.trailer),
  ...(place.floor?.loose ? { floor: { ...place.floor, loose: place.floor.loose.filter(c => !isTool(c)) } } : {}) } : place);
const shipClear = ship => (ship ? { ...ship, ...trailerClear(ship.trailer) } : ship);
function withoutTools(s) {
  const kept = (key, f) => (s[key] ? { [key]: f(s[key]) } : {});
  return { ...s, hands: noTool(s.hands ?? null), ...kept('backpack', pack => pack.map(noTool)), ...kept('ship', shipClear),
    ...kept('stations', all => all.map(placeClear)),
    ...kept('sites', all => Object.fromEntries(Object.entries(all).map(([id, site]) => [id, placeClear(site)]))) };
}

const noSpots = place => (place?.floor ? { ...place, floor: { loose: place.floor.loose ?? [] } } : place);
function withoutFloorSpots(s) {
  const sites = s.sites && Object.fromEntries(Object.entries(s.sites).map(([id, site]) => [id, noSpots(site)]));
  const trip = s.trip?.site ? { trip: { ...s.trip, site: noSpots(s.trip.site) } } : {};
  return { ...s, stations: s.stations?.map(noSpots), ...(sites ? { sites } : {}), ...trip };
}

// The chicken that comes with the jeep (a veteran soldier: it rides the gun, and can drive, S183).
export const JEEP_CHICKEN = Object.freeze({ id: 'jeep', color: 0, xp: RANK_XP[LEADER_RANK - 1], age: 1, soldier: true, farmer: false, at: 'jeep' });

const promoteJeepChicken = hen => hen.id === JEEP_CHICKEN.id ? { ...hen, xp: Math.max(hen.xp ?? 0, JEEP_CHICKEN.xp) } : hen;

function upgradeVeterans(save) {
  return save.chickens ? { ...save, chickens: save.chickens.map(promoteJeepChicken) } : save;
}

function upgradeStockRig(save) {
  if (!save.ship?.slots) return save;
  const chickens = (save.chickens ?? []).map(c => ({ ...c }));
  const station = save.stations?.find(s => s.members?.includes(save.player));
  let leaders = 0, others = 0;
  const retain = who => {
    const hen = chickens.find(c => c.id === who);
    if (!hen) return true;
    const room = chickenRank(hen) === LEADER_RANK ? (++leaders <= RULES.shipLeaderLimit) : (++others <= RULES.shipOtherChickenLimit);
    if (room) return true;
    hen.at = station ? 'station' : 'farm';
    if (station) hen.roam = { station: station.id, x: 0, z: 0 };
    return false;
  };
  const slots = save.ship.slots.map(slot => {
    if (!slot?.who) return slot;
    const ids = chickenIds(slot).filter(retain);
    if (!ids.length) return null;
    const [who, ...companions] = ids;
    return { item: slot.item, count: ids.length, who, ...(companions.length ? { companions } : {}) };
  });
  if (!save.shipParts?.length) while (slots.length < RULES.shipSlotsDefault) slots.push(null);
  return { ...save, chickens, ship: { ...save.ship, slots } };
}

function upgradeSixSlots(save) {
  const station = save.stations?.find(s => s.members?.includes(save.player));
  if (!station || save.shipParts?.length || !(save.ship?.slots?.length > RULES.shipSlotsDefault)) return save;
  const slots = save.ship.slots.slice(0, RULES.shipSlotsDefault), over = save.ship.slots.slice(RULES.shipSlotsDefault).filter(Boolean);
  const floor = { ...station.floor, slots: [...(station.floor.slots ?? [])], loose: [...(station.floor.loose ?? [])] }; // (spots: S250)
  const ashore = new Set();
  for (const box of over) {
    const free = slots.indexOf(null), spot = floor.slots.indexOf(null);
    if (free >= 0) slots[free] = box;
    else if (box.who) chickenIds(box).forEach(who => ashore.add(who));
    else if (spot >= 0) floor.slots[spot] = box;
    else floor.loose.push({ ...box, x: floor.loose.length * 45 - 150, z: 40 });
  }
  const chickens = (save.chickens ?? []).map(c => (ashore.has(c.id) ? { ...c, at: 'station', roam: { station: station.id, x: 0, z: 0 } } : c));
  const stations = save.stations.map(s => (s === station ? { ...s, floor } : s));
  return { ...save, chickens, stations, ship: { ...save.ship, slots } };
}

function withStartingCargo(s) {
  if (!s.ship || !s.stations) return s; // (not a whole save: nothing to give it)
  const crates = [s.ship, ...s.stations.map(st => st.floor)].some(box => box.slots?.some(slot => slot && !slot.who));
  if (crates || s.hands || s.trip) return s;
  const slots = [...s.ship.slots];
  for (const cargo of RULES.startingCargo) {
    const free = slots.indexOf(null);
    if (free >= 0) slots[free] = { ...cargo };
  }
  return { ...s, ship: { ...s.ship, slots } };
}

export function upgrade(save) {
  let s = save;
  while (s.version < VERSION) {
    const step = UPGRADES[s.version];
    if (!step) throw Error(`No upgrade from save version ${s.version}`);
    s = { ...step(s), version: s.version + 1 };
  }
  if (s.version > VERSION) throw Error(`This save is from a newer game (version ${s.version})`);
  return s;
}

// The save on this device: the rebuild's own, upgraded; or a brand-new one.
export function load(lists, storage = globalThis.localStorage) {
  const raw = storage.getItem(SAVE_KEY);
  if (raw) return chickenOutOfHands(upgrade(JSON.parse(raw))); // (chickens move only with the Force, S418)
  const save = upgrade(brandNewSave());
  write(save, storage);
  return save;
}

// Forgets the save on this device (a reset while building: the next load starts a brand-new one, S168).
export function forget(storage = globalThis.localStorage) {
  storage.removeItem(SAVE_KEY);
}

// Writes the save. Refused while away from home (returns false): the trip is kept in memory only.
export function write(save, storage = globalThis.localStorage) {
  if (RULES.saveOnlyAtHome && save.trip) return false;
  storage.setItem(SAVE_KEY, JSON.stringify(save));
  return true;
}
