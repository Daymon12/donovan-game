// Chicken planet's land (S211), ported from the old farm (src/chickenfarm.js: makeTrees, placeRock): the ground is the map made in
// Blender (S397, S410: kit/site/terrain-ground.js draws it as modelled and cuts it); here is what stands on it, the same every visit
// (tileRandom): the trees and rocks as placed in Blender (S406), round the yard. landPlan() is where everything stands (plain data: tests
// read it); buildLand(scene, plan, map) draws the trees and rocks at the map's height, as instances of a few shared shapes so a
// thousand of them draw fast; landBlockers(plan) is what he cannot walk through in the woods. A tree can be chopped down (S222):
// plan tree.down, and the land's fell(tree) hides it; the forest's trees are pickable as kind 'tree'. A rock can be broken (S242):
// plan rock.down, and the land's smash(rock) hides it (its rocks are kind 'rock'). The plan's grid (size, square, middle, paintable)
// is the squares the shovel cuts (S243): not under a standing tree or rock. The zombie area (S283) is a clearing as big as the yard
// cut out of the forest off to the right, about 500 ft away: plan.clearings, and plan.open(x, z) says whether a spot is out of the
// trees (the yard or a clearing: where zombies are drawn, S288). A strip of squares between them is cleared of trees (S333):
// plan.strip, with a log to jump on it (logjump.js). The woods are a wall (woods.js, S338): plan.woods keeps each square's tree,
// rock or bareness. plan.limits is how far the land reaches (valley.js); water is the map's (terrain-ground.js bankNear).
import { HEIGHT } from '../../kit/person.js';
import { createBlockers } from '../../kit/collide.js';
import { modelRoot, place } from '../../kit/paint.js';
import { TUNING } from './tuning.js';
import { drawLog } from './logjump.js';
import { woodsSolids, CANOPY } from './woods.js';
import { valleyPlan } from './valley.js';
import { heightAt } from '../../kit/site/terrain.js';
import { mapBytes } from '../../core/maps.js';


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

// The trees and rocks of the map made in Blender (tools/blender/export-things.py, S406): { trees: [[x, z, size]], rocks: [...] }.
export const mapThings = () => JSON.parse(new TextDecoder().decode(mapBytes('chicken-planet-things')));

