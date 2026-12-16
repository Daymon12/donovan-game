// Storages on a landing site (S230): a wooden building that works like a crate. Tap it with something in his hands and he walks
// over and puts it in; tap it with empty hands and it opens onto its white circles (inspection.js), double a crate's spots, where
// a double tap takes a thing back out. A log let go on it with the Force goes in too (lift.js). Built at the dock's workbench
// (workbench.js); where they stand is the place's own (core/storage.js) and they never travel. A storage is in the buildings group
// (core/groups.js, S265): the Force lifts it, turns it and sets it down on clear ground, only on dirt (S298) (lift(), place(), settle(), asked by lift.js).
// makeStorage(scene) is the model, createStorages(scene, s, game) draws the place's storages from the save.
import { modelRoot, place } from '../paint.js';
import { intoStorage, moveStorage } from '../../core/storage.js';
import { dirtUnder } from './ground.js';
import { TUNING } from './tuning.js';

const T = TUNING.storage;
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// A low wooden shed with a lid; open, the lid stands up at its back. grey: the workbench's model before it can be afforded.
export function makeStorage(scene, { grey = false } = {}) {
  const node = modelRoot('storage', scene), M = BABYLON.MeshBuilder;
  const wood = node.material(grey ? '#8a8a8a' : '#a8743a'), band = node.material(grey ? '#5e5e5e' : '#6b4520');
  const box = (name, w, h, d, mat, x, y, z) => place(M.CreateBox(name, { width: w, height: h, depth: d }, scene), mat, node, x, y, z);
  box('storage-body', T.w, T.h, T.d, wood, 0, T.h / 2, 0);
  for (const y of [6, T.h - 6]) box('storage-band', T.w + 1, 3, T.d + 1, band, 0, y, 0);
  for (const x of [-T.w / 2 + 3, T.w / 2 - 3]) box('storage-post', 5, T.h + 2, T.d + 2, band, x, T.h / 2, 0);
  const lid = box('storage-lid', T.w + 2, 4, T.d + 2, band, 0, T.h + 2, 0);
  node.setOpen = open => {
    lid.position.set(0, open ? T.h + T.d / 2 : T.h + 2, open ? -T.d / 2 - 2 : 0);
    lid.rotation.x = open ? Math.PI / 2 : 0;
  };
  node.kind = 'storage';
  return node;
}

export function createStorages(scene, s, game) {
  const { save, station } = s, list = () => station.storages ?? [];
  let shown = [], solids = 0, lifted = null; // (lifted: the storage up in the Force, which is then not in its own way)
  // Each storage is solid: he walks round it (added as they are built; a solid stays for its place in the list).
  const addSolids = () => {
    for (; solids < list().length; solids++) {
      const i = solids;
      s.blockers.add({ get x() { return list()[i]?.x ?? 0; }, get z() { return list()[i]?.z ?? 0; }, r: T.solid, h: T.h,
        open: () => !list()[i] || lifted === i });
    }
  };
  const refresh = () => {
    shown.forEach(n => n.dispose());
    shown = list().map((storage, i) => {
      const node = makeStorage(scene);
      node.position.set(storage.x, 0, storage.z);
      node.rotation.y = storage.turn ?? 0;
      node.storage = i;
      return node;
    });
    addSolids();
  };
  const api = {
    refresh,
    nodes: () => shown,
    // The storage whose middle is within reach of pt, or null.
    near: (pt, reach = T.stand) => shown.filter(n => far(n.position, pt) <= reach)
      .sort((a, b) => far(a.position, pt) - far(b.position, pt))[0] ?? null,
    // The Force takes storage node up (S265): what the force needs, its weight a storage's.
    lift(node) {
      lifted = node.storage;
      return { node, from: { x: node.position.x, z: node.position.z }, scale: node.scaling.x, reach: T.d / 2 };
    },
    // Sets the lifted storage down with its middle at pt, turned as it is, on clear ground inside the floor: true when it did.
    place(node, pt, turn) {
      const at = { x: Math.round(pt.x), z: Math.round(pt.z), turn }, r = T.solid, b = s.layout.bounds;
      const inside = at.x - r >= b.minX && at.x + r <= b.maxX && at.z - r >= b.minZ && at.z + r <= b.maxZ;
      const clear = [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([dx, dz]) => !s.blockers.blocked(at.x + dx, at.z + dz));
      if (!inside || !clear || !dirtUnder(s, { x: at.x, z: at.z, w: 2 * r, d: 2 * r }) || !moveStorage(save, station, node.storage, at)) return false;
      lifted = null;
      node.position.set(at.x, 0, at.z);
      node.rotation.y = at.turn;
      game.keep();
      return true;
    },
    // Back where it stood, turned as it was.
    settle(node) {
      const at = list()[node.storage];
      lifted = null;
      node.position.set(at.x, 0, at.z);
      node.rotation.y = at.turn ?? 0;
      return true;
    },
    // What he carries goes into storage node: true when it did.
    put(node) {
      if (!intoStorage(save, station, node.storage)) return s.feel.shake(node), false;
      s.cargo.refresh();
      game.sound?.drum?.(true, 0.2);
      game.keep();
      return true;
    },
  };
  refresh();
  return api;
}
