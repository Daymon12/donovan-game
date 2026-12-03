// Tests wood on chicken planet (S222, S223, S230, S233, S234): chopping a tree with the axe (src/kit/site/chop.js, the farm's trees in
// src/modes/farm/land.js), its 2 logs on the ground, carried one at a time or moved with the Force, a storage that opens like a crate
// with 10 white circles (src/kit/site/storage.js, the rules in src/core/storage.js), and the dock's workbench with its little 3D
// printer, where the storage is built (src/kit/site/workbench.js): the first one free, then 50 logs from the planet's storages.
import { run, assert, newSave, lists, RULES, enter } from './helpers/station-world.mjs';

const farm = (await import('../src/modes/farm/index.js')).default;
const { storagesOf, choppedOf, logsIn } = await import('../src/core/storage.js');
const { looseOf } = await import('../src/core/home.js');

const steps = (place, n) => { for (let i = 0; i < n; i++) place.update(16); };
function visit(save = newSave()) {
  const scene = new BABYLON.Scene({}), place = farm.make(), kept = [];
  const game = { lists, save, keep: () => kept.push(structuredClone(save)) };
  place.enter({ scene, canvas: {}, game, cleanup: () => {} });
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
  return { scene, place, s, save, kept };
}
const within = (m, n) => { for (let p = m; p; p = p.parent) if (p === n) return true; return false; };
// A finger on node (or a mesh named mesh) at point: type is tap, doubleTap or hold.
function touch({ scene, place, s }, type, node, point = node.position, frames = 500) {
  const mesh = typeof node === 'string' ? scene.meshes.find(m => m.name === node) : scene.meshes.find(m => within(m, node));
  scene.pickResult = { hit: true, pickedMesh: mesh, pickedPoint: { x: point.x, y: point.y ?? 0, z: point.z } };
  s.actions.handle({ type, x: 5, y: 5 });
  steps(place, frames);
}
function forceDrag(world, node, point) {
  const { scene, place, s } = world;
  touch(world, 'hold', node, node.getAbsolutePosition?.() ?? node.position, 30);
  for (const [dx, dz] of [[40, 30], [0, 0]]) {
    scene.pickResult = { hit: true, pickedMesh: scene.meshes.find(m => m.name === 'yard'), pickedPoint: { x: point.x + dx, y: 0, z: point.z + dz } };
    s.actions.handle({ type: 'holdMove', x: 5, y: 5 });
    steps(place, 120);
  }
  s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
  steps(place, 60);
}
// The tree nearest the middle of the yard's right edge: he can walk up to it from the yard.
function edgeTree(s) {
  const { yard } = s.plan;
  return s.plan.trees.filter(t => t.x > yard.right && t.z < yard.back && t.z > yard.front)
    .sort((a, b) => Math.hypot(a.x - yard.right, a.z) - Math.hypot(b.x - yard.right, b.z))[0];
}
const logs = s => s.cargo.nodes().filter(n => n.kind === 'loose-item' && n.item === 'log');
function chop(world) {
  const tree = edgeTree(world.s);
  touch(world, 'tap', 'pine', { x: tree.x, y: 60, z: tree.z }, 900);
  return tree;
}
const workbenchBuild = (world, at) => {
  touch(world, 'tap', world.s.workbench.node);
  const model = world.s.workbench.models().find(n => n.building === 'storage');
  forceDrag(world, model, at);
  return model;
};

