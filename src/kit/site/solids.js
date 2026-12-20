// What is solid on a landing site (S104), using the kit's collision (kit/collide.js): the floor's edge, the ship, what else the place
// says stands there, and a crate lying loose on the floor (S110). Everything follows where the ship stands and how it is turned
// (layout.js, S122): a solid reads the layout each time it is asked. Numbers are in tuning.js.
import { createBlockers } from '../collide.js';
import { RULES } from '../../core/rules.js';
import { createLayout } from './layout.js';
import { TUNING } from './tuning.js';

const T = TUNING.solid;

// Each loose crate on the open floor is solid: he cannot walk into one, only round it (or jet over).
function crateSolids(add, getLoose) {
  const crateR = TUNING.crate.r;
  const crates = () => getLoose().filter(c => !c.single); // (a log or a loose piece lies flat: he steps over it)
  for (let i = 0; i < RULES.looseAtFirst; i++) {
    add({ get x() { return crates()[i]?.x ?? 0; }, get z() { return crates()[i]?.z ?? 0; }, r: crateR, h: T.crateH, open: () => !crates()[i] });
  }
}

// getLoose(): what is on the open floor, asked each step. L: where each building stands.
// solids: what else stands on this site's floor (a planet's trees, rocks and water, S213), each as kit/collide.js takes it.
export function stationBlockers(getLoose = () => [], L = createLayout(), small = false, solids = []) {
  const { minX, maxX, minZ, maxZ } = L.bounds, m = T.margin;
  const blockers = createBlockers({ minX: minX + m, maxX: maxX - m, minZ: minZ + m, maxZ: maxZ - m });
  const add = solid => blockers.add(solid);
  if (!small) add({ get x() { return L.get('ship').x; }, get z() { return L.get('ship').z; }, r: T.ship.r, h: T.ship.h });
  solids.forEach(add);
  crateSolids(add, getLoose);
  return blockers;
}

// Look for a clear retreat, starting directly away from the source of the scare.
export function escapePoint(at, from, reach, clear) {
  const away = Math.atan2(at.x - from.x, at.z - from.z);
  return [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2, Math.PI].map(turn => ({
    x: at.x + Math.sin(away + turn) * reach,
    z: at.z + Math.cos(away + turn) * reach,
  })).find(clear);
}

// Where to stand to use a pad (put a crate on a spot, take one off): in front of it, not on it.
export const standBy = (point, stand) => ({ x: point.x, z: point.z - stand });
