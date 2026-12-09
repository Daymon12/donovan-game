// Chicken planet's valley (S372): the forest, yard and zombie area lie in a valley. An open meadow lies in front of the forest; tall
// striped cliffs with grass and pines on top stand on the left, back and right; a dirt trail starts on the meadow beside the stream,
// runs along the foot of the left cliff and then the back one, rising all the way, and comes out on the cliff top at the summit, a
// flat dirt top on the back cliff. valleyPlan(forest) is where it all is, from the forest's edges (plain data: tests read it);
// valleySurfaces(valley) are the cliffs and the trail as floors he stands on (kit/collide.js surfaces: from below the cliffs are a
// wall, the trail a ledge he gets onto only at its foot); drawValley draws them.
import { place } from '../../kit/paint.js';
import { TUNING } from './tuning.js';
import { TUNING as KIT } from '../../kit/site/tuning.js';
import { tileRandom } from './land.js';

const V = TUNING.valley, H = V.high, W = V.trail, C = V.cliff;
const box = (left, right, front, back) => ({ left, right, front, back });

// The valley round the forest's edges { minX, maxX, minZ, maxZ }: { limits, forest, meadow, cliffs, trail, summit }.
export function valleyPlan(forest) {
  const vL = forest.minX - W, vR = forest.maxX, vB = forest.maxZ + W, vF = forest.minZ - V.meadow;
  const limits = { minX: vL - C, maxX: vR + C, minZ: vF, maxZ: vB + C };
  const cliffs = [
    { side: 'left', ...box(vL - C, vL, vF, vB + C) },
    { side: 'back', ...box(vL - C, vR + C, vB, vB + C) },
    { side: 'right', ...box(vR, vR + C, vF, vB + C) },
  ];
  const summit = box(V.summit.x - V.summit.w / 2, V.summit.x + V.summit.w / 2, vB + 40, vB + C - 40);
  const start = { x: vL + W / 2, z: forest.minZ - V.startIn }, turn = vB - W;
  const corner = { x: vL + W / 2, z: vB - W / 2 }, end = { x: summit.left, z: vB - W / 2 };
  const long = (turn - start.z) + (summit.left - vL); // (how far the trail climbs, along its middle)
  const along = (x, z) => (z < turn ? z - start.z : (turn - start.z) + (x - vL));
  const trail = {
    start, corner, end, long,
    left: box(vL, vL + W, start.z, vB), back: box(vL, summit.right, turn, vB), // (along the left cliff, then the back one)
    contains: (x, z) => [trail.left, trail.back].some(b => x >= b.left && x <= b.right && z >= b.front && z <= b.back),
    top: (x, z) => Math.min(H, Math.max(0, H * along(x, z) / long)),
    points(step) { // (along its middle, from its foot to the summit)
      const out = [];
      for (let z = start.z; z < corner.z; z += step) out.push({ x: start.x, z });
      for (let x = corner.x; x <= end.x; x += step) out.push({ x, z: corner.z });
      return [...out, end];
    },
  };
  return { limits, forest, meadow: box(vL + W, vR, vF, forest.minZ), cliffs, trail, summit };
}

// The cliffs and the trail as surfaces (kit/collide.js): what he stands on, and from below what stops him.
export function valleySurfaces(valley) {
  const cliffs = valley.cliffs.map(c => ({ x: (c.left + c.right) / 2, z: (c.front + c.back) / 2, w: c.right - c.left, d: c.back - c.front,
    top: H }));
  const { trail } = valley;
  return [...cliffs, { x: 0, z: 0, w: 1, d: 1, top: trail.top, contains: trail.contains }];
}

