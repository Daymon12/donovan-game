// Chicken planet's farm buildings (S309-S325), ported from the old src/chickenfarm.js (makeBarn, make_school, make_army, the hen
// house, the trough and the water bowl): the big red barn (170 by 90, triangular roof, white door and loft), the small blue school
// and the small green military with its round bow-and-arrow targets beside it (each 90 by 60), and the pen: a fenced square with a
// gate at its front, its own little coop built on at the back, a water pail and a food trough (S316, S317). Each faces -z (its door
// towards you). SHAPES is each one's footprint (w across, d deep, h tall) and, for the pen, where its parts stand in its own frame.
// make(kind, scene, { grey }) draws one; grey: the white spot's model before it can be afforded. A pen's model has setFood(0-1),
// setWater(0-1), setEggs(n) and setGate(open).
import { modelRoot, place } from './paint.js';

export const SHAPES = Object.freeze({
  barn: { w: 170, d: 90, h: 140 },
  school: { w: 90, d: 60, h: 118 },
  military: { w: 90, d: 60, h: 70, targets: [{ x: 75, z: -10 }, { x: 75, z: 30 }] },
  pen: { w: 240, d: 180, h: 30, gate: 60, coop: { x: -60, z: 50, w: 80, d: 56 }, pail: { x: 85, z: -50 }, trough: { x: 70, z: 55 } },
});

const GREY = c => { // (the colour's brightness, in grey)
  const n = parseInt(c.slice(1), 16), v = Math.round(0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255));
  return `#${v.toString(16).padStart(2, '0').repeat(3)}`;
};

function kitOf(scene, name, grey) {
  const node = modelRoot(name, scene), M = BABYLON.MeshBuilder, mats = new Map();
  const mat = c => mats.get(c) ?? mats.set(c, node.material(grey ? GREY(c) : c)).get(c);
  const box = (part, w, h, d, c, x, y, z) => place(M.CreateBox(part, { width: w, height: h, depth: d }, scene), mat(c), node, x, y, z);
  const roof = (part, diameter, height, c, y) => { // (a triangular roof lying on its side, its ridge left to right)
    const r = place(M.CreateCylinder(part, { diameter, height, tessellation: 3 }, scene), mat(c), node, 0, y, 0);
    r.rotation.set(0, 0, Math.PI / 2);
    return r;
  };
  return { node, M, mat, box, roof };
}

function makeBarn(scene, grey) {
  const { node, M, mat, box, roof } = kitOf(scene, 'barn', grey);
  box('barn-body', 170, 90, 90, '#b8352b', 0, 45, 0);
  roof('barn-roof', 120, 182, '#5a3a2a', 104);
  box('barn-door', 56, 62, 2, '#f3ead7', 0, 31, -46);
  box('barn-door-in', 46, 54, 2, '#7b2a22', 0, 29, -47.5);
  box('barn-loft', 26, 22, 2, '#f3ead7', 0, 108, -40);
  const hay = place(M.CreateSphere('barn-hay', { diameter: 60, segments: 10 }, scene), mat('#e3c159'), node, 125, 18, 0);
  hay.scaling.y = 0.7;
  return node;
}

function makeSchool(scene, grey) {
  const { node, M, mat, box, roof } = kitOf(scene, 'school', grey);
  box('school-body', 90, 56, 60, '#6f9fe8', 0, 28, 0);
  roof('school-roof', 70, 102, '#3b6fd1', 68);
  box('school-door', 22, 30, 2, '#3b6fd1', 0, 15, -31);
  for (const x of [-30, 30]) box('school-window', 16, 14, 2, '#8be5ff', x, 34, -31);
  box('bell-post', 4, 24, 4, '#8a5a32', 0, 98, 0);
  place(M.CreateSphere('bell', { diameter: 12, segments: 8 }, scene), mat('#f0c64a'), node, 0, 112, 0);
  return node;
}

// A round bow-and-arrow target on its stand: white and red rings.
function target(scene, node, mat, at) {
  const M = BABYLON.MeshBuilder, stand = new BABYLON.TransformNode('military-target', scene);
  stand.parent = node;
  stand.position.set(at.x, 0, at.z);
  place(M.CreateBox('target-leg', { width: 3, height: 30, depth: 3 }, scene), mat('#8a5a32'), stand, 0, 15, 2);
  [[30, '#ffffff'], [22, '#e0322a'], [14, '#ffffff'], [6, '#e0322a']].forEach(([d, c], i) => {
    const ring = M.CreateCylinder('target-ring', { diameter: d, height: 1, tessellation: 20 }, scene);
    place(ring, mat(c), stand, 0, 36, -i * 0.6).rotation.x = Math.PI / 2;
  });
}

function makeMilitary(scene, grey) {
  const { node, M, mat, box, roof } = kitOf(scene, 'military', grey);
  box('military-body', 90, 46, 60, '#4b5d23', 0, 23, 0);
  roof('military-roof', 64, 100, '#2c3714', 54);
  box('military-door', 22, 28, 2, '#2c3714', 0, 14, -31);
  for (let i = 0; i < 5; i++) {
    const bag = place(M.CreateSphere('sandbag', { diameter: 14, segments: 6 }, scene), mat('#c8b07a'), node, -30 + i * 11, 5, -38);
    bag.scaling.set(1, 0.55, 0.7);
  }
  SHAPES.military.targets.forEach(at => target(scene, node, mat, at));
  return node;
}