run({
  'the station’s dock has its workbench too, with nothing built yet (S234)': () => {
    const { s, scene, save } = enter();
    assert.equal(s.workbench.node.kind, 'workbench');
    assert.ok(scene.meshes.some(m => m.name === 'printer'));
    assert.equal(s.storages.nodes().length, 0);
    assert.equal(save.stations[0].storages, undefined);
  },
  'tap a tree at the yard\'s edge: he walks over, chops it with the axe, it falls and 2 logs lie on the ground (S222)': () => {
    const world = visit(), { s, save } = world;
    const tree = chop(world);
    assert.ok(choppedOf(s.station).includes(tree.key), 'chopped');
    assert.equal(tree.down, true);
    assert.equal(logs(s).length, RULES.logsPerTree);
    assert.equal(s.blockers.blocked(tree.x, tree.z), false, 'it no longer stands in the way');
    assert.equal(s.save.hands, null);
  },
  'a tap on a log picks it up, one at a time (S223)': () => {
    const world = visit(), { s, save } = world;
    chop(world);
    const [first, second] = logs(s);
    touch(world, 'tap', first);
    assert.deepEqual(s.save.hands, { item: 'log', count: 1, single: true });
    touch(world, 'tap', second);
    assert.equal(logs(s).length, 1, 'the second stays on the ground');
  },
  'with the Force a log moves across the yard (S233)': () => {
    const world = visit(), { s } = world;
    chop(world);
    forceDrag(world, logs(s)[0], { x: -250, z: -100 });
    assert.ok(looseOf(s.station).some(c => c.item === 'log' && c.x === -250 && c.z === -100));
  },
  'the dock\'s workbench shows the storage in colour, the first one free; dragged out, it is built there (S234, S230)': () => {
    const world = visit(), { s } = world;
    assert.equal(s.workbench.node.kind, 'workbench');
    assert.ok(world.scene.meshes.some(m => m.name === 'printer'), 'it has a little 3D printer');
    touch(world, 'tap', s.workbench.node);
    const model = s.workbench.models().find(n => n.building === 'storage');
    assert.equal(model.affordable, true);
    forceDrag(world, model, { x: -150, z: -250 });
    assert.equal(storagesOf(s.station).length, 1);
    assert.deepEqual([storagesOf(s.station)[0].x, storagesOf(s.station)[0].z], [-150, -250]);
    assert.equal(s.storages.nodes().length, 1);
    assert.equal(s.workbench.open, false, 'built: its spots close');
    touch(world, 'tap', s.workbench.node);
    assert.equal(s.workbench.models().find(n => n.building === 'storage').affordable, false, 'the next costs 50 logs: grey');
    forceDrag(world, s.workbench.models().find(n => n.building === 'storage'), { x: 100, z: -250 });
    assert.equal(storagesOf(s.station).length, 1, 'not enough logs: nothing is built');
  },
  'a log carried to the storage goes in; opened, its white circles show it, and it comes back out (S230)': () => {
    const world = visit(), { s, save } = world;
    workbenchBuild(world, { x: -150, z: -250 });
    chop(world);
    touch(world, 'tap', logs(s)[0]);
    const storage = s.storages.nodes()[0];
    touch(world, 'tap', storage);
    assert.equal(s.save.hands, null);
    assert.equal(logsIn(s.station), 1);
    touch(world, 'tap', storage);
    const circles = world.scene.nodes.filter(n => n.kind === 'crate-item');
    assert.equal(circles.length, RULES.storageSlots, 'double a crate\'s spots');
    assert.equal(circles.filter(n => n.occupied).length, 1);
    touch(world, 'doubleTap', circles.find(n => n.occupied));
    assert.deepEqual(s.save.hands, { item: 'log', count: 1, single: true });
    assert.equal(logsIn(s.station), 0);
  },
  'a log dropped on the storage with the Force goes in (S233)': () => {
    const world = visit(), { s } = world;
    workbenchBuild(world, { x: -150, z: -250 });
    chop(world);
    forceDrag(world, logs(s)[0], { x: -150, z: -250 });
    assert.equal(logsIn(s.station), 1);
  },
  'what he chopped and built stays on the planet after he goes home and comes back (S217)': () => {
    const world = visit(), { s, save, place } = world;
    workbenchBuild(world, { x: -150, z: -250 });
    const tree = chop(world);
    place.exit();
    const again = visit(save);
    assert.ok(choppedOf(again.s.station).includes(tree.key));
    assert.equal(again.s.plan.trees.find(t => t.key === tree.key).down, true);
    assert.equal(logs(again.s).length, RULES.logsPerTree);
    assert.equal(again.s.storages.nodes().length, 1);
    assert.equal(save.stations[0].storages, undefined, 'the station has none: buildings stay on their planet');
  },
});
