// Chicken planet's land (S211), ported from the old farm (src/chickenfarm.js: makeTiles, makeStream, makeTrees, placeRock): an
// open dirt yard with nothing on it yet, a stream down its left side, and thick forest all round with rocks among the trees, the
// same every visit (tileRandom). landPlan() is where everything stands (plain data: tests read it); buildLand(scene, plan) draws
// it, the trees and rocks as instances of a few shared shapes so a thousand of them draw fast; landBlockers(plan) is what he
// cannot walk through: the forest (or fly over), the rocks and the stream (he can jet over those); landSolids(plan) is the same
// as a list, for a landing site's own blockers (S212). A tree can be chopped down (S222): plan tree.down, and the land's fell(tree)
// hides it; the forest's trees are pickable as kind 'tree'. A rock can be broken (S242): plan rock.down, and the land's smash(rock)
// hides it (its rocks are kind 'rock'). The plan's grid (size, square, middle, base, paintable) is what painting asks (S243): the yard
// is tan, the rest green, and a square under a standing tree or rock, or in the stream, cannot be painted. The zombie area (S283)
// is a clearing as big as the yard cut out of the forest off to the right, about 500 ft away: plan.clearings, and plan.open(x, z)
// says whether a spot is out of the trees (the yard or a clearing: where zombies are drawn, S288). A strip of
// squares between them is cleared of trees (S333): plan.strip, grass with a log to jump on it (logjump.js). The woods are a wall
// (woods.js, S338): plan.woods keeps each square's tree, rock or bareness, and landSolids makes them solid square by square.
// The valley round it all (valley.js, S372): a meadow in front, cliffs round, a trail up to the summit; plan.limits is the whole valley.
// The ground is layers (S373): the tan yard lies lowest, a ring of dark brown dirt round it a step up, then a ring of open grass a
// step higher before the trees (T.rings: plan.cleared is the yard with its rings); the kit draws each square as its layer
// (kit/site/ground.js), the land the grass past them.
import { HEIGHT } from '../../kit/person.js';
import { createBlockers } from '../../kit/collide.js';
import { modelRoot, place } from '../../kit/paint.js';
import { TUNING } from './tuning.js';
import { drawLog } from './logjump.js';
import { woodsSolids, CANOPY } from './woods.js';
import { valleyPlan, valleySurfaces, drawValley } from './valley.js';
import { PAINT } from '../../kit/tools.js';
import { TUNING as KIT } from '../../kit/site/tuning.js';

export const GRASS = KIT.ground.layers.green; // (how high the grass stands: everything on it stands this high)

const T = TUNING, S = T.tile;
// The same "random" number every time for a square (the old farm's tileRandom).
export const tileRandom = (i, j, n) => {
  const v = Math.sin(i * 127.1 + j * 311.7 + n * 74.7) * 43758.5453;
  return v - Math.floor(v);
};

// The zombie area's squares: as many as the yard's, starting this many squares to the right of the yard's first (500 ft between
// their middles, feet by the player's height).
export function clearingSquares() {
  const C = T.clearing;
  return { i: Math.round(C.feet * HEIGHT / C.playerFeet / S), j: 0, cols: C.cols, rows: C.rows };
}
// The cleared strip's squares (S333): from the yard's right edge to the zombie area, in the middle rows.
export function stripSquares() {
  const cut = clearingSquares(), n = T.strip.squares;
  return { i: T.yard.cols, j: Math.floor((T.yard.rows - n) / 2), cols: cut.i - T.yard.cols, rows: n };
}
const inSquares = (sq, i, j) => i >= sq.i && i < sq.i + sq.cols && j >= sq.j && j < sq.j + sq.rows;

