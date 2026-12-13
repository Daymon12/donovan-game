// The farm test world shared by the farm's wood and tools tests: visit() lands him at chicken planet's dock and walks him onto the
// yard; touch() puts a finger on a thing; forceDrag() moves one with the Force; chop() fells the tree at the yard's edge, his axe
// taken into his backpack first (he must have it, S237).
import { run, assert, newSave, lists, RULES, enter, fire, rigAboard } from './station-world.mjs';

export { run, assert, newSave, lists, RULES, enter, fire, rigAboard };
const { storagesOf } = await import('../../src/core/storage.js');
const { intoBackpack, hasTool, fromBench } = await import('../../src/core/tools.js');
const farm = (await import('../../src/modes/farm/index.js')).default;
const { cutShape, cutsOf, pointsIn, surfaceAt } = await import('../../src/kit/site/terrain.js');

export const steps = (place, n) => { for (let i = 0; i < n; i++) place.update(16); };
export function visit(save = rigAboard(newSave())) { // (he brings the jeep and the trailer in the hold)
  const scene = new BABYLON.Scene({}), place = farm.make(), kept = [], ui = document.createElement('div');
  const game = { lists, save, keep: () => kept.push(structuredClone(save)) };
  place.enter({ scene, canvas: {}, ui, game, cleanup: () => {} });
  place.parts.dropOnRelease = true; // (the tests of setting down let go to set down, as before the hologram's check, S477)
  steps(place, 3000); // (out of light speed and flying: he lands at the dock to walk about)
  const s = place.parts;
  for (let i = 0; i < 3000 && s.flight.state !== 'docked'; i++) {
    if (i % 30 === 0) s.flight.goTo(s.layout.get('ship'));
    place.update(16);
  }
  steps(place, 1500);
  if (s.aboard) s.climbInto(false);
  steps(place, 600);
  s.walker.stop();
  s.player.position.set(s.plan.yard.right - 120, 0, 0); // (down off the scaffold, on the yard near its right edge)
  steps(place, 10);
  const emblem = id => ui.children.find(c => c.className.split(' ').pop() === id); // (the Force's rotate and confirm buttons)
  // A tap on the right thumbstick (S387): turns what the Force holds. setDown: the finger that dragged it comes up, and it is set
  // down where it floats (buildings have no check mark, S390).
  const turn = () => { place.parts.forceStick.down(1000, 700); place.parts.forceStick.up(); };
  const setDown = () => place.parts.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
  return { scene, place, s, save, kept, ui, emblem, turn, setDown };
}
export const within = (m, n) => { for (let p = m; p; p = p.parent) if (p === n) return true; return false; };
// A finger on node (or a mesh named mesh) at point: type is tap, doubleTap or hold.
export function touch({ scene, place, s }, type, node, point = node.position, frames = 500) {
  const mesh = typeof node === 'string' ? scene.meshes.find(m => m.name === node) : scene.meshes.find(m => within(m, node));
  scene.pickResult = { hit: true, pickedMesh: mesh, pickedPoint: { x: point.x, y: point.y ?? 0, z: point.z } };
  s.actions.handle({ type, x: 5, y: 5 });
  steps(place, frames);
}
export function forceDrag(world, node, point) {
  const { scene, place, s } = world;
  touch(world, 'hold', node, node.getAbsolutePosition?.() ?? node.position, 30);
  for (const [dx, dz] of [[40, 30], [0, 0]]) {
    scene.pickResult = { hit: true, pickedMesh: scene.meshes.find(m => m.isGround), pickedPoint: { x: point.x + dx, y: 0, z: point.z + dz } };
    s.actions.handle({ type: 'holdMove', x: 5, y: 5 });
    steps(place, 120);
  }
  s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
  steps(place, 60);
}
// The tree nearest the middle of the yard's right edge, on the near side of the strip to the zombie area (S333): he can walk up to it
// from the yard, and back to the storages without the docked ship in his way (B59).
export function edgeTree(s) {
  const { yard } = s.plan;
  return s.plan.trees.filter(t => t.x > yard.right && t.z < s.plan.strip.front && t.z > yard.front)
    .sort((a, b) => Math.hypot(a.x - yard.right, a.z) - Math.hypot(b.x - yard.right, b.z))[0];
}
export const logs = s => s.cargo.nodes().filter(n => n.kind === 'loose-item' && n.item === 'log');
export function chop(world) {
  const { save, station } = world.s;
  if (!hasTool(save, 'axe')) assert.ok(fromBench(save, lists, 'axe', station) && intoBackpack(save, station), 'his axe');
  const tree = edgeTree(world.s);
  touch(world, 'tap', 'pine', { x: tree.x, y: 60, z: tree.z }, 900);
  return tree;
}
// A storage already built here holding n logs (the free one used up).
export function stock(s, n) {
  storagesOf(s.station).push({ x: -300, z: -300, turn: 0, slots: [{ item: 'log', count: n }] });
  s.station.freeStorageUsed = true;
  s.storages.refresh();
}
export const bench = (world, building) => {
  if (!world.s.workbench.open) touch(world, 'tap', world.s.workbench.node);
  return world.s.workbench.models().find(n => n.building === building);
};
// The middle of the nearest whole grid square of the map's ground in colour (tan, brown, green, water), from near outward, that no
// tree or rock stands on: tests ask the map where its colours are (S397) instead of knowing the old yard's layout.
export function squareOf(s, colour, near = { x: 0, z: 0 }) {
  const g = s.plan.grid, at = g.square(near.x, near.z), size = g.size;
  for (let r = 0; r < 60; r++) {
    for (let di = -r; di <= r; di++) {
      for (const dj of [-r, r].concat(Math.abs(di) === r ? [...Array(2 * r + 1).keys()].map(k => k - r) : [])) {
        const i = at.i + di, j = at.j + dj, m = g.middle(i, j);
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([a, b]) => ({ x: m.x + a * (size / 2 - 1), z: m.z + b * (size / 2 - 1) }));
        if ((colour === 'water' || g.paintable(i, j)) && corners.every(p => s.ground.colourAt(p) === colour)) return { ...m, i, j };
      }
    }
  }
  throw Error(`no ${colour} square near ${near.x}, ${near.z}`);
}
// The map's water point nearest from ({ x, z }): where the pail fills and the farmers fetch water (S397).
export function waterNear(s, from) {
  const m = s.ground.map;
  let best = null, far = Infinity;
  for (let p = 0; p < m.cols * m.rows; p++) {
    if (surfaceAt(m, p) !== 'water') continue;
    const x = m.x0 + (p % m.cols) * m.step, z = m.z0 + Math.floor(p / m.cols) * m.step, d = Math.hypot(x - from.x, z - from.z);
    if (d < far) [best, far] = [{ x, z }, d];
  }
  return best;
}
// The ground within half of at is dug down to tan, as a player makes room to build on grass (S402, G31): set up straight on the
// map's points (he may be flying), kept in the place's cuts and drawn.
export function dig(s, at, half = 120) {
  const { map } = s.ground, corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [at.x + a * half, at.z + b * half]);
  for (let k = 0; k < 2; k++) cutShape(map, corners, 'tan');
  s.station.cuts = cutsOf(map);
  s.ground.view.refresh(pointsIn(map, corners).map(p => [Math.round((map.x0 + (p % map.cols) * map.step) / s.ground.size),
    Math.round((map.z0 + Math.floor(p / map.cols) * map.step) / s.ground.size)]));
}
