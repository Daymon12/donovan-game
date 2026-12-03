// The station's room: the floor, low walls, space outside, and one builder per station room in the rooms list
// (guardrail G8: the station builds what the list holds; adding a room is a list entry plus its builder here).
// Each room is a node with a kind, so the action map knows what a tap on it means: the pen, the floor spots, the
// changing room and the co-op dock (the farm's Ship Dock, empty until co-op, S50, S95).
import { modelRoot, place, glow } from '../../kit/paint.js';
import { makePad } from '../../kit/pad.js';
import { TUNING } from './tuning.js';
import { IDS } from './layout.js';
import { GATE } from './dock.js';
import { buildDeck } from './deck.js';

const M = () => BABYLON.MeshBuilder;

function box(scene, root, color, [w, h, d], [x, y, z]) {
  const material = typeof color === 'string' ? root.material(color) : color; // (a colour, or a material to share)
  return place(M().CreateBox('part', { width: w, height: h, depth: d }, scene), material, root, x, y, z);
}

function buildShell(scene) {
  const { width, depth, wall, tall } = TUNING.room;
  const light = new BABYLON.HemisphericLight('sky', new BABYLON.Vector3(0.2, 1, 0.3), scene);
  light.intensity = 0.95;
  const root = modelRoot('station', scene);
  const floor = place(M().CreateGround('floor', { width, height: depth }, scene), root.material('#3a4170'), root);
  // Tall back and side walls with a lighter rim, a low lip along the front: you look into the room (S113).
  const walls = [[width, 12, 0, depth / 2, tall], [width, 12, 0, -depth / 2, wall], [12, depth, width / 2, 0, tall], [12, depth, -width / 2, 0, tall]];
  for (const [w, d, x, z, h] of walls) {
    box(scene, root, '#4a5290', [w, h, d], [x, h / 2, z]);
    box(scene, root, '#8a93d0', [w, 8, d], [x, h + 4, z]);
  }
  const star = glow(scene, '#ffffff');
  for (let i = 0; i < TUNING.stars; i++) {
    const a = (i / TUNING.stars) * Math.PI * 2, r = 1400 + (i % 7) * 90;
    place(M().CreateSphere('star', { diameter: 6 + (i % 3) * 4, segments: 3 }, scene), star, root, Math.cos(a) * r, -200 + (i % 5) * 60, Math.sin(a) * r);
  }
  return { root, floor };
}

// The pen (S6): a fence, food, water and a nest. Its floor is the pen node, so tapping inside it means the pen.
function buildPen(scene) {
  const { width, depth } = TUNING.pen, root = modelRoot('pen', scene);
  root.pad = place(M().CreateGround('penFloor', { width, height: depth }, scene), root.material('#7c6a3c'), root, 0, 1, 0);
  const posts = [];
  for (let i = 0; i <= 6; i++) posts.push([-width / 2 + (width * i) / 6, -depth / 2], [-width / 2 + (width * i) / 6, depth / 2]);
  for (let i = 1; i < 4; i++) posts.push([-width / 2, -depth / 2 + (depth * i) / 4]);
  const gap = TUNING.solid.penGap, side = (depth - gap) / 2;
  posts.push([width / 2, -gap / 2], [width / 2, gap / 2]); // (the room-facing side has a gap to walk through)
  for (const [px, pz] of posts) box(scene, root, '#c9a46a', [6, 34, 6], [px, 17, pz]);
  for (const y of [14, 28]) {
    box(scene, root, '#e0c088', [width, 4, 3], [0, y, -depth / 2]);
    box(scene, root, '#e0c088', [width, 4, 3], [0, y, depth / 2]);
    box(scene, root, '#e0c088', [3, 4, depth], [-width / 2, y, 0]);
    for (const sign of [-1, 1]) box(scene, root, '#e0c088', [3, 4, side], [width / 2, y, (sign * (gap + side)) / 2]);
  }
  box(scene, root, '#f2c94c', [70, 10, 20], [-110, 5, depth / 2 - 30]);
  place(M().CreateCylinder('water', { diameter: 40, height: 8 }, scene), root.material('#4aa8ff'), root, 110, 4, depth / 2 - 35);
  place(M().CreateTorus('nest', { diameter: 46, thickness: 14 }, scene), root.material('#8b5a2b'), root, 0, 6, -depth / 2 + 45);
  root.kind = 'pen';
  return root;
}

// The floor spots: one pad per slot of the station's floor container. spot.spot is its slot number.
function buildSpots(scene, { floor }) {
  const { x, z, cols, gap, pad } = TUNING.spots;
  return floor.slots.map((_, i) => {
    const root = modelRoot('spot', scene);
    root.position.set(x + (i % cols) * gap, 0, z - Math.floor(i / cols) * gap); // (rows run away from the ship)
    makePad(scene, root, pad);
    root.kind = 'spot';
    root.spot = i;
    return root;
  });
}

// The changing room (S55): a booth you run into to change your look.
function buildChanging(scene) {
  const root = modelRoot('changing', scene);
  box(scene, root, '#c77dff', [100, 110, 8], [0, 55, 40]);
  box(scene, root, '#c77dff', [8, 110, 80], [-50, 55, 0]);
  box(scene, root, '#c77dff', [8, 110, 80], [50, 55, 0]);
  box(scene, root, '#ffd84d', [110, 8, 90], [0, 114, 0]);
  place(M().CreateGround('booth', { width: 92, height: 80 }, scene), root.material('#a35fd6'), root, 0, 1, 0);
  root.kind = 'changing-room';
  return root;
}

