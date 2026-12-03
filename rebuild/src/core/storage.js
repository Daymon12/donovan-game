// Wood and storages on a place (S222, S230, S234): what is chopped and built there is the place's own (a station, or a planet's dock,
// kept in the save like it, S217), and never travels: buildings stay on their planet. A chopped tree's logs lie on the ground as loose
// pieces (home.js's loose list, single), carried one at a time. A storage is a building that works like a crate, holding up to
// RULES.storageSlots things of one kind, which come back out; the logs in a place's storages are what it builds with at the dock's
// workbench (the first storage at each dock is free).
import { RULES } from './rules.js';
import { mayAct } from './members.js';
import { looseOf } from './home.js';

const canAct = (save, station) => mayAct(station, save.player) && !save.trip;
export const storagesOf = station => (station.storages ??= []);
export const choppedOf = station => (station.chopped ??= []);
export const logsIn = station => (station.storages ?? []).reduce((n, s) => n + (s.slots[0]?.item === 'log' ? s.slots[0].count : 0), 0);

// What a building costs at the workbench here, in logs.
export function buildCost(station, kind) {
  if (kind !== 'storage') return Infinity;
  if (!station.freeStorageUsed) return 0; // (the first storage at each dock is free)
  return RULES.storageLogs;
}
export const canBuild = (station, kind) => logsIn(station) >= buildCost(station, kind);

// Tree key is chopped down: its logs drop at the given spots ({ x, z } each). False when it was down already.
export function chopTree(save, station, key, spots) {
  if (!canAct(save, station) || choppedOf(station).includes(key)) return false;
  choppedOf(station).push(key);
  for (const { x, z } of spots.slice(0, RULES.logsPerTree)) looseOf(station).push({ item: 'log', count: 1, x, z, single: true });
  return true;
}

// What he carries goes into storage i: an empty one takes any one thing, a filled one more of the same kind up to its room.
export function intoStorage(save, station, i) {
  const held = save.hands, storage = storagesOf(station)[i];
  if (!canAct(save, station) || !storage || !held?.single || held.who) return false;
  const box = storage.slots[0];
  if (box && (box.item !== held.item || box.count >= RULES.storageSlots)) return false;
  storage.slots[0] = box ? { ...box, count: box.count + 1 } : { item: held.item, count: 1 };
  save.hands = null;
  return true;
}

// Builds a storage at { x, z, turn }, paying its logs out of the place's storages.
export function buildStorage(save, station, at) {
  if (!canAct(save, station) || !canBuild(station, 'storage')) return false;
  let owed = buildCost(station, 'storage');
  for (const storage of storagesOf(station)) {
    const box = storage.slots[0];
    if (!owed || box?.item !== 'log') continue;
    const paid = Math.min(owed, box.count);
    owed -= paid;
    storage.slots[0] = box.count > paid ? { ...box, count: box.count - paid } : null;
  }
  storagesOf(station).push({ x: at.x, z: at.z, turn: at.turn ?? 0, slots: [null] });
  station.freeStorageUsed = true;
  return true;
}
