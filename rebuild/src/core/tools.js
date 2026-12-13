// His tools and backpack (S235-S239): the axe, shovel and pickaxe are items marked tool in the lists, one of each. A tool he does not
// have (in his hands or backpack) is on the bench: every dock's workbench is a spawn point, and taking one there takes it from
// wherever it was left (the ground or a trailer, on any planet), so there is still only one. His backpack is the save's, not a
// place's, so it goes everywhere with him: RULES.backpackRings rings, one tool in each. A tool is never cargo (home.js and storage.js
// refuse it); set down, it lies where it was left like a loose piece. He never holds one: from the bench or the ground it goes straight
// into his backpack, and only with a free ring (S252). The rings are his person slots (S479): one may hold a capsule instead of a tool,
// picked up when he runs over it lying on the ground, and the Force takes it out again.
import { RULES } from './rules.js';
import { letChickenRoam, ontoFloor, looseOf } from './home.js';
import { isCapsule } from './capsule.js';

export const backpackOf = save => (save.backpack ??= Array(RULES.backpackRings).fill(null));
export const toolIds = lists => lists.all('items').filter(i => i.tool).map(i => i.id);
export const hasTool = (save, id) => save.hands?.item === id || backpackOf(save).includes(id);
// The tools the bench shows: every one he does not have, wherever it lies.
export const onBench = (save, lists) => toolIds(lists).filter(id => !hasTool(save, id));

// Every place a set-down tool may lie: the ground and the trailer of each station and planet dock (and the one on his ship).
function forget(save, station, id) {
  const places = new Set([station, ...(save.stations ?? []), ...Object.values(save.sites ?? {})]);
  for (const place of places) {
    if (place.floor?.loose) place.floor.loose = place.floor.loose.filter(c => c.item !== id);
    place.trailer?.slots?.forEach((box, i, slots) => { if (box?.item === id) slots[i] = null; });
  }
  save.ship.trailer?.slots?.forEach((box, i, slots) => { if (box?.item === id) slots[i] = null; });
}

// Takes tool id from the bench into his empty hands. False when he has it already or his hands are full.
export function fromBench(save, lists, id, station) {
  if (save.hands || !toolIds(lists).includes(id) || hasTool(save, id)) return false;
  forget(save, station, id);
  save.hands = { item: id, count: 1, single: true, tool: true };
  return true;
}

// Takes tool id from the bench straight into the first free ring of his backpack (S252): he never holds a tool. False when he has it,
// or every ring is full (then he cannot have it: he chooses which tools to keep).
export function benchToBackpack(save, lists, id, station) {
  const i = backpackOf(save).indexOf(null);
  if (i < 0 || !toolIds(lists).includes(id) || hasTool(save, id)) return false;
  forget(save, station, id);
  backpackOf(save)[i] = id;
  return true;
}

// The tool lying on the ground as station's loose piece i goes straight into his backpack (S252). False when it is full.
export function groundToBackpack(save, station, i) {
  const pack = backpackOf(save), ring = pack.indexOf(null), loose = station.floor?.loose?.[i];
  if (ring < 0 || !loose?.tool) return false;
  station.floor.loose.splice(i, 1);
  pack[ring] = loose.item;
  return true;
}

// The tool in his hands goes into ring i (the first free one when i is not given).
export function intoBackpack(save, station, i = backpackOf(save).indexOf(null)) {
  const held = save.hands, pack = backpackOf(save);
  if (!(held?.tool || isCapsule(held)) || !(i >= 0 && i < pack.length) || pack[i]) return false;
  pack[i] = held.tool ? held.item : held; // (a capsule goes in whole)
  save.hands = null;
  return true;
}

// The tool in ring i comes into his empty hands.
export function outOfBackpack(save, i, station) {
  const pack = backpackOf(save);
  if (save.hands || !pack[i]) return false;
  save.hands = isCapsule(pack[i]) ? pack[i] : { item: pack[i], count: 1, single: true, tool: true };
  pack[i] = null;
  return true;
}

// Capsule i lying on station's ground goes into his first free person slot (S479). False when it is no capsule or no slot is free.
export function pickUpCapsule(save, station, i) {
  const loose = looseOf(station), pack = backpackOf(save), ring = pack.indexOf(null);
  if (!isCapsule(loose[i]) || ring < 0) return false;
  const { x, z, ...cap } = loose.splice(i, 1)[0];
  pack[ring] = cap;
  return true;
}

// A tap on him (S235): what he holds is set down at his feet (at); a tool goes into his backpack while it has room. Gives where it
// went ('backpack' or 'ground'), or false.
export function dropHeld(save, at, station) {
  const held = save.hands;
  if (!held) return false;
  if ((held.tool || isCapsule(held)) && intoBackpack(save, station)) return 'backpack';
  if (held.who) return letChickenRoam(save, at, { station }) && 'ground';
  return ontoFloor(save, at, station) && 'ground';
}