// Squares count from the yard's back-left corner: i to the right, j towards you (the front). A square's middle on the ground.
export function landPlan() {
  const { cols, rows } = T.yard, left = -cols * S / 2, back = rows * S / 2;
  const middle = (i, j) => ({ x: left + (i + 0.5) * S, z: back - (j + 0.5) * S });
  const yard = { left, right: -left, back, front: -back };
  const stream = { right: left - T.stream.gap, left: left - T.stream.gap - T.stream.width };
  const F = T.forest, trees = [], rocks = [], wood = new Map(), stone = new Map(), bare = new Set(), cut = clearingSquares(), way = stripSquares();
  const clearing = { left: left + cut.i * S, right: left + (cut.i + cut.cols) * S, back: back - cut.j * S, front: back - (cut.j + cut.rows) * S };
  const strip = { left: left + way.i * S, right: left + (way.i + way.cols) * S, back: back - way.j * S, front: back - (way.j + way.rows) * S };
  const wet = x => x > stream.left - 16 && x < left; // (the stream and its bank: the way down to the water)
  const R = T.rings, near = (i, j, n) => i >= -n && i < cols + n && j >= -n && j < rows + n; // (within n squares of the yard)
  for (let i = -F.left; i < cols + F.right; i++) {
    for (let j = -F.back; j < rows + F.front; j++) {
      const at = middle(i, j), r = n => tileRandom(i, j, n);
      if (near(i, j, R.brown + R.grass) || inSquares(cut, i, j) || inSquares(way, i, j) || wet(at.x)) continue;
      const nudge = n => (r(n) - 0.5) * T.trees.nudge;
      if (r(7) < T.trees.rock) {
        const rock = { key: `${i},${j}`, x: at.x + nudge(2) * 0.8, z: at.z + nudge(3) * 0.8, size: 1.5 + r(4) * 0.9, turn: r(4) * 6.28, down: false };
        rocks.push(rock);
        stone.set(rock.key, rock);
      }
      else if (r(1) <= 1 - T.trees.bare) {
        const tree = { key: `${i},${j}`, x: at.x + nudge(2), z: at.z + nudge(3), size: T.trees.size + r(4) * T.trees.grow,
          shade: Math.floor(r(5) * 6), turn: r(6), down: false };
        trees.push(tree);
        wood.set(`${i},${j}`, tree);
      }
      else bare.add(`${i},${j}`); // (no tree grew here: solid all the same until a chopped one leads to it, woods.js)
    }
  }
  const square = (x, z) => `${Math.floor((x - left) / S)},${Math.floor((back - z) / S)}`;
  let bedLeft = left;
  while (wet(bedLeft - S / 2)) bedLeft -= S;
  const bed = { left: bedLeft, right: left }; // (the squares the stream runs through: its bed, down at 0)
  const ring = (R.brown + R.grass) * S, cleared = { left: left - ring, right: -left + ring, back: back + ring, front: -back - ring };
  const valley = valleyPlan({ minX: left - F.left * S, maxX: -left + F.right * S, minZ: -back - F.front * S, maxZ: back + F.back * S });
  const { limits } = valley; // (the whole valley round the forest: its meadow, cliffs and trail, S372)
  const grid = {
    size: S,
    square: (x, z) => ({ i: Math.floor((x - left) / S), j: Math.floor((back - z) / S) }),
    middle,
    span: { i0: -F.left, i1: cols + F.right, j0: -F.back, j1: rows + F.front },
    wet: (i, j) => wet(middle(i, j).x),
    lowAt: x => (wet(x) ? 0 : GRASS), // (off the squares: the stream's bed, else grass)
    base: (i, j) => ((i >= 0 && i < cols && j >= 0 && j < rows) || inSquares(cut, i, j) ? 'tan'
      : near(i, j, R.brown) && !wet(middle(i, j).x) ? 'brown' : 'green'), // (the stream's squares are not dirt: nothing is built there)
    paintable(i, j) {
      const at = middle(i, j), key = `${i},${j}`, standing = thing => thing && !thing.down;
      return i >= -F.left && i < cols + F.right && j >= -F.back && j < rows + F.front && !wet(at.x)
        && !standing(wood.get(key)) && !standing(stone.get(key));
    },
  };
  const open = (x, z) => [yard, clearing].some(a => x > a.left && x < a.right && z > a.front && z < a.back);
  return { yard, cleared, strip, stream, bed, trees, rocks, limits, valley, grid, clearings: [clearing], open,
    treeAt: (x, z) => wood.get(square(x, z)) ?? null,
    woods: { wood, stone, bare }, bareSquares: () => [...bare].map(k => k.split(',').map(Number)) };
}

export function landSolids(plan) {
  const { stream } = plan, { minZ, maxZ } = plan.limits;
  return [...woodsSolids(plan), { x: (stream.left + stream.right) / 2, z: (minZ + maxZ) / 2, w: stream.right - stream.left, d: maxZ - minZ, h: 12 }];
}

export function landBlockers(plan) {
  const blockers = createBlockers(plan.limits);
  landSolids(plan).forEach(solid => blockers.add(solid));
  valleySurfaces(plan.valley).forEach(surface => blockers.surface(surface));
  return blockers;
}

