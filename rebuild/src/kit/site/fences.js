// Fence sections on a landing site (S229, S244, S245, S248): the fence tool lifted with the Force lays one on every edge between two
// colours of painted ground it passes over (ground.js says where), a log each, or 5 rocks for a metal one, where the edge touches grey.
// They stand there and he walks round them; where they stand is the place's own (core/storage.js) and they never travel.
// makeFence(scene, { metal }) is the model, createFences(scene, s, game) draws the place's fences from the save and lays new ones.
import { modelRoot, place } from '../paint.js';
import { buildFence, fencesOf } from '../../core/storage.js';
import { TUNING } from './tuning.js';

const T = TUNING.fence;

// Two posts and two rails, wooden or metal.
export function makeFence(scene, { metal = false } = {}) {
  const node = modelRoot('fence', scene), M = BABYLON.MeshBuilder;
  const look = metal ? node.material('#aab1bb', { shine: 0.6 }) : node.material('#a8743a');
  const box = (name, w, h, d, x, y) => place(M.CreateBox(name, { width: w, height: h, depth: d }, scene), look, node, x, y, 0);
  for (const x of [-T.w / 2 + 2, T.w / 2 - 2]) box('fence-post', metal ? 3 : 5, T.h, metal ? 3 : 5, x, T.h / 2);
  for (const y of [T.h * 0.4, T.h * 0.8]) box('fence-rail', T.w, metal ? 2 : 4, metal ? 2 : 3, 0, y);
  node.kind = 'fence';
  return node;
}

export function createFences(scene, s, game) {
  const { station } = s, list = () => fencesOf(station);
  let shown = [], solids = 0, refused = null;
  const refresh = () => {
    shown.forEach(n => n.dispose());
    shown = list().map(fence => {
      const node = makeFence(scene, { metal: !!fence.metal });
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
  return {
    refresh,
    nodes: () => shown,
    // The fence tool floats over point: a section goes on the colour edge there, if none stands on it. One it cannot pay for shakes
    // the tool (held), once for each edge.
    lay(point, held) {
      const edge = s.ground?.edgeNear(point);
      if (!edge || list().some(f => Math.hypot(f.x - edge.x, f.z - edge.z) < 1)) return false;
      if (!buildFence(game.save, station, edge)) {
        const key = `${edge.x},${edge.z}`;
        if (refused !== key) s.feel.shake(held);
        refused = key;
        return false;
      }
      refresh();
      game.keep();
      return true;
    },
  };
}
