// Wood and storages on a place (S222, S230, S234): what is chopped and built there is the place's own (a station, or a planet's dock,
// kept in the save like it, S217), and never travels: buildings stay on their planet. A chopped tree's logs lie on the ground as loose
// pieces (home.js's loose list, single), carried one at a time. A storage is a building that works like a crate, holding up to
// RULES.storageSlots things of one kind, which come back out; the logs in a place's storages are what it builds with at the dock's
// workbench (the first storage at each dock is free), and so are an empty crate set down on the ground and a fence section (S231, S229).
// An empty box, a storage's or a crate built here, is { item: null, count: 0 }: it takes any one kind and stays when emptied.
import { RULES } from './rules.js';
import { mayAct } from './members.js';
import { looseCrates, looseOf } from './home.js';

const canAct = (save, station) => mayAct(station, save.player) && !save.trip;
export const storagesOf = station => (station.storages ??= []);
export const choppedOf = station => (station.chopped ??= []);
export const fencesOf = station => (station.fences ??= []);
// Storage i's box, made an empty one when it holds nothing (older saves kept null there).
export const storageBox = (station, i) => (storagesOf(station)[i].slots[0] ??= { item: null, count: 0 });
export const itemsIn = (station, item) => (station.storages ?? []).reduce((n, s) => n + (s.slots[0]?.item === item ? s.slots[0].count : 0), 0);
export const logsIn = station => itemsIn(station, 'log');

// What a building costs at the workbench here: what it is paid in, and how many. A metal fence (one touching grey ground) is rock.
const COSTS = { storage: ['log', 'storageLogs'], crate: ['log', 'crateLogs'], fence: ['log', 'fenceLogs'], 'metal-fence': ['rock', 'metalFenceRocks'] };
export const paidIn = kind => COSTS[kind]?.[0] ?? 'log';
export function buildCost(station, kind) {
  if (!COSTS[kind]) return Infinity;
  if (kind === 'storage' && !station.freeStorageUsed) return 0; // (the first storage at each dock is free)
  return RULES[COSTS[kind][1]];
}
export const canBuild = (station, kind) => itemsIn(station, paidIn(kind)) >= buildCost(station, kind);

// Tree key is chopped down: its logs drop at the given spots ({ x, z } each). False when it was down already.
export function chopTree(save, station, key, spots) {
  if (!canAct(save, station) || choppedOf(station).includes(key)) return false;
  choppedOf(station).push(key);
  for (const { x, z } of spots.slice(0, RULES.logsPerTree)) looseOf(station).push({ item: 'log', count: 1, x, z, single: true });
  return true;
}

// What he carries goes into storage i: an empty one takes any one thing, a filled one more of the same kind up to its room.
export function intoStorage(save, station, i) {
  const held = save.hands;
  if (!canAct(save, station) || !storagesOf(station)[i] || !held?.single || held.who || held.tool) return false;
  const box = storageBox(station, i);
  if ((box.item && box.item !== held.item) || box.count >= RULES.storageSlots) return false;
  Object.assign(box, { item: held.item, count: box.count + 1 }); // (in place: an open storage keeps showing it)
  save.hands = null;
  return true;
}

// Pays for a building of this kind out of the place's storages; false (nothing paid) when it cannot be afforded.
function pay(save, station, kind) {
  if (!canAct(save, station) || !canBuild(station, kind)) return false;
  let owed = buildCost(station, kind);
  for (const storage of storagesOf(station)) {
    const box = storage.slots[0];
    if (!owed || box?.item !== paidIn(kind)) continue;
    const paid = Math.min(owed, box.count);
    owed -= paid;
    Object.assign(box, box.count > paid ? { count: box.count - paid } : { item: null, count: 0 });
  }
  return true;
}

// Builds a storage at { x, z, turn }.
export function buildStorage(save, station, at) {
  if (!pay(save, station, 'storage')) return false;
  storagesOf(station).push({ x: at.x, z: at.z, turn: at.turn ?? 0, slots: [{ item: null, count: 0 }] });
  station.freeStorageUsed = true;
  return true;
}

// Sets an empty crate down at { x, z } as a loose crate; false when the ground has no room for another (RULES.looseAtFirst).
export function buildCrate(save, station, at) {
  if (looseCrates(station) >= RULES.looseAtFirst || !pay(save, station, 'crate')) return false;
  looseOf(station).push({ item: null, count: 0, made: true, x: at.x, z: at.z });
  return true;
}

// Builds a fence section at { x, z, turn } (where it may stand is the place's rule: on an edge of painted ground, S244); a metal one
// (at.metal: it touches grey ground, S245) is paid in rock.
export function buildFence(save, station, at) {
  if (!pay(save, station, at.metal ? 'metal-fence' : 'fence')) return false;
  fencesOf(station).push({ x: at.x, z: at.z, turn: at.turn ?? 0, ...(at.metal ? { metal: true } : {}) });
  return true;
}