// A shape drawn at many places at once (thin instances): each at { x, y, z, sx, sy, sz, turn }.
function many(mesh, spots, kind = null) {
  mesh.isPickable = !!kind;
  if (kind) Object.assign(mesh, { kind, thinInstanceEnablePicking: true });
  const M = BABYLON.Matrix;
  mesh.thinInstanceAdd(spots.map(p => M.Scaling(p.sx, p.sy ?? p.sx, p.sz ?? p.sx).multiply(M.RotationY(p.turn)).multiply(M.Translation(p.x, p.y, p.z))));
  return mesh;
}

// A pine like the old farm's (Kenney's graveyard pine): a trunk and three faceted tiers, 1 tall, in each shade of green.
function plantForest(scene, root, trees) {
  const M = BABYLON.MeshBuilder, at = t => ({ x: t.x, y: GRASS, z: t.z, sx: t.size, turn: t.turn * 6.28 });
  const shapes = []; // (each drawn shape with the trees it draws, in order: a chopped tree's place in it is hidden)
  const trunk = M.CreateCylinder('trunk', { diameter: 0.08, height: 0.2, tessellation: 6 }, scene);
  trunk.bakeTransformIntoVertices?.(BABYLON.Matrix.Translation(0, 0.1, 0));
  shapes.push({ mesh: many(place(trunk, root.material(T.look.trunk), root), trees.map(at)), trees });
  const tiers = [[CANOPY * 2, 0.42, 0.15], [0.48, 0.36, 0.38], [0.32, 0.32, 0.6]];
  T.look.greens.forEach((green, shade) => {
    const mine = trees.filter(t => t.shade === shade);
    if (!mine.length) return;
    const paint = root.material(green);
    for (const [width, tall, y] of tiers) {
      const cone = M.CreateCylinder('pine', { diameterTop: 0, diameterBottom: width, height: tall, tessellation: 7 }, scene);
      cone.bakeTransformIntoVertices?.(BABYLON.Matrix.Translation(0, y + tall / 2, 0));
      cone.convertToFlatShadedMesh?.();
      shapes.push({ mesh: many(place(cone, paint, root), mine.map(at), 'tree'), trees: mine });
    }
  });
  const gone = BABYLON.Matrix.Scaling(0, 0, 0);
  return tree => { // (chopped: it goes from every shape that draws it)
    tree.down = true;
    for (const { mesh, trees: drawn } of shapes) {
      const i = drawn.indexOf(tree);
      if (i >= 0) mesh.thinInstanceSetMatrixAt(i, gone);
    }
  };
}

function makeStream(scene, root, plan, water) {
  const { stream, limits } = plan, M = BABYLON.MeshBuilder, long = water.back - water.front, mid = (water.back + water.front) / 2;
  const x = (stream.left + stream.right) / 2, w = stream.right - stream.left;
  place(M.CreateGround('stream', { width: w, height: long }, scene), root.material(T.look.water, { shine: 0.4 }), root, x, 1, mid);
  for (const side of [stream.left - T.stream.bank / 2, stream.right + T.stream.bank / 2]) {
    place(M.CreateBox('bank', { width: T.stream.bank, height: 6, depth: long }, scene), root.material(T.look.bank), root, side, 1, mid);
  }
  const paint = root.material(T.look.ripple);
  return Array.from({ length: T.stream.ripples }, (_, n) => {
    const r = k => tileRandom(n, 99, k);
    const ripple = M.CreateBox('ripple', { width: 10 + r(1) * 16, height: 1, depth: 3 }, scene);
    return place(ripple, paint, root, stream.left + 10 + r(2) * (w - 20), 2, limits.minZ + r(3) * (limits.maxZ - limits.minZ));
  });
}

// Cut the dirt and water out of the grass so there are no overlapping ground surfaces at high zoom.
function cutGround(land, patch) {
  const left = Math.max(land.left, patch.left), right = Math.min(land.right, patch.right);
  const front = Math.max(land.front, patch.front), back = Math.min(land.back, patch.back);
  if (left >= right || front >= back) return [land];
  return [
    { ...land, right: left },
    { ...land, left: right },
    { left, right, front: land.front, back: front },
    { left, right, front: back, back: land.back },
  ].filter(piece => piece.left < piece.right && piece.front < piece.back);
}

