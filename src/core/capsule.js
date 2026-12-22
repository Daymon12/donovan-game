// Capsules (S441, S445, S447): a scanned thing can be capsulized, an inventory item that holds what it was. A capsule is a single
// piece, { item: 'capsule', count: 1, single: true, holds }, where holds is { kind: 'chicken', who } or { kind: 'item', ...the
// piece or crate it was }. It lies on the ground like any loose thing (with x, z), rides in a ship slot, and is moved only with the
// Force, or goes into a person slot of his when he runs over it (core/backpack.js). Broken (an enemy touched it), it becomes what it
// was, where it lies. A chicken in a capsule is someone still (G9): its record says at 'capsule', and when the ship it rides in
// is lost the chicken is lost by name (inventory.js counts it aboard).
import { mayAct } from './members.js';
import { looseOf } from './home.js';
import { isBoard } from './board.js';
import { can, groupOf, parentsOf } from './groups.js';

export const CAPSULE = 'capsule';
export const isCapsule = thing => thing?.item === CAPSULE;
// Which bucket inside a board capsule each capsulizable group packs into (child groups inherit their parent's bucket).
export const CAPSULE_BUCKETS = Object.freeze({
  vehicle: 'vehicles',
  building: 'buildings',
  item: 'loose',
  capsule: 'loose',
  chicken: 'hens',
});
export function capsuleBucketOf(kind, members, groups) {
  if (!can(kind, 'capsulize', members, groups)) return null;
  const g = groupOf(kind, members);
  return CAPSULE_BUCKETS[g] ?? parentsOf(g, groups).map(p => CAPSULE_BUCKETS[p]).find(Boolean) ?? null;
}
const canAct = (save, station) => mayAct(station, save.player) && !save.trip;
const hen = (save, who) => save.chickens.find(c => c.id === who);
const capsule = (holds, at = {}) => ({ item: CAPSULE, count: 1, single: true, holds, ...at });

// A chicken of his, in station's pen or walking about it, into a capsule lying where it stood (at: { x, z }). True when done.
export function capsulizeChicken(save, station, who, at) {
  const c = hen(save, who);
  if (!canAct(save, station) || !c || c.roam?.station !== station.id) return false;
  c.at = CAPSULE;
  delete c.roam;
  looseOf(station).push(capsule({ kind: 'chicken', who }, { x: at.x, z: at.z }));
  return true;
}

// Loose thing i on the ground becomes a capsule lying in its place (a capsule can hold another capsule).
export function capsulizeLoose(save, station, i) {
  const loose = looseOf(station), thing = loose[i];
  if (!canAct(save, station) || !thing?.item) return false;
  const { x, z, ...was } = thing;
  loose[i] = capsule({ kind: 'item', ...was }, { x, z });
  return true;
}

// The crate or capsule in the ship's slot i becomes a capsule in that slot (a box of chickens stays a box).
export function capsulizeSlot(save, station, i) {
  const slot = save.ship.slots[i];
  if (!canAct(save, station) || !slot?.item || slot.who) return false;
  save.ship.slots[i] = capsule({ kind: 'item', ...slot });
  return true;
}

// Loose capsule i breaks (S445, S447; one holding a whole board, core/board.js, never does: it opens only on the pod).
// It becomes what it was, where it lay. Gives { kind, who } for a chicken (it walks about the
// station from there), { kind: 'item' } for a thing, or null when there is no capsule there.
export function breakCapsule(save, station, i) {
  const loose = looseOf(station), cap = loose[i];
  if (!isCapsule(cap) || isBoard(cap)) return null;
  const { kind, ...was } = cap.holds ?? {};
  if (kind === 'chicken') {
    loose.splice(i, 1);
    const c = hen(save, was.who);
    if (c) Object.assign(c, { at: 'station', roam: { station: station.id, x: cap.x, z: cap.z } });
    return { kind, who: was.who };
  }
  loose[i] = { ...was, x: cap.x, z: cap.z };
  return { kind: 'item' };
}

