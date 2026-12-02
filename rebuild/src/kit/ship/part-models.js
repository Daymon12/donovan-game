// The 3D shape of each ship part that is not body: wings, boosters (with a flame), the hook, gas tanks, the repair
// bot and guns. Each is centred with its front toward +z; side says which way a wing points. One small function per
// kind, picked from a table, so a new kind of part is a new entry. Ported from the old src/shipparts.js makePart.
import { glow } from '../paint.js';
import { PARTS } from './parts.js';

// Helpers bound to one part's node: box, tube (lying flat, pointing +z) and any mesh.
function kit(scene, node) {
  const add = (mesh, mat, x = 0, y = 0, z = 0) => { Object.assign(mesh, { material: mat, parent: node }); mesh.position.set(x, y, z); return mesh; };
  const M = BABYLON.MeshBuilder;
  return {
    add,
    box: (w, h, d, mat, x, y, z) => add(M.CreateBox('b', { width: w, height: h, depth: d }, scene), mat, x, y, z),
    tube: (dia, len, mat, x, y, z, top) => {
      const t = add(M.CreateCylinder('t', { diameterBottom: dia, diameterTop: top ?? dia, height: len, tessellation: 16 }, scene), mat, x, y, z);
      t.rotation.x = Math.PI / 2;
      return t;
    },
  };
}

function wing({ scene, p, P, s, m, side, k }) {
  const own = p.color ? m.painted(p.color, p.finish) : m.paint;
  if (P.look === 'swept' || P.look === 'delta') {
    const delta = P.look === 'delta';
    const shape = { diameter: s * (delta ? 1.55 : 1.3), height: s * (delta ? 0.16 : 0.12), tessellation: 3 };
    const tri = k.add(BABYLON.MeshBuilder.CreateCylinder('wing', shape, scene), own, side * s * 0.02, 0, delta ? 0 : -s * 0.12);
    tri.rotation.y = side > 0 ? 0 : Math.PI;
    tri.scaling.set(delta ? 0.75 : 0.85, 1, delta ? 1.05 : 0.8);
  } else if (P.look === 'stubby') {
    k.box(s * 0.9, s * 0.2, s * 0.75, own, side * s * 0.02, 0, 0);
    k.box(s * 0.12, s * 0.24, s * 0.75, m.dark, side * s * 0.42, 0, 0);
  } else {
    k.box(s * 0.95, s * 0.06, s * 0.85, m.solar, side * s * 0.02, 0, 0);
    for (const g of [-0.2, 0.2]) k.box(s * 0.95, s * 0.08, s * 0.03, m.metal, side * s * 0.02, 0, g * s);
  }
  k.box(s * 0.3, s * 0.18, s * 0.6, m.body, -side * s * 0.5 + side * s * 0.12, 0.01 * s, 0);
}

function booster({ scene, p, P, s, m, k, node }) {
  const W = P.w * s, L = P.h * s;
  const flameMat = p.color ? glow(scene, p.color) : p.id === 'ion' ? m.flameBlue : P.h > 1 ? m.flameRed : m.flameOrange;
  k.tube(W * 0.62, L * 0.8, m.dark, 0, 0, s * 0.12);
  k.tube(W * 0.74, s * 0.22, m.paint, 0, 0, L * 0.38);
  const flame = k.tube(W * 0.5, L * 0.55, flameMat, 0, 0, -L * 0.46, 0);
  flame.rotation.x = -Math.PI / 2;
  node.flame = flame;
}

function hook({ s, m, k }) {
  k.tube(s * 0.4, s * 0.7, m.dark, 0, 0, s * 0.1);
  for (const a of [-0.6, 0, 0.6]) k.box(s * 0.08, s * 0.08, s * 0.32, m.metal, Math.sin(a) * s * 0.14, 0, -s * 0.32).rotation.y = a;
}

function tank({ scene, s, m, k }) {
  const t = k.add(BABYLON.MeshBuilder.CreateCapsule('gas', { radius: s * 0.28, height: s * 0.8, tessellation: 12 }, scene), m.flameRed, 0, s * 0.12, 0);
  t.rotation.x = Math.PI / 2;
}

function repair({ scene, s, m, k }) {
  k.add(BABYLON.MeshBuilder.CreateCylinder('base', { diameter: s * 0.8, height: s * 0.18, tessellation: 16 }, scene), m.dark);
  k.add(BABYLON.MeshBuilder.CreateSphere('dome', { diameter: s * 0.56, segments: 10, slice: 0.5 }, scene), m.metal, 0, s * 0.08, 0);
  const plus = glow(scene, '#2ecc71');
  k.box(s * 0.5, s * 0.08, s * 0.14, plus, 0, s * 0.36, 0);
  k.box(s * 0.14, s * 0.08, s * 0.5, plus, 0, s * 0.36, 0);
}

function gun({ p, P, s, m, k }) {
  const W = P.w * s, L = P.h * s;
  if (p.id === 'cannon') {
    k.box(W * 0.8, s * 0.36, W * 0.8, m.dark, 0, 0, 0);
    k.tube(s * 0.5, L * 0.6, m.metal, 0, s * 0.3, L * 0.22);
    return;
  }
  if (p.id === 'laser') {
    k.box(s * 0.7, s * 0.3, L * 0.5, m.dark, 0, 0, -L * 0.2);
    k.tube(s * 0.2, L * 0.9, m.metal, 0, s * 0.12, s * 0.05);
    return;
  }
  k.box(s * 0.62, s * 0.3, s * 0.62, m.dark, 0, 0, -s * 0.12);
  const xs = p.id === 'twin' ? [-0.2, 0.2] : [0], fan = p.id === 'spread' ? [-0.4, 0, 0.4] : [0];
  for (const x of xs) for (const a of fan) k.tube(s * 0.16, s * 0.62, m.metal, x * s + Math.sin(a) * s * 0.18, s * 0.14, s * 0.2).rotation.y = a;
  k.box(s * 0.62, s * 0.06, s * 0.14, m.paint, 0, s * 0.17, -s * 0.3);
}

const BY_KIND = { wing, booster, hook, tank, repair, gun };

export function makePart(scene, p, s, m, side) {
  const P = PARTS[p.id], node = new BABYLON.TransformNode(p.id, scene);
  const build = BY_KIND[P.kind];
  if (!build) throw Error(`No model for ship part kind "${P.kind}"`);
  build({ scene, p, P, s, m, side, node, k: kit(scene, node) });
  return node;
}
