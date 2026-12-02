// The station's room: the floor, low walls, space outside, and one builder per station room in the rooms list
// (guardrail G8: the station builds what the list holds; adding a room is a list entry plus its builder here).
// Each room is a node with a kind, so the action map knows what a tap on it means: the pen, the floor spots, the
// changing room and the co-op dock (dark and empty until co-op, S50).
import { modelRoot, place, glow } from '../../kit/paint.js';
import { TUNING } from './tuning.js';

const M = () => BABYLON.MeshBuilder;

function box(scene, root, color, [w, h, d], [x, y, z]) {
  return place(M().CreateBox('part', { width: w, height: h, depth: d }, scene), root.material(color), root, x, y, z);
}

function buildShell(scene) {
  const { width, depth, wall } = TUNING.room;
  const light = new BABYLON.HemisphericLight('sky', new BABYLON.Vector3(0.2, 1, 0.3), scene);
  light.intensity = 0.95;
  const root = modelRoot('station', scene);
  const floor = place(M().CreateGround('floor', { width, height: depth }, scene), root.material('#3a4170'), root);
  for (const [w, d, x, z] of [[width, 12, 0, depth / 2], [width, 12, 0, -depth / 2], [12, depth, width / 2, 0], [12, depth, -width / 2, 0]]) {
    box(scene, root, '#6c75b0', [w, wall, d], [x, wall / 2, z]);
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
  const { x, z, width, depth } = TUNING.pen, root = modelRoot('pen', scene);
  root.position.set(x, 0, z);
  root.pad = place(M().CreateGround('penFloor', { width, height: depth }, scene), root.material('#7c6a3c'), root, 0, 1, 0);
  const posts = [];
  for (let i = 0; i <= 6; i++) posts.push([-width / 2 + (width * i) / 6, -depth / 2], [-width / 2 + (width * i) / 6, depth / 2]);
  for (let i = 1; i < 4; i++) posts.push([-width / 2, -depth / 2 + (depth * i) / 4], [width / 2, -depth / 2 + (depth * i) / 4]);
  for (const [px, pz] of posts) box(scene, root, '#c9a46a', [6, 34, 6], [px, 17, pz]);
  for (const y of [14, 28]) {
    box(scene, root, '#e0c088', [width, 4, 3], [0, y, -depth / 2]);
    box(scene, root, '#e0c088', [width, 4, 3], [0, y, depth / 2]);
    box(scene, root, '#e0c088', [3, 4, depth], [-width / 2, y, 0]);
    box(scene, root, '#e0c088', [3, 4, depth], [width / 2, y, 0]);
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
    root.pad = place(M().CreateBox('spotPad', { width: pad, height: 2, depth: pad }, scene), root.material('#9aa3d8'), root, 0, 1, 0);
    root.kind = 'spot';
    root.spot = i;
    return root;
  });
}

// The changing room (S55): a booth you run into to change your look.
function buildChanging(scene) {
  const root = modelRoot('changing', scene);
  root.position.set(TUNING.changing.x, 0, TUNING.changing.z);
  box(scene, root, '#c77dff', [100, 110, 8], [0, 55, 40]);
  box(scene, root, '#c77dff', [8, 110, 80], [-50, 55, 0]);
  box(scene, root, '#c77dff', [8, 110, 80], [50, 55, 0]);
  box(scene, root, '#ffd84d', [110, 8, 90], [0, 114, 0]);
  place(M().CreateGround('booth', { width: 92, height: 80 }, scene), root.material('#a35fd6'), root, 0, 1, 0);
  root.kind = 'changing-room';
  return root;
}

// The co-op dock (S50): an empty landing pad, dark until a guest's ship can land there (co-op, R9).
function buildDock(scene) {
  const { x, z, size } = TUNING.dock, root = modelRoot('dock', scene);
  root.position.set(x, 0, z);
  place(M().CreateBox('dockPad', { width: size, height: 3, depth: size }, scene), root.material('#20243f'), root, 0, 1.5, 0);
  for (const [w, d, px, pz] of [[size, 6, 0, size / 2], [size, 6, 0, -size / 2], [6, size, size / 2, 0], [6, size, -size / 2, 0]]) {
    box(scene, root, '#3a3f66', [w, 4, d], [px, 4, pz]);
  }
  root.kind = 'dock';
  return root;
}

// Builders by room id. The station builds a room for every entry in the rooms list that has a builder.
export const ROOM_BUILDERS = { pen: buildPen, floor: buildSpots, 'changing-room': buildChanging, dock: buildDock };

export function buildRoom(scene, lists, station) {
  const shell = buildShell(scene), rooms = {};
  for (const room of lists.all('rooms')) if (ROOM_BUILDERS[room.id]) rooms[room.id] = ROOM_BUILDERS[room.id](scene, station);
  return { ...shell, rooms };
}
