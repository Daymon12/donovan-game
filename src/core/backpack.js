// His backpack (S236, S479): RULES.backpackRings rings, his person slots, each holding one capsule or nothing. It is the save's, not a
// place's, so it goes everywhere with him. A capsule goes in when he runs over it lying on the ground, and the Force takes it out
// again. What he does with his hands (chopping, breaking rock, digging, laying fences) needs nothing in it: he can do it all from
// the start, with the device on his arm (S616).
import { RULES } from './rules.js';
import { letChickenRoam, ontoFloor, looseOf } from './home.js';
import { can } from './groups.js';

const packs = thing => can(thing?.item, 'pack'); // (its group's say: a capsule, S705)

export const backpackOf = save => (save.backpack ??= Array(RULES.backpackRings).fill(null));

// The capsule in his hands goes into ring i (the first free one when i is not given), whole.
export function intoBackpack(save, i = backpackOf(save).indexOf(null)) {
  const held = save.hands, pack = backpackOf(save);
  if (!packs(held) || !(i >= 0 && i < pack.length) || pack[i]) return false;
  pack[i] = held;
  save.hands = null;
  return true;
}

// The capsule in ring i comes into his empty hands.
export function outOfBackpack(save, i) {
  const pack = backpackOf(save);
  if (save.hands || !pack[i]) return false;
  save.hands = pack[i];
  pack[i] = null;
  return true;
}

// Capsule i lying on station's ground goes into his first free person slot (S479). False when it is no capsule or no slot is free.
export function pickUpCapsule(save, station, i) {
  const loose = looseOf(station), pack = backpackOf(save), ring = pack.indexOf(null);
  if (!packs(loose[i]) || ring < 0) return false;
  const { x, z, ...cap } = loose.splice(i, 1)[0];
  pack[ring] = cap;
  return true;
}

// A tap on him (S235): what he holds is set down at his feet (at); a capsule goes into his backpack while it has room. Gives where it
// went ('backpack' or 'ground'), or false.
export function dropHeld(save, at, station) {
  const held = save.hands;
  if (!held) return false;
  if (packs(held) && intoBackpack(save)) return 'backpack';
  if (held.who) return letChickenRoam(save, at, { station }) && 'ground';
  return ontoFloor(save, at, station) && 'ground';
}