// One cliff cut into pieces along it: each a rock block, two bands of brown rock and grass on top, its face a little uneven.
function cliffPieces(c, n0) {
  const alongX = c.side === 'back', from = alongX ? c.left : c.front, to = alongX ? c.right : c.back, out = [];
  const count = Math.ceil((to - from) / 260), len = (to - from) / count, deep = alongX ? c.back - c.front : c.right - c.left;
  for (let k = 0; k < count; k++) {
    const r = n => tileRandom(k, n0, n), shift = r(1) * 16 * (c.side === 'right' ? 1 : -1); // (pushed back into the cliff, never out)
    const mid = from + (k + 0.5) * len, across = alongX ? (c.front + c.back) / 2 + r(1) * 16 : (c.left + c.right) / 2 + shift;
    const at = alongX ? { x: mid, z: across } : { x: across, z: mid };
    out.push({ ...at, w: alongX ? len + 2 : deep, d: alongX ? deep : len + 2, bands: [0.22 + r(2) * 0.08, 0.5 + r(3) * 0.08, 0.76 + r(4) * 0.06] });
  }
  return out;
}

function drawCliffs(scene, root, valley, many) {
  const M = BABYLON.MeshBuilder, pieces = valley.cliffs.flatMap((c, i) => cliffPieces(c, 50 + i));
  const unit = name => M.CreateBox(name, { size: 1 }, scene);
  const rock = many(place(unit('cliff-rock'), root.material(V.look.rock, { shine: 0 }), root),
    pieces.map(p => ({ x: p.x, y: (H - 12) / 2, z: p.z, sx: p.w, sy: H - 12, sz: p.d, turn: 0 }))); // (its top inside the grass, S374)
  const band = many(place(unit('cliff-band'), root.material(V.look.band, { shine: 0 }), root),
    pieces.flatMap(p => p.bands.map(b => ({ x: p.x, y: H * b, z: p.z, sx: p.w + 8, sy: 34, sz: p.d + 8, turn: 0 }))));
  const top = many(place(unit('cliff-top'), root.material(V.look.top, { shine: 0 }), root),
    pieces.map(p => ({ x: p.x, y: H - 6, z: p.z, sx: p.w + 10, sy: 14, sz: p.d + 10, turn: 0 })));
  for (const mesh of [rock, band, top]) Object.assign(mesh, { isGround: true, isPickable: true }); // (tap the top to walk there)
  drawHighland(scene, root, valley);
}

// Past the cliffs the land stays up at the cliff top, as far as you can see (out of reach: past the valley's edge).
function drawHighland(scene, root, valley) {
  const M = BABYLON.MeshBuilder, [left, back, right] = valley.cliffs, far = 6000;
  const rock = root.material(V.look.rock, { shine: 0 }), grass = root.material(V.look.top, { shine: 0 });
  const lands = [box(left.left - far, left.left + 20, left.front, back.back + far),
    box(right.right - 20, right.right + far, right.front, back.back + far), box(left.left, right.right, back.back - 20, back.back + far)];
  lands.forEach((b, i) => {
    const w = b.right - b.left, d = b.back - b.front, x = (b.left + b.right) / 2, z = (b.front + b.back) / 2;
    // (the grass is a thick slab whose top meets the cliff tops' own grass, well clear of the rock under it: two different
    // colours a hair apart flicker far off, S374)
    place(M.CreateBox(`highland-${i}`, { width: w, height: H - 12, depth: d }, scene), rock, root, x, (H - 12) / 2, z);
    place(M.CreateBox(`highland-top-${i}`, { width: w, height: 13, depth: d }, scene), grass, root, x, H - 5.5, z);
  });
}

