// The asset shelf (for the Blender export, S375): one of every asset the farm can show, built fresh and stood in rows beside the
// map, each named after its kind, so the exported file carries the chicken buildings, vehicles, every hen look and rank, every
// zombie kind, every tool and cargo item, even when the save has none of them out. Built only for the export, then taken away.
import { makeFarmBuilding, FARM_KINDS, makePail } from './farm-buildings.js';
import { makeHen, HEN_COLORS } from './hen.js';
import { makeZombie, LOOKS } from './zombie.js';
import { makeTool, TOOL_IDS } from './tools.js';
import { makeCargoItem, makeCrate } from './crate.js';
import { makeJeep } from './jeep.js';
import { makePerson } from './person.js';
import { makeTurret } from './ship-turret.js';
import { makeTractor } from './site/tractor.js';
import { makeTrailer } from './site/trailer.js';
import { makeFence } from './site/fences.js';
import { makeStorage } from './site/storage.js';
import { makeDockFrame } from './site/built-docks.js';
import { RANK_XP } from '../core/chickens.js';

const thing = (name, make) => ({ name, make });

// The rows, front to back; each thing is { name, make(scene) -> node }.
export const SHELF = Object.freeze([
  { row: 'buildings', things: [
    ...FARM_KINDS.map(kind => thing(kind, s => makeFarmBuilding(kind, s))),
    thing('storage', s => makeStorage(s)), thing('dock', s => makeDockFrame(s)),
    thing('fence', s => makeFence(s)), thing('metal-fence', s => makeFence(s, { metal: true })), thing('pail', s => makePail(s)),
  ] },
  { row: 'vehicles', things: [
    thing('jeep', s => makeJeep(s, { gunner: false })), thing('tractor', s => makeTractor(s)),
    thing('trailer', s => makeTrailer(s).node), thing('turret', s => makeTurret(s)), thing('person', s => makePerson(s)),
  ] },
  { row: 'chickens', things: [
    ...HEN_COLORS.map((_, color) => thing(`hen-${color}`, s => makeHen(s, { color }))),
    thing('chick', s => makeHen(s, { age: 0 })),
    ...RANK_XP.slice(1).map((xp, i) => thing(`hen-rank-${i + 2}`, s => makeHen(s, { xp }))),
  ] },
  { row: 'zombies', things: Object.keys(LOOKS).map(kind => thing(kind, s => makeZombie(s, kind))) },
  { row: 'items', things: [
    ...TOOL_IDS.map(id => thing(`tool-${id}`, s => makeTool(s, id))),
    ...['log', 'rock', 'hay', 'seed-bag', 'egg'].map(item => thing(item, s => makeCargoItem(s, item))),
    thing('crate', s => makeCrate(s, { item: 'log', count: 1 })),
  ] },
]);

// Where each thing's centre goes along a row: side by side from 0, a gap between.
export function layRow(widths, gap) {
  let x = 0;
  return widths.map(w => {
    const centre = x + w / 2;
    x += w + gap;
    return centre;
  });
}

// Where the shelf stands: on the farm, out on the open meadow (the farm marks its edge with a 'meadow' node), level with the yard's
// left side and running away from the forest (-z); elsewhere at the middle of the place.
export function shelfSpot(scene) {
  const yard = scene.getMeshByName?.('yard'), meadow = scene.getTransformNodeByName?.('meadow');
  if (!yard || !meadow) return { x: 0, z: 0, dir: 1 };
  const { min } = yard.getHierarchyBoundingVectors(true);
  return { x: min.x, z: meadow.position.z - 200, dir: -1 };
}

// The top of the ground at (x, z), so each thing stands on the grass, not under it; 0 where there is no ground. The ground's
// raised squares are thin instances, so their picking is switched on for the look and back off after.
function groundAt(scene, x, z, shelf) {
  const ray = new BABYLON.Ray(new BABYLON.Vector3(x, 5000, z), new BABYLON.Vector3(0, -1, 0), 10000);
  const ground = m => m.isEnabled() && m.isVisible && !m.isDescendantOf(shelf) && !/pine|trunk|rock|clump/.test(m.name);
  const flipped = scene.meshes.filter(m => m.thinInstanceCount > 0 && !m.thinInstanceEnablePicking && ground(m));
  flipped.forEach(m => { m.thinInstanceEnablePicking = true; });
  const hit = scene.pickWithRay(ray, ground);
  flipped.forEach(m => { m.thinInstanceEnablePicking = false; });
  return hit?.hit ? hit.pickedPoint.y : 0;
}

// Builds the shelf at (x, z): rows run along x, one behind the other along z (dir: +1 or -1). Returns its root (dispose() takes it all away).
export function buildShelf(scene, { x = 0, z = 0, dir = 1, gap = 20 } = {}) {
  const root = new BABYLON.TransformNode('asset-shelf', scene);
  let back = z;
  for (const { row, things } of SHELF) {
    const holder = new BABYLON.TransformNode(`shelf-${row}`, scene);
    holder.parent = root;
    const built = things.map(({ name, make }) => {
      const node = make(scene);
      node.name = name;
      node.parent = holder;
      node.setEnabled?.(true);
      const { min, max } = node.getHierarchyBoundingVectors(true);
      return { node, min, max };
    });
    const at = layRow(built.map(b => b.max.x - b.min.x), gap);
    const depth = Math.max(...built.map(b => b.max.z - b.min.z));
    built.forEach(({ node, min, max }, i) => {
      node.position.x += x + at[i] - (min.x + max.x) / 2;
      const mid = back + dir * depth / 2;
      node.position.z += mid - (min.z + max.z) / 2;
      node.position.y += groundAt(scene, x + at[i], mid, root) - min.y;
    });
    back += dir * (depth + gap * 2);
  }
  return root;
}
