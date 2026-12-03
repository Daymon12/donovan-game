// A built ship as one 3D model, centred on its middle, nose toward +z: the body squares join into one smooth shape
// (rounded corners, a pointed nose at the front of the cockpit's column), then every other part is placed on top, at
// the back or on the sides (kit/ship/part-models.js). cell: how many pixels one grid square is. model.parts lists each
// part's node and offset. Ported from the old src/shipparts.js buildModel, makeBody and materials.
import { hex, glow, darker } from '../paint.js';
import { PARTS, CORE_AT, cellsOf, layers, bounds, wingSide, key } from './parts.js';
import { makePart } from './part-models.js';
import { addBay } from './bay.js';

function materials(scene, color) {
  const own = [];
  const std = (name, diffuse, emissive) => {
    const m = new BABYLON.StandardMaterial(name, scene);
    m.diffuseColor = hex(diffuse);
    if (emissive) m.emissiveColor = hex(emissive);
    m.specularColor = new BABYLON.Color3(0.15, 0.15, 0.15);
    own.push(m);
    return m;
  };
  const custom = new Map();
  const mats = {
    own, body: std('ship-body', '#9aa0b0'), dark: std('ship-dark', '#1c1f2c'), paint: std('ship-paint', darker(color, 0.6)),
    glass: std('ship-glass', '#0c1c38', '#1a4a90'), metal: std('ship-metal', '#3c4254'), solar: std('ship-solar', '#1b3f9e', '#0a1f55'),
    glowPaint: glow(scene, color), flameOrange: glow(scene, '#ff9a2e'), flameBlue: glow(scene, '#4fc8ff'), flameRed: glow(scene, '#ff6a1a'),
    tip: glow(scene, '#fff3a0'),
  };
  // A part's own paint: colour + finish (plain, shiny, glow).
  mats.painted = (c, finish = 'matte') => {
    const k = `${c}|${finish}`;
    if (!custom.has(k)) {
      const m = std('ship-painted', darker(c, finish === 'glow' ? 0.7 : 0.62));
      if (finish === 'shiny') { m.specularColor = new BABYLON.Color3(0.9, 0.9, 0.9); m.specularPower = 24; }
      if (finish === 'glow') m.emissiveColor = hex(c).scale(0.55);
      custom.set(k, m);
    }
    return custom.get(k);
  };
  return mats;
}

// One body square: a cross of two blocks plus four corners, round where both neighbours are open.
function bodySquare(scene, node, s, tall, mat, x, z, n) {
  const box = (w, d, cx, cz) => {
    const b = BABYLON.MeshBuilder.CreateBox('b', { width: w, height: tall, depth: d }, scene);
    Object.assign(b, { material: mat, parent: node });
    b.position.set(cx, 0, cz);
  };
  const R = s * 0.22;
  box(s - 2 * R, s, x, z);
  box(s, s - 2 * R, x, z);
  for (const [dx, dz, a, b] of [[-1, 1, 'left', 'up'], [1, 1, 'right', 'up'], [-1, -1, 'left', 'down'], [1, -1, 'right', 'down']]) {
    if (n[a] || n[b]) { box(R, R, x + dx * (s / 2 - R / 2), z + dz * (s / 2 - R / 2)); continue; }
    const c = BABYLON.MeshBuilder.CreateCylinder('c', { diameter: 2 * R, height: tall, tessellation: 12 }, scene);
    Object.assign(c, { material: mat, parent: node });
    c.position.set(x + dx * (s / 2 - R), 0, z + dz * (s / 2 - R));
  }
}

function nose(scene, node, s, tall, mat, x, z) {
  const d = s * 1.15, n = BABYLON.MeshBuilder.CreateCylinder('nose', { diameter: d, height: tall * 0.9, tessellation: 3 }, scene);
  Object.assign(n, { material: mat, parent: node });
  n.rotation.y = -Math.PI / 2;
  n.scaling.set(1, 1, 0.5);
  n.position.set(x, -tall * 0.02, z + s / 2 + (d / 4) * 0.5);
}