// The trail: a rock ledge under a dirt path, in short pieces that step up as it climbs.
function drawTrail(scene, root, trail, many) {
  const M = BABYLON.MeshBuilder, step = 45, pts = trail.points(step), ledge = [], dirt = [];
  for (const p of pts) {
    const t = trail.top(p.x, p.z), onLeft = p.z < trail.corner.z, sx = onLeft ? W : step + 1, sz = onLeft ? step + 1 : W;
    if (t > 1) ledge.push({ x: p.x, y: t / 2, z: p.z, sx, sy: t, sz, turn: 0 });
    dirt.push({ x: p.x, y: t + 1, z: p.z, sx, sy: 3, sz, turn: 0 });
  }
  const end = trail.back;
  dirt.push({ x: (trail.end.x + end.right) / 2, y: H + 1, z: trail.end.z, sx: end.right - trail.end.x, sy: 3, sz: W, turn: 0 });
  ledge.push({ x: (trail.end.x + end.right) / 2, y: H / 2, z: trail.end.z, sx: end.right - trail.end.x, sy: H, sz: W, turn: 0 });
  many(place(M.CreateBox('trail-ledge', { size: 1 }, scene), root.material(V.look.ledge, { shine: 0 }), root), ledge);
  const path = many(place(M.CreateBox('trail-dirt', { size: 1 }, scene), root.material(V.look.trail, { shine: 0 }), root), dirt);
  Object.assign(path, { isGround: true, isPickable: true });
}

// Pines along the cliff tops (not the summit), and rocks dotted about the meadow: to look at, not to chop or break.
function drawDecor(scene, root, valley, many, stream) {
  const M = BABYLON.MeshBuilder, { summit, meadow } = valley, spots = [], stones = [];
  for (let n = 0; n < V.pines; n++) {
    const c = valley.cliffs[n % 3], r = k => tileRandom(n, 77, k);
    const x = c.left + 40 + r(1) * (c.right - c.left - 80), z = c.front + 40 + r(2) * (c.back - c.front - 80);
    if (x > summit.left - 40 && x < summit.right + 40 && z > summit.front - 60) continue;
    spots.push({ x, y: H, z, sx: 70 + r(3) * 60, turn: r(4) * 6.28 });
  }
  const green = root.material(TUNING.look.greens[1]);
  for (const [width, tall, y] of [[0.5, 0.45, 0.12], [0.34, 0.4, 0.45]]) {
    const cone = M.CreateCylinder('cliff-pine', { diameterTop: 0, diameterBottom: width, height: tall, tessellation: 7 }, scene);
    cone.bakeTransformIntoVertices?.(BABYLON.Matrix.Translation(0, y + tall / 2, 0));
    many(place(cone, green, root), spots);
  }
  for (let n = 0; n < V.meadowRocks; n++) {
    const r = k => tileRandom(n, 91, k), x = meadow.left + r(1) * (meadow.right - meadow.left);
    if (x > stream.left - 30 && x < stream.right + 30) continue; // (not in the water)
    stones.push({ x, y: KIT.ground.layers.green + 3, z: meadow.front + r(2) * (meadow.back - meadow.front),
      sx: 0.5 + r(3) * 0.6, sy: 0.35, turn: r(4) * 6.28 });
  }
  const stone = M.CreatePolyhedron('meadow-rock', { type: 2, size: TUNING.rocks.size }, scene);
  many(place(stone, root.material(TUNING.look.rock), root), stones);
}

// Draws the valley under root; many(mesh, spots) draws one shape at many places (land.js); no meadow rock in the stream.
export function drawValley(scene, root, valley, many, stream) {
  drawCliffs(scene, root, valley, many);
  drawTrail(scene, root, valley.trail, many);
  const { summit } = valley, M = BABYLON.MeshBuilder;
  const top = place(M.CreateGround('summit', { width: summit.right - summit.left, height: summit.back - summit.front }, scene),
    root.material(TUNING.look.dirt, { shine: 0 }), root, (summit.left + summit.right) / 2, H + 2, (summit.front + summit.back) / 2);
  top.isGround = true;
  const edge = new BABYLON.TransformNode('meadow', scene); // (the meadow's edge by the forest: the export's asset shelf stands past it)
  edge.parent = root;
  edge.position.set((valley.meadow.left + valley.meadow.right) / 2, 0, valley.meadow.back);
  drawDecor(scene, root, valley, many, stream);
}