// The grass past the painted squares, up at its layer (a turf on dark brown dirt), round the forest's squares and the stream's
// bed, which lies down at 0 under the water: no two ground surfaces at one height, so nothing flickers.
function drawLawn(scene, root, plan, bounds) {
  const { span } = plan.grid, a = plan.grid.middle(span.i0, span.j0), b = plan.grid.middle(span.i1 - 1, span.j1 - 1), h = S / 2;
  const squares = { left: a.x - h, right: b.x + h, back: a.z + h, front: b.z - h };
  const bed = { ...plan.bed, front: bounds.front, back: bounds.back };
  const pieces = [squares, bed].reduce((all, cut) => all.flatMap(piece => cutGround(piece, cut)), [bounds]);
  const turf = KIT.ground.turf, spot = (p, y0, y1) => ({ x: (p.left + p.right) / 2, y: (y0 + y1) / 2, z: (p.front + p.back) / 2,
    sx: p.right - p.left, sy: y1 - y0, sz: p.back - p.front, turn: 0 });
  const M = BABYLON.MeshBuilder, unit = name => M.CreateBox(name, { size: 1 }, scene);
  many(place(unit('lawn-dirt'), root.material(PAINT.brown, { shine: 0 }), root), pieces.map(p => spot(p, -1, GRASS - turf)));
  many(place(unit('lawn'), root.material(PAINT.green, { shine: 0 }), root), pieces.map(p => spot(p, GRASS - turf, GRASS)));
  place(M.CreateGround('stream-bed', { width: bed.right - bed.left, height: bed.back - bed.front }, scene),
    root.material(T.look.bank, { shine: 0 }), root, (bed.left + bed.right) / 2, 0, (bed.front + bed.back) / 2);
}

// Draws the land. Gives { root, ground, fell(tree), smash(rock), update(dtMs) } (the ripples drift down the stream).
export function buildLand(scene, plan) {
  const root = modelRoot('farm-land', scene), M = BABYLON.MeshBuilder, { yard, limits } = plan;
  const light = new BABYLON.HemisphericLight('sun', new BABYLON.Vector3(0.3, 1, 0.2), scene);
  light.intensity = 1.05;
  scene.clearColor = BABYLON.Color4.FromHexString(`${T.look.sky}ff`);
  const bounds = { left: limits.minX - 4000, right: limits.maxX + 4000, front: limits.minZ - 4000, back: limits.maxZ + 4000 };
  const water = { ...plan.stream, front: limits.minZ - 1000, back: limits.maxZ + 1000 };
  const grass = root.material(T.look.grass, { shine: 0 }), dirt = root.material(T.look.dirt, { shine: 0 });
  const patch = (name, { left, right, front, back }, material) => {
    const mesh = M.CreateGround(name, { width: right - left, height: back - front }, scene);
    return Object.assign(place(mesh, material, root, (left + right) / 2, 0, (front + back) / 2), { isGround: true });
  };
  const lawns = [yard, ...plan.clearings, water].reduce((pieces, cut) => pieces.flatMap(piece => cutGround(piece, cut)), [bounds]);
  // (these flat ones are only what a tap lands on: the ground he sees is the layers, the kit's squares and the lawn past them)
  const hidden = mesh => Object.assign(mesh, { visibility: 0 });
  const [ground] = lawns.map(lawn => hidden(patch('grass', lawn, grass)));
  hidden(patch('yard', yard, dirt));
  plan.clearings.forEach((clearing, i) => hidden(patch(`clearing-${i}`, clearing, dirt)));
  drawLawn(scene, root, plan, bounds);
  drawLog(scene, root, plan.strip);
  const ripples = makeStream(scene, root, plan, water);
  const fell = plantForest(scene, root, plan.trees);
  plan.trees.filter(tree => tree.down).forEach(fell);
  let rockMesh = null;
  if (plan.rocks.length) {
    rockMesh = M.CreatePolyhedron('rock', { type: 2, size: T.rocks.size }, scene);
    rockMesh.convertToFlatShadedMesh?.();
    many(place(rockMesh, root.material(T.look.rock), root), plan.rocks.map(r => ({ x: r.x, y: GRASS + 9 * r.size * 0.75, z: r.z,
      sx: r.size, sy: r.size * 0.75, sz: r.size * (0.9 + (r.size - 1.5) / 3), turn: r.turn })), 'rock');
  }
  const smash = rock => { // (broken: it goes from the rocks drawn)
    rock.down = true;
    rockMesh?.thinInstanceSetMatrixAt(plan.rocks.indexOf(rock), BABYLON.Matrix.Scaling(0, 0, 0));
  };
  plan.rocks.filter(rock => rock.down).forEach(smash);
  drawValley(scene, root, plan.valley, many, plan.stream);
  return {
    root, ground, light, fell, smash,
    update(dtMs) {
      for (const ripple of ripples) {
        ripple.position.z -= T.stream.flow * dtMs;
        if (ripple.position.z < limits.minZ) ripple.position.z = limits.maxZ;
      }
    },
  };
}