// The cockpit's glowing stripe and glass dome, and a tank hull's capsule.
function bodyExtras(scene, node, P, p, s, tall, m) {
  const add = (mesh, mat, x, y, z) => { Object.assign(mesh, { material: mat, parent: node }); mesh.position.set(x, y, z); return mesh; };
  if (P.look === 'tank') {
    const t = BABYLON.MeshBuilder.CreateCapsule('tank', { radius: s * 0.34, height: P.h * s * 0.92, tessellation: 12 }, scene);
    t.rotation.x = Math.PI / 2;
    add(t, p.color ? m.painted(p.color, p.finish) : m.paint, 0, tall * 0.45, 0);
  }
  if (P.kind === 'core') {
    add(BABYLON.MeshBuilder.CreateBox('stripe', { width: s * 0.92, height: s * 0.06, depth: s * 0.2 }, scene), m.glowPaint, 0, tall / 2, -s * 0.3);
    // (the glass over the seat is the hinged canopy: kit/ship/bay.js)
  }
}

function makeBody(scene, p, s, m, bodySet) {
  const P = PARTS[p.id], node = new BABYLON.TransformNode(p.id, scene);
  const look = P.kind === 'core' ? 'hull' : P.look;
  const tall = look === 'frame' ? s * 0.22 : look === 'armor' ? s * 0.5 : s * 0.4;
  const mat = p.color ? m.painted(p.color, p.finish) : look === 'frame' || look === 'armor' ? m.metal : m.body;
  const has = (c, r) => bodySet.has(key(c, r));
  for (const [c, r] of cellsOf(p)) {
    const x = (c - p.col + 0.5 - P.w / 2) * s, z = -(r - p.row + 0.5 - P.h / 2) * s;
    const n = { up: has(c, r - 1), down: has(c, r + 1), left: has(c - 1, r), right: has(c + 1, r) };
    bodySquare(scene, node, s, tall, mat, x, z, n);
    if (!n.up && r > 0 && c === bodySet.noseCol && look !== 'tank') nose(scene, node, s, tall, mat, x, z);
  }
  bodyExtras(scene, node, P, p, s, tall, m);
  return node;
}

export function buildShip(scene, parts, { color = '#2ec4ff', cell = 30 } = {}) {
  const root = new BABYLON.TransformNode('ship', scene), m = materials(scene, color);
  const b = bounds(parts), L = layers(parts), bodySet = new Set();
  parts.forEach(p => { if (PARTS[p.id].place === 'body') for (const [c, r] of cellsOf(p)) bodySet.add(key(c, r)); });
  bodySet.noseCol = (parts.find(p => p.id === 'core') || CORE_AT).col;
  root.parts = parts.map((p, i) => {
    const P = PARTS[p.id], ox = (p.col + P.w / 2 - b.cx) * cell, oy = (p.row + P.h / 2 - b.cy) * cell;
    const onWing = P.place === 'top' && PARTS[parts[L.base.get(key(p.col, p.row))]?.id]?.kind === 'wing';
    const node = P.place === 'body' ? makeBody(scene, p, cell, m, bodySet) : makePart(scene, p, cell, m, P.place === 'side' ? wingSide(parts, p) : 1);
    node.parent = root;
    node.position.set(ox, P.place === 'top' ? cell * (onWing ? 0.12 : 0.22) : 0, -oy);
    return { ...p, index: i, node, ox, oy };
  });
  root.onDisposeObservable.add(() => m.own.forEach(mat => mat.dispose()));
  const at = root.parts.find(p => p.id === 'core') || root.parts[0];
  addBay(scene, root, { cell, m, tail: -(b.h * cell) / 2, core: [at.ox, -at.oy] });
  root.kind = 'ship';
  root.size = { w: b.w * cell, h: b.h * cell };
  return root;
}
