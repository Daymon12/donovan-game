// Fence sections on a landing site (S229): built at the dock's workbench (workbench.js) for a log each, they stand where they were set
// down and he walks round them; where they stand is the place's own (core/storage.js) and they never travel. makeFence(scene) is the
// model, createFences(scene, s) draws the place's fences from the save.
import { modelRoot, place } from '../paint.js';
import { fencesOf } from '../../core/storage.js';
import { TUNING } from './tuning.js';

const T = TUNING.fence;

// Two posts and two rails. grey: the workbench's model before it can be afforded.
export function makeFence(scene, { grey = false } = {}) {
  const node = modelRoot('fence', scene), M = BABYLON.MeshBuilder, wood = node.material(grey ? '#8a8a8a' : '#a8743a');
  const box = (name, w, h, d, x, y) => place(M.CreateBox(name, { width: w, height: h, depth: d }, scene), wood, node, x, y, 0);
  for (const x of [-T.w / 2 + 2, T.w / 2 - 2]) box('fence-post', 5, T.h, 5, x, T.h / 2);
  for (const y of [T.h * 0.4, T.h * 0.8]) box('fence-rail', T.w, 4, 3, 0, y);
  node.kind = 'fence';
  return node;
}

export function createFences(scene, s) {
  const { station } = s, list = () => fencesOf(station);
  let shown = [], solids = 0;
  const refresh = () => {
    shown.forEach(n => n.dispose());
    shown = list().map(fence => {
      const node = makeFence(scene);
      node.position.set(fence.x, 0, fence.z);
      node.rotation.y = fence.turn ?? 0;
      return node;
    });
    for (; solids < list().length; solids++) { // (each is solid; he walks round it)
      const i = solids;
      s.blockers.add({ get x() { return list()[i]?.x ?? 0; }, get z() { return list()[i]?.z ?? 0; }, r: T.solid, h: T.h });
    }
  };
  refresh();
  return { refresh, nodes: () => shown };
}
