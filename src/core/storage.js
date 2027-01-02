// Wood and storages on a place (S222, S230, S234): what is chopped and built there is the place's own (a station, or a planet's dock,
// kept in the save like it, S217), and never travels: buildings stay on their planet. A chopped tree's logs lie on the ground as loose
// pieces (home.js's loose list, single), carried one at a time. A storage is a building that works like a crate, holding up to
// RULES.storageSlots things of one kind, which come back out; the logs in a place's storages are what its buildings are paid in
// (its first storage is free), and so are an empty crate set down on the ground and a fence section (S231, S229). Building is the big
// ship's board's job (S617), which will ask these; nothing on a place does now.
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

// What a building costs here: what it is paid in, and how many. A metal fence is rock.
const COSTS = {
  storage: ['log', 'storageLogs'], crate: ['log', 'crateLogs'], fence: ['log', 'fenceLogs'], 'metal-fence': ['rock', 'metalFenceRocks'],
  gate: ['log', 'gateLogs'], 'double-gate': ['log', 'doubleGateLogs'],
  barn: ['log', 'barnLogs'], pen: ['log', 'penLogs'], school: ['log', 'schoolLogs'], military: ['log', 'militaryLogs'],
};
// Buildings placed on a place's land from a list (the barn and what it builds, S309-S325): { kind, x, z, turn, life, ... } each.
export const placedOf = station => (station.buildings ??= []);
export const GATES = ['gate', 'double-gate'];
export const paidIn = kind => COSTS[kind]?.[0] ?? 'log';
export function buildCost(station, kind) {
  if (!COSTS[kind]) return Infinity;
  if (kind === 'storage' && !station.freeStorageUsed) return 0; // (the first storage at each dock is free)
  return RULES[COSTS[kind][1]];
}
// On an open capsule's board the pieces and crates lying there pay too (S707): the big ship has no storages. So do those on a place with
// boards of its own (boards: true, the new station).
const lying = (station, item) => (station.pod || station.boards ? looseOf(station).filter(c => c.item === item && c.count > 0) : []);
const onBoard = (station, item) => lying(station, item).reduce((n, c) => n + c.count, 0);
export const canBuild = (station, kind) => itemsIn(station, paidIn(kind)) + onBoard(station, paidIn(kind)) >= buildCost(station, kind);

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
  if (!canAct(save, station) || !storagesOf(station)[i] || !held?.single || held.who || held.holds) return false; // (no capsules)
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
  for (const thing of lying(station, paidIn(kind))) {
    const paid = Math.min(owed, thing.count);
    owed -= paid;
    thing.count -= paid;
    if (!thing.count) looseOf(station).splice(looseOf(station).indexOf(thing), 1);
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

// Builds a placed building of this kind at { x, z, turn } (the barn, S325; the pen, school and military from
// the barn, S319, S320), paid in logs from the place's storages. Its own state (a pen's food and water) starts empty.
export function buildPlaced(save, station, kind, at) {
  if (!pay(save, station, kind)) return false;
  station.placedCount = (station.placedCount ?? 0) + 1; // (each gets its own name: a pen's chickens know their pen by it)
  placedOf(station).push({ id: `${kind}-${station.placedCount}`, kind, x: at.x, z: at.z, turn: at.turn ?? 0 });
  return true;
}

// Puts up a building nobody paid for, standing there from the start (S617).
export function standFirst(station, kind, at) {
  if (kind === 'storage') return storagesOf(station).push({ ...at, slots: [{ item: null, count: 0 }] }), (station.freeStorageUsed = true);
  station.placedCount = (station.placedCount ?? 0) + 1;
  return !!placedOf(station).push({ id: `${kind}-${station.placedCount}`, kind, ...at });
}

// A fence or gate nobody paid for, at { x, z, turn, kind, len } as buildFence has it; gives its record.
export function standFence(station, at) {
  const extra = GATES.includes(at.kind) ? { kind: at.kind, len: at.len } : at.kind === 'metal-fence' ? { metal: true } : {};
  fencesOf(station).push({ x: at.x, z: at.z, turn: at.turn ?? 0, ...(at.short ? { len: at.len } : {}), ...extra }); // (short: its own length)
  return fencesOf(station).at(-1);
}

// Moves placed building i to at { x, z, turn } (a building: the Force lifts and turns it, S265); what it holds stays with it.
export function movePlaced(save, station, i, at) {
  if (!canAct(save, station) || !placedOf(station)[i]) return false;
  Object.assign(placedOf(station)[i], { x: at.x, z: at.z, turn: at.turn });
  return true;
}

// Moves storage i to at { x, z, turn } (S265: a building, so the Force lifts and turns it); what it holds stays in it.
export function moveStorage(save, station, i, at) {
  if (!canAct(save, station) || !storagesOf(station)[i]) return false;
  Object.assign(storagesOf(station)[i], { x: at.x, z: at.z, turn: at.turn });
  return true;
}

// Sets an empty crate down at { x, z } as a loose crate; false when the ground has no room for another (RULES.looseAtFirst).
export function buildCrate(save, station, at) {
  if (looseCrates(station) >= RULES.looseAtFirst || !pay(save, station, 'crate')) return false;
  looseOf(station).push({ item: null, count: 0, made: true, x: at.x, z: at.z });
  return true;
}

// The two ends of a fence or gate { x, z, turn, len }: it runs along x turned by turn.
const ends = ({ x, z, turn = 0, len }) => [1, -1].map(k => ({ x: x + k * Math.cos(turn) * len / 2, z: z - k * Math.sin(turn) * len / 2 }));
// A gate at at would touch another gate, end to end or across a corner (S261): it may not stand there.
export const gateTouches = (station, at) => fencesOf(station).some(f => GATES.includes(f.kind)
  && ends(f).some(a => ends(at).some(b => Math.hypot(a.x - b.x, a.z - b.z) < 1)));

// Takes fence or gate i down: what it cost comes back, into a storage here that has room for it, a crate of it lying here, or else
// loose on the ground where it stood.
export function takeFence(save, station, i) {
  const fence = fencesOf(station)[i];
  if (!canAct(save, station) || !fence) return false;
  const kind = fence.metal ? 'metal-fence' : fence.kind ?? 'fence', item = paidIn(kind);
  let owed = buildCost(station, kind);
  fencesOf(station).splice(i, 1);
  for (const box of (station.storages ?? []).map(s => s.slots[0]).filter(b => b?.item === item)) {
    const back = Math.max(0, Math.min(owed, RULES.storageSlots - box.count));
    [owed, box.count] = [owed - back, box.count + back];
  }
  const crate = lying(station, item).find(c => !c.single);
  if (crate) crate.count += owed;
  else for (let k = 0; k < owed; k++) looseOf(station).push({ item, count: 1, x: fence.x + k * 12, z: fence.z, single: true });
  return true;
}

// Builds a fence section at { x, z, turn, kind, len } (where it may stand is the place's rule: on an edge between two colours of
// ground, S244), paid in logs; a metal one (at.kind 'metal-fence', S407) is paid in rock. A gate or double
// gate (at.kind, S260) never touches another gate (S261); len is how long it is, for that.
export function buildFence(save, station, at) {
  const gate = GATES.includes(at.kind), metal = at.kind === 'metal-fence';
  if (gate && gateTouches(station, at)) return false;
  if (!pay(save, station, gate || metal ? at.kind : 'fence')) return false;
  return !!standFence(station, at);
}
