// Tests wood on chicken planet (S222, S223, S230, S233, S234): chopping a tree with the axe (src/kit/site/chop.js, the farm's trees in
// src/modes/farm/land.js), its 2 logs on the ground, carried one at a time or moved with the Force, a storage that opens like a crate
// with 10 white circles (src/kit/site/storage.js, the rules in src/core/storage.js), and the dock's workbench with its little 3D
// printer, where the storage is built (src/kit/site/workbench.js): the first one free, then 50 logs from the planet's storages; an
// empty crate for 5 logs (S231) and a fence section for 1 (S229, src/kit/site/fences.js), side by side on its spots.
import { run, assert, newSave, lists, RULES, enter } from './helpers/station-world.mjs';
import { TUNING } from '../src/kit/site/tuning.js';

const farm = (await import('../src/modes/farm/index.js')).default;
const { storagesOf, choppedOf, logsIn, fencesOf } = await import('../src/core/storage.js');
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
// A storage already built here holding n logs (the free one used up).
function stock(s, n) {
  storagesOf(s.station).push({ x: -300, z: -300, turn: 0, slots: [{ item: 'log', count: n }] });
  s.station.freeStorageUsed = true;
  s.storages.refresh();
}
const bench = (world, building) => {
  if (!world.s.workbench.open) touch(world, 'tap', world.s.workbench.node);
  return world.s.workbench.models().find(n => n.building === building);
};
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
  'the workbench shows the storage, the crate and the fence section side by side on its spots (S234, S231, S229)': () => {
    const world = visit(), { s } = world;
    touch(world, 'tap', s.workbench.node);
    const pads = s.workbench.models();
    assert.deepEqual(pads.map(n => n.building), ['storage', 'crate', 'fence']);
    const gaps = [0, 1].map(i => Math.hypot(pads[i + 1].position.x - pads[i].position.x, pads[i + 1].position.z - pads[i].position.z));
    gaps.forEach(g => assert.ok(Math.abs(g - TUNING.workbench.gap) < 0.01, `a gap apart: ${g}`));
    const bn = s.workbench.node.position, d = pads.map(n => Math.hypot(n.position.x - bn.x, n.position.z - bn.z));
    assert.ok(Math.abs(d[0] - d[2]) < 0.01 && d[1] < d[0], 'in a row in front of the bench, the crate in the middle');
  },
  'a crate costs 5 logs: grey without them, in colour with them, and dragged out an empty crate stands there that opens onto 5 empty circles (S231)': () => {
    const world = visit(), { s } = world;
    stock(s, RULES.crateLogs - 1);
    assert.equal(bench(world, 'crate').affordable, false, 'grey');
    forceDrag(world, bench(world, 'crate'), { x: -150, z: -250 });
    assert.equal(looseOf(s.station).filter(c => !c.single).length, 0, 'grey: nothing is built');
    storagesOf(s.station)[0].slots[0].count = RULES.crateLogs;
    touch(world, 'tap', s.workbench.node);
    if (!s.workbench.open) touch(world, 'tap', s.workbench.node);
    assert.equal(bench(world, 'crate').affordable, true, 'in colour');
    forceDrag(world, bench(world, 'crate'), { x: -150, z: -250 });
    const crate = looseOf(s.station).find(c => !c.single);
    assert.deepEqual(crate, { item: null, count: 0, made: true, x: -150, z: -250 });
    assert.equal(logsIn(s.station), 0, 'paid from the storage');
    const node = s.cargo.nodes().find(n => n.kind === 'crate' && n.loose !== undefined);
    touch(world, 'tap', node);
    const circles = world.scene.nodes.filter(n => n.kind === 'crate-item');
    assert.equal(circles.length, 5);
    assert.equal(circles.filter(n => n.occupied).length, 0, 'empty');
  },
  'a log carried to an empty crate’s circle goes in; taken back out, the crate stays, empty (S231)': () => {
    const world = visit(), { s } = world;
    stock(s, RULES.crateLogs);
    forceDrag(world, bench(world, 'crate'), { x: -150, z: -250 });
    chop(world);
    touch(world, 'tap', logs(s)[0]);
    touch(world, 'tap', s.cargo.nodes().find(n => n.kind === 'crate' && n.loose !== undefined));
    touch(world, 'tap', world.scene.nodes.find(n => n.kind === 'crate-item'));
    assert.equal(s.save.hands, null);
    assert.deepEqual(looseOf(s.station).find(c => c.made), { item: 'log', count: 1, made: true, x: -150, z: -250 });
    touch(world, 'doubleTap', world.scene.nodes.find(n => n.kind === 'crate-item' && n.occupied));
    assert.deepEqual(s.save.hands, { item: 'log', count: 1, single: true });
    assert.deepEqual(looseOf(s.station).find(c => c.made), { item: null, count: 0, made: true, x: -150, z: -250 });
  },
  'with the floor full of loose crates a new crate is refused with a shake and costs nothing (S231, S111)': () => {
    const world = visit(), { s } = world;
    stock(s, RULES.crateLogs);
    for (let i = 0; i < RULES.looseAtFirst; i++) looseOf(s.station).push({ item: 'rock', count: 1, x: 200 + i * 40, z: 300 });
    s.cargo.refresh();
    forceDrag(world, bench(world, 'crate'), { x: -150, z: -250 });
    assert.equal(looseOf(s.station).filter(c => !c.single).length, RULES.looseAtFirst);
    assert.equal(logsIn(s.station), RULES.crateLogs, 'nothing paid');
  },
  'a fence section costs 1 log and stands where it is dragged out, anywhere clear (S229)': () => {
    const world = visit(), { s, scene } = world;
    stock(s, RULES.fenceLogs);
    assert.equal(bench(world, 'fence').affordable, true);
    forceDrag(world, bench(world, 'fence'), { x: -150, z: -250 });
    assert.equal(fencesOf(s.station).length, 1);
    assert.deepEqual([fencesOf(s.station)[0].x, fencesOf(s.station)[0].z], [-150, -250]);
    assert.equal(logsIn(s.station), 0);
    assert.equal(s.fences.nodes().length, 1);
    assert.ok(scene.meshes.some(m => m.name === 'fence-rail'));
    assert.equal(s.blockers.blocked(-150, -250), true, 'he walks round it');
  },
  'an empty storage opens onto 10 empty circles (S230)': () => {
    const world = visit(), { s } = world;
    workbenchBuild(world, { x: -150, z: -250 });
    touch(world, 'tap', s.storages.nodes()[0]);
    const circles = world.scene.nodes.filter(n => n.kind === 'crate-item');
    assert.equal(circles.length, RULES.storageSlots);
    assert.equal(circles.filter(n => n.occupied).length, 0);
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