// The pen's fence: posts and two rails round its square, a gap at the front middle with a gate that swings open.
function penFence({ node, box }, scene) {
  const { w, d, gate } = SHAPES.pen, rail = '#a77a45', side = (w - gate) / 2;
  for (const y of [10, 22]) {
    box('pen-rail', w, 3, 3, rail, 0, y, d / 2);
    for (const x of [-w / 2, w / 2]) box('pen-rail', 3, 3, d, rail, x, y, 0);
    for (const k of [-1, 1]) box('pen-rail', side, 3, 3, rail, k * (gate + side) / 2, y, -d / 2);
  }
  for (const [x, z] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2], [-gate / 2, -d / 2], [gate / 2, -d / 2]]) {
    box('pen-post', 5, 28, 5, '#7a5530', x, 14, z);
  }
  const hinge = new BABYLON.TransformNode('pen-gate', scene);
  hinge.parent = node;
  hinge.position.set(-gate / 2, 0, -d / 2);
  for (const y of [10, 22]) box('pen-gate-rail', gate, 3, 3, '#c9955a', gate / 2, y, 0).parent = hinge;
  node.setGate = open => { hinge.rotation.y = open ? Math.PI / 2 : 0; };
}

function makePen(scene, grey) {
  const kit = kitOf(scene, 'pen', grey), { node, M, mat, box } = kit, { coop, pail, trough } = SHAPES.pen;
  penFence(kit, scene);
  const house = new BABYLON.TransformNode('pen-coop', scene); // (the little coop, built on: S316)
  house.parent = node;
  house.position.set(coop.x, 0, coop.z);
  place(M.CreateBox('coop-body', { width: coop.w, height: 40, depth: coop.d }, scene), mat('#c0543f'), house, 0, 20, 0);
  const top = place(M.CreateCylinder('coop-roof', { diameter: 58, height: coop.w + 10, tessellation: 3 }, scene), mat('#5a3a2a'), house, 0, 52, 0);
  top.rotation.set(0, 0, Math.PI / 2);
  place(M.CreateBox('coop-door', { width: 20, height: 24, depth: 2 }, scene), mat('#4a2e1c'), house, 0, 12, -coop.d / 2 - 1);
  const eggs = [0, 1, 2].map(i => place(M.CreateSphere('coop-egg', { diameter: 7, segments: 6 }, scene), mat('#fff4dc'), house,
    -10 + i * 10, 3.5, -coop.d / 2 - 8));
  const bucket = makePail(scene, mat); // (its own thing in the pen: the Force lifts it to fetch water, S314)
  Object.assign(bucket, { parent: node, kind: 'pail' });
  bucket.position.set(pail.x, 0, pail.z);
  const wet = bucket.water;
  box('trough', 56, 12, 26, '#8a5a32', trough.x, 6, trough.z);
  const food = box('trough-hay', 50, 6, 20, '#f0c64a', trough.x, 9, trough.z);
  node.pail = bucket;
  node.trough = food;
  // (filled a little or a lot, the hay and water show just over the trough's and pail's rims)
  node.setFood = level => { food.setEnabled(level > 0.01); food.position.y = 9.5 + 3 * level; };
  node.setWater = level => { wet.setEnabled(level > 0.01); wet.position.y = 17.5 + 1.5 * level; };
  node.setEggs = n => eggs.forEach((egg, i) => egg.setEnabled(i < n));
  node.setFood(0);
  node.setWater(0);
  node.setEggs(0);
  return node;
}

// The pen's water pail (the old makePail): a grey bucket, its water inside (water.setEnabled: whether it holds any).
export function makePail(scene, mat = null) {
  const node = modelRoot('pen-pail', scene), M = BABYLON.MeshBuilder, own = mat ?? (c => node.material(c));
  place(M.CreateCylinder('pail', { diameterTop: 22, diameterBottom: 16, height: 18, tessellation: 14 }, scene), own('#9aa3b2'), node, 0, 9, 0);
  node.water = place(M.CreateCylinder('pail-water', { diameter: 19, height: 1, tessellation: 14 }, scene), own('#4fb3ff'), node, 0, 17, 0);
  const handle = place(M.CreateTorus('pail-handle', { diameter: 22, thickness: 1.2, tessellation: 16 }, scene), own('#5d6470'), node, 0, 19, 0);
  handle.rotation.x = Math.PI / 2;
  return node;
}

const MAKERS = { barn: makeBarn, school: makeSchool, military: makeMilitary, pen: makePen };
export const FARM_KINDS = Object.freeze(Object.keys(MAKERS));

export function makeFarmBuilding(kind, scene, { grey = false } = {}) {
  const node = MAKERS[kind](scene, grey);
  node.kind = kind;
  return node;
}