// Squares count from the yard's back-left corner: i to the right, j towards you (the front). A square's middle on the ground.
// things: where the trees and rocks stand (the map's, S406); each is known by its place in that list (tree.key), for the save.
export function landPlan(things = mapThings()) {
  const { cols, rows } = T.yard, left = -cols * S / 2, back = rows * S / 2;
  const middle = (i, j) => ({ x: left + (i + 0.5) * S, z: back - (j + 0.5) * S });
  const yard = { left, right: -left, back, front: -back };
  const F = T.forest, wood = new Map(), stone = new Map(), bare = new Set(), cut = clearingSquares(), way = stripSquares();
  const clearing = { left: left + cut.i * S, right: left + (cut.i + cut.cols) * S, back: back - cut.j * S, front: back - (cut.j + cut.rows) * S };
  const strip = { left: left + way.i * S, right: left + (way.i + way.cols) * S, back: back - way.j * S, front: back - (way.j + way.rows) * S };
  const square = (x, z) => `${Math.floor((x - left) / S)},${Math.floor((back - z) / S)}`;
  const into = (map, thing) => map.set(square(thing.x, thing.z), [...(map.get(square(thing.x, thing.z)) ?? []), thing]);
  const trees = things.trees.map(([x, z, size], n) => ({ key: `t${n}`, x, z, size, shade: Math.floor(tileRandom(n, 0, 5) * 6),
    turn: tileRandom(n, 0, 6), down: false }));
  const rocks = things.rocks.map(([x, z, size], n) => ({ key: `r${n}`, x, z, size, turn: tileRandom(n, 1, 4) * 6.28, down: false }));
  trees.forEach(tree => into(wood, tree));
  rocks.forEach(rock => into(stone, rock));
  // A square with no tree or rock among the trees (most squares round it wooded) is bare woods: solid until a chopped tree leads
  // to it (woods.js, S338), so the placed trees are a wall with no way in between them.
  const around = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const near = new Set(), wooded = (i, j) => around.filter(([a, b]) => wood.has(`${i + a},${j + b}`)).length;
  for (const key of wood.keys()) {
    const [i, j] = key.split(',').map(Number);
    around.forEach(([a, b]) => near.add(`${i + a},${j + b}`));
  }
  for (const k of near) {
    const [i, j] = k.split(',').map(Number);
    if (!wood.has(k) && !stone.has(k) && wooded(i, j) >= T.trees.closed) bare.add(k);
  }
  const R = T.rings, ring = (R.brown + R.grass) * S, cleared = { left: left - ring, right: -left + ring, back: back + ring, front: -back - ring };
  const valley = valleyPlan({ minX: left - F.left * S, maxX: -left + F.right * S, minZ: -back - F.front * S, maxZ: back + F.back * S });
  const { limits } = valley; // (how far the land reaches round the forest, S372)
  const standing = list => (list ?? []).some(thing => !thing.down);
  const grid = {
    size: S,
    square: (x, z) => ({ i: Math.floor((x - left) / S), j: Math.floor((back - z) / S) }),
    middle,
    // (the shovel cuts here: not under a standing tree or rock, S243; what the ground is, the map says)
    paintable: (i, j) => !standing(wood.get(`${i},${j}`)) && !standing(stone.get(`${i},${j}`)),
  };
  const open = (x, z) => [yard, clearing].some(a => x > a.left && x < a.right && z > a.front && z < a.back);
  return { yard, cleared, strip, trees, rocks, limits, valley, grid, clearings: [clearing], open,
    treeAt: (x, z) => (wood.get(square(x, z)) ?? []).find(tree => !tree.down) ?? null,
    widest: CANOPY * Math.max(1, ...trees.map(t => t.size)), // (how far the biggest pine's branches spread, woods.js)
    woods: { wood, stone, bare }, bareSquares: () => [...bare].map(k => k.split(',').map(Number)) };
}

export function landBlockers(plan) {
  const blockers = createBlockers(plan.limits);
  woodsSolids(plan).forEach(solid => blockers.add(solid));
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
function plantForest(scene, root, trees, ground) {
  const M = BABYLON.MeshBuilder, at = t => ({ x: t.x, y: ground(t.x, t.z), z: t.z, sx: t.size, turn: t.turn * 6.28 });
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

// Draws what stands on the land: the trees and rocks (on the map's ground, S397) and the log on the strip. The ground itself is
// the map's (kit/site/terrain-ground.js). Gives { root, light, fell(tree), smash(rock), update() }.
export function buildLand(scene, plan, map) {
  const root = modelRoot('farm-land', scene), M = BABYLON.MeshBuilder, ground = (x, z) => heightAt(map, x, z);
  const light = new BABYLON.HemisphericLight('sun', new BABYLON.Vector3(0.3, 1, 0.2), scene);
  light.intensity = 1.05;
  scene.clearColor = BABYLON.Color4.FromHexString(`${T.look.sky}ff`);
  drawLog(scene, root, plan.strip);
  const fell = plantForest(scene, root, plan.trees, ground);
  plan.trees.filter(tree => tree.down).forEach(fell);
  let rockMesh = null;
  if (plan.rocks.length) {
    rockMesh = M.CreatePolyhedron('rock', { type: 2, size: T.rocks.size }, scene);
    rockMesh.convertToFlatShadedMesh?.();
    many(place(rockMesh, root.material(T.look.rock), root), plan.rocks.map(r => ({ x: r.x, y: ground(r.x, r.z) + 9 * r.size * 0.75, z: r.z,
      sx: r.size, sy: r.size * 0.75, sz: r.size * (0.9 + (r.size - 1.5) / 3), turn: r.turn })), 'rock');
  }
  const smash = rock => { // (broken: it goes from the rocks drawn)
    rock.down = true;
    rockMesh?.thinInstanceSetMatrixAt(plan.rocks.indexOf(rock), BABYLON.Matrix.Scaling(0, 0, 0));
  };
  plan.rocks.filter(rock => rock.down).forEach(smash);
  return { root, light, fell, smash, update() {} };
}
