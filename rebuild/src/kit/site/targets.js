// The station's practice targets (S189): three striped barrels on the floor for trying out the jeep's chicken gunner (S185). Each
// one is solid (he and the jeep go round it), a round from the jeep's gun hits it (it jumps), and after a few hits it breaks and is
// gone; a while later it comes back, so testing can go on. Where they stand, how many hits they take and how long they stay
// broken are in tuning.js. createTargets(scene, blockers) gives { list, nodes, update }: list() is what the gun may shoot at
// ({ x, z, r, hit(), node }, the same object each time), nodes() is what a tap may land on. addTargetTaps says what a tap on one does.
import { modelRoot, place } from '../paint.js';
import { TUNING } from './tuning.js';
import { standBy } from './solids.js';

const STRIPES = ['#d8322a', '#f4f1ea', '#d8322a', '#f4f1ea'];

function makeTarget(scene) {
  const node = modelRoot('target', scene), M = BABYLON.MeshBuilder, { r, tall } = TUNING.targets, band = tall / STRIPES.length;
  STRIPES.forEach((color, i) => {
    const ring = M.CreateCylinder('targetBand', { diameter: r * 2, height: band, tessellation: 18 }, scene);
    place(ring, node.material(color), node, 0, band * (i + 0.5), 0);
  });
  const eye = M.CreateCylinder('targetEye', { diameter: r * 0.8, height: 2, tessellation: 14 }, scene);
  place(eye, node.material('#d8322a'), node, 0, tall + 1, 0);
  node.kind = 'target';
  return node;
}

export function createTargets(scene, blockers = null, spots = TUNING.targets.at) {
  const T = TUNING.targets;
  const all = spots.map(([x, z]) => {
    const node = makeTarget(scene);
    node.position.set(x, 0, z);
    const target = { x, z, r: T.r, node, hits: 0, gone: 0, pop: 0 };
    target.hit = () => {
      if (target.gone) return;
      target.pop = T.popMs;
      if (++target.hits < T.hits) return;
      target.gone = T.backMs;
      node.setEnabled(false);
    };
    node.target = target;
    blockers?.add({ x, z, r: T.r, h: T.tall, open: () => target.gone > 0 });
    return target;
  });
  return {
    list: () => all.filter(t => !t.gone),
    nodes: () => all.filter(t => !t.gone).map(t => t.node),
    update(dtMs) {
      for (const t of all) {
        if (t.gone && (t.gone -= dtMs) <= 0) { // (back again, whole)
          Object.assign(t, { gone: 0, hits: 0 });
          t.node.setEnabled(true);
        }
        t.pop = Math.max(0, t.pop - dtMs);
        t.node.scaling.setAll(1 + 0.18 * (t.pop / T.popMs));
      }
    },
  };
}

// A tap on a target: the jeep's chicken shoots that one until it breaks (S185); in the jeep it never steers there. On foot he walks
// up to it too. on: the station's action map (taps.js), walk(point): walk there.
export function addTargetTaps({ s, on, walk }) {
  on('target', { tap: ({ node }) => {
    s.jeepKit.gun.focus(node.target);
    if (!s.jeepKit.driving) walk(standBy(node.position, TUNING.targets.r + TUNING.spots.stand));
  } });
}