// The co-op dock (S50, S95): the chicken farm's Ship Dock, ported from the old src/chickenfarm.js (make_dock): a metal
// pad with a glowing landing ring, a metal fence round it and a sliding double gate with yellow stripes. Built at the
// farm's size (DOCK_HALF 90, gate 50) and scaled to TUNING.dock.size; it turns so its gate faces into the station.
// Empty until a guest's ship can land there (co-op, R9).
const DOCK = { half: GATE.half, gate: GATE.width, metal: '#b9c2cc', dark: '#6f7884' };

function dockFence(scene, root, paint) {
  const { half: H, gate: G, metal, dark } = DOCK;
  const rail = (w, d, x, z) => { for (const y of [12, 26]) box(scene, root, paint(metal), [w, 3, d], [x, y, z]); };
  const post = (x, z) => box(scene, root, paint(dark), [4, 34, 4], [x, 17, z]);
  rail(H * 2, 2, 0, H); // (the back)
  rail(2, H * 2, -H, 0); // (the sides)
  rail(2, H * 2, H, 0);
  for (const sx of [-1, 1]) rail(H - G, 2, sx * (H + G) / 2, -H); // (the front, either side of the gate)
  for (let a = -H; a <= H; a += 30) {
    post(a, H);
    post(-H, a);
    post(H, a);
    if (Math.abs(a) >= G) post(a, -H);
  }
  for (const x of [-G, G]) post(x, -H);
}

// The gate: two shut panels of bars in a frame, one either side of the gateway.
function dockGate(scene, root, paint) {
  const { half: H, gate: G, metal, dark } = DOCK;
  return [-1, 1].map(side => {
    const panel = new BABYLON.TransformNode('dockGate', scene);
    panel.parent = root;
    panel.position.set(side * G / 2, 0, -H - 4);
    for (const y of [4, 30]) box(scene, panel, paint(dark), [G - 2, 3, 3], [0, y, 0]);
    for (let x = -G / 2 + 4; x < G / 2; x += 7) box(scene, panel, paint(metal), [2, 26, 2], [x, 17, 0]);
    return panel;
  });
}

function buildDock(scene) {
  const { size } = TUNING.dock, root = modelRoot('dock', scene), { half: H, gate: G } = DOCK;
  const mats = new Map(), paint = color => mats.get(color) ?? mats.set(color, root.material(color)).get(color);
  root.scaling.setAll(size / (H * 2));
  root.pad = box(scene, root, paint('#7d8594'), [H * 2, 2, H * 2], [0, 1, 0]);
  place(M().CreateCylinder('dockPad', { diameter: 110, height: 4, tessellation: 24 }, scene), paint('#9aa0b5'), root, 0, 3, 0);
  place(M().CreateTorus('dockRing', { diameter: 114, thickness: 4, tessellation: 40 }, scene), glow(scene, '#7dffb0'), root, 0, 6, 0);
  for (let sx = -G + 6; sx < G; sx += 20) box(scene, root, paint('#f0c020'), [10, 2.4, 8], [sx, 2, -H + 6]); // (stripes in the gateway)
  dockFence(scene, root, paint);
  root.gate = dockGate(scene, root, paint);
  root.kind = 'dock';
  return root;
}

// The ship's landing pad (S125): a raised metal slab with yellow edges and a flight of steps down from its tail. It is built
// in the ship's own frame (tail toward -z, where the cargo row is) and put on the ship, so it lifts and turns with it.
export function buildPad(scene) {
  const { half, h, stairs } = TUNING.pad, root = modelRoot('pad', scene), metal = root.material('#7d8594'), stripe = root.material('#f0c020');
  const steps = 6, run = stairs.len / steps, y = -TUNING.ship.y;
  box(scene, root, metal, [half * 2, h, half * 2], [0, y + h / 2, 0]);
  box(scene, root, stripe, [half * 2 + 4, 3, 6], [0, y + h + 1, -half]);
  for (let i = 0; i < steps; i++) {
    const top = (h * (steps - i)) / steps;
    box(scene, root, i % 2 ? root.material('#9aa0b5') : metal, [stairs.w, top, run], [0, y + top / 2, -half - (i + 0.5) * run]);
  }
  root.kind = 'pad';
  return root;
}

// Builders by room id. The station builds a room for every entry in the rooms list that has a builder.
export const ROOM_BUILDERS = { pen: buildPen, floor: buildSpots, 'changing-room': buildChanging, dock: buildDock };

// layout: where each building stands (layout.js); the builders make each one around its own origin and it is put there.
export function buildRoom(scene, lists, station, layout) {
  const shell = buildShell(scene), rooms = {};
  for (const room of lists.all('rooms')) {
    if (!ROOM_BUILDERS[room.id]) continue;
    rooms[room.id] = ROOM_BUILDERS[room.id](scene, station);
    if (IDS.includes(room.id)) layout.apply(room.id, rooms[room.id]);
  }
  rooms.deck = buildDeck(scene);
  return { ...shell, rooms };
}
