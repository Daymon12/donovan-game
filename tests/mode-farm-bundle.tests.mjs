// Tests the Force's bundle on chicken planet (S262, src/core/bundle.js, with src/kit/site/lift.js and the pile in src/kit/site/cargo.js):
// a log or rock lifted with the Force gathers the loose ones of its kind it is dragged over, up to RULES.bundleMax, never mixed;
// it costs the Force its pieces' weight (at level 1; at the top level nothing, S264); let go on a storage what fits goes in and the
// rest stays up and shakes; on the ground, or out of Force, the pieces lie where it was; into the ship it goes as one.
import { run, assert, RULES, visit, touch, steps } from './helpers/farm-world.mjs';

const { looseOf } = await import('../src/core/home.js');
const { storagesOf, logsIn } = await import('../src/core/storage.js');
const { gather, scatter, bundleWeight } = await import('../src/core/bundle.js');

// A clear stretch of the yard, away from the ship and the parking squares.
const yard = s => ({ x: s.plan.yard.left + 90, z: s.plan.yard.back - 200 });
// n pieces of item lying in a row from at, gap apart along x.
function lay(s, item, n, at, gap = 40) {
  for (let k = 0; k < n; k++) looseOf(s.station).push({ item, count: 1, single: true, x: at.x + k * gap, z: at.z });
  s.cargo.refresh();
}
const pieceAt = (s, at) => s.cargo.nodes().find(n => n.kind === 'loose-item' && Math.hypot(n.position.x - at.x, n.position.z - at.z) < 1);
function slide(world, point, frames = 150) {
  world.scene.pickResult = { hit: true, pickedMesh: world.scene.meshes.find(m => m.isGround), pickedPoint: { x: point.x, y: 0, z: point.z } };
  world.s.actions.handle({ type: 'holdMove', x: 5, y: 5 });
  steps(world.place, frames);
}
const letGo = world => { world.s.actions.handle({ type: 'holdEnd', x: 5, y: 5 }); steps(world.place, 60); };
// He lifts the first log of a row of n and drags it along the row: the bundle he ends up holding.
function sweep(world, n, item = 'log') {
  const { s } = world, at = yard(s);
  lay(s, item, n, at);
  touch(world, 'hold', pieceAt(s, at), at, 30);
  for (let k = 0; k <= n; k++) slide(world, { x: at.x + k * 40, z: at.z }, 80);
  return at;
}

run({
  'a log lifted with the Force and dragged over others takes them in: they float together as one bundle (S262)': () => {
    const world = visit(), { s } = world, at = sweep(world, 5);
    assert.equal(s.force.active, true);
    assert.deepEqual(s.save.hands, { item: 'log', count: 5, single: true });
    assert.equal(looseOf(s.station).filter(c => c.item === 'log' && Math.abs(c.z - at.z) < 1).length, 0, 'none left on the ground');
    const held = s.cargo.nodes().find(n => n.kind === 'held');
    assert.equal(held.pile.length, 4, 'one log and four heaped round it');
  },
  'a bundle takes no more than bundleMax, and never another kind (S262)': () => {
    const world = visit(), { s } = world, at = yard(s);
    lay(s, 'rock', 2, { x: at.x + 20, z: at.z + 20 });
    sweep(world, RULES.bundleMax + 3);
    assert.equal(s.save.hands.count, RULES.bundleMax);
    assert.equal(looseOf(s.station).filter(c => c.item === 'rock').length, 2, 'the rocks stay where they were');
  },
  'let go on the ground, the bundle’s logs lie there side by side (S262)': () => {
    const world = visit(), { s } = world, at = sweep(world, 4), to = { x: at.x + 100, z: at.z - 150 };
    slide(world, to, 200);
    letGo(world);
    assert.equal(s.force.active, false);
    assert.equal(s.save.hands, null);
    const logs = looseOf(s.station).filter(c => c.item === 'log');
    assert.equal(logs.length, 4);
    assert.ok(logs.every(c => Math.hypot(c.x - to.x, c.z - to.z) < 60), 'where it was let go');
    assert.equal(new Set(logs.map(c => `${Math.round(c.x)},${Math.round(c.z)}`)).size, 4, 'never on top of each other');
  },
  'let go on a storage, what fits goes in and the rest stays up and shakes (S262)': () => {
    const world = visit(), { s } = world, at = yard(s);
    storagesOf(s.station).push({ x: at.x + 120, z: at.z - 220, turn: 0, slots: [{ item: 'log', count: RULES.storageSlots - 2 }] });
    s.station.freeStorageUsed = true;
    s.storages.refresh();
    sweep(world, 5);
    world.scene.pickResult = { hit: true, pickedMesh: world.scene.meshes.find(m => m.isGround), pickedPoint: { x: at.x + 120, y: 0, z: at.z - 220 } };
    s.actions.handle({ type: 'holdMove', x: 5, y: 5 });
    steps(world.place, 200);
    letGo(world);
    assert.equal(logsIn(s.station), RULES.storageSlots, 'the storage is full');
    assert.deepEqual(s.save.hands, { item: 'log', count: 3, single: true }, 'the rest are still held');
    assert.equal(s.force.active, true, 'up in the Force');
    assert.equal(s.cargo.nodes().find(n => n.kind === 'held').pile.length, 2);
  },
  'out of Force, the whole bundle drops where it is; the more it holds the faster the bar runs down (S262, S264)': () => {
    const world = visit(), { s } = world;
    s.save.forceLevel = 1;
    sweep(world, 1);
    const one = s.force.power;
    letGo(world);
    s.force.power = 1;
    const at = sweep(world, 8);
    const used = 1 - s.force.power;
    assert.ok(used > (1 - one) * 3, 'eight logs cost much more than one');
    steps(world.place, Math.ceil(RULES.forceSeconds * 1000 / (8 * RULES.forceWeights.small) / 16) + 30);
    assert.equal(s.force.active, false, 'out of Force');
    assert.equal(s.save.hands, null);
    assert.equal(looseOf(s.station).filter(c => c.item === 'log').length, 9, 'all eight dropped, and the first one too');
    assert.ok(looseOf(s.station).filter(c => Math.hypot(c.x - (at.x + 320), c.z - at.z) < 120).length >= 8, 'where the bundle was');
  },
  'core: gather, scatter and the weight, used by the Force (S262)': () => {
    const world = visit(), { s } = world, save = s.save, here = s.station;
    save.hands = { item: 'rock', count: 1, single: true };
    looseOf(here).push({ item: 'rock', count: 1, single: true, x: 0, z: 0 }, { item: 'log', count: 1, single: true, x: 0, z: 0 });
    assert.equal(gather(save, here, { x: 5, z: 0 }, 10), 1);
    assert.equal(save.hands.count, 2);
    assert.equal(bundleWeight(save), 2 * RULES.forceWeights.small);
    assert.ok(scatter(save, here, { x: 100, z: 100 }, 10));
    assert.equal(looseOf(here).filter(c => c.item === 'rock').length, 2);
    save.hands = { item: 'capsule', count: 1, single: true, holds: { kind: 'item', item: 'log', count: 1 } };
    assert.equal(gather(save, here, { x: 0, z: 0 }, 10), 0, 'a capsule is no bundle');
  },
});
