// A bundle the Force carries (S262): a log or rock held up with the Force gathers the loose pieces of the same kind it is dragged over,
// up to RULES.bundleMax, never two kinds at once; save.hands is then { item, count, single: true }. Each piece costs the Force its own
// weight (bundleWeight). Let go on a storage, what fits goes in and the rest stays held; on the ground, or when the Force runs out,
// the pieces lie scattered where it was.
import { RULES } from './rules.js';
import { mayAct } from './members.js';
import { looseOf } from './home.js';
import { storageBox, storagesOf } from './storage.js';

export const BUNDLES = ['log', 'rock']; // (what a bundle can be made of)
const canAct = (save, station) => mayAct(station, save.player) && !save.trip;
const bundling = save => !!save.hands?.single && BUNDLES.includes(save.hands.item);

// What the bundle in his hands weighs for the Force, in buildings: each piece its own small weight.
export const bundleWeight = save => (bundling(save) ? (save.hands.count ?? 1) * RULES.forceWeights.small : null);

// The loose pieces of the bundle's kind within r of at join it, up to RULES.bundleMax. Gives how many joined.
export function gather(save, station, at, r) {
  if (!canAct(save, station) || !bundling(save)) return 0;
  const held = save.hands, pieces = looseOf(station);
  let joined = 0;
  for (let i = pieces.length - 1; i >= 0 && held.count < RULES.bundleMax; i--) {
    const c = pieces[i];
    if (!c.single || c.item !== held.item || Math.hypot(c.x - at.x, c.z - at.z) > r) continue;
    pieces.splice(i, 1);
    held.count += c.count ?? 1;
    joined++;
  }
  return joined;
}

// The bundle goes into storage i, as much of it as fits; the rest stays in his hands. Gives how many went in.
export function bundleIntoStorage(save, station, i) {
  const held = save.hands, storage = storagesOf(station)[i];
  if (!canAct(save, station) || !bundling(save) || !storage) return 0;
  const box = storageBox(station, i);
  if (box.item && box.item !== held.item) return 0;
  const n = Math.min(held.count, RULES.storageSlots - box.count);
  if (n <= 0) return 0;
  Object.assign(box, { item: held.item, count: box.count + n });
  held.count -= n;
  if (!held.count) save.hands = null;
  return n;
}

// The bundle is set down at at: its pieces lie side by side round it, gap apart. False when he holds no bundle.
export function scatter(save, station, at, gap) {
  if (!canAct(save, station) || !bundling(save)) return false;
  const { count, ...piece } = save.hands;
  for (let k = 0; k < count; k++) {
    const turn = k * 2.4, d = k ? gap * Math.sqrt(k) : 0; // (a sunflower's spiral: close together, never on top of each other)
    looseOf(station).push({ ...piece, count: 1, x: at.x + Math.sin(turn) * d, z: at.z + Math.cos(turn) * d });
  }
  save.hands = null;
  return true;
}
