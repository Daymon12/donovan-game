// Tests wood on chicken planet (S222, S223, S230, S233): chopping a tree (src/kit/site/chop.js, the farm's trees in src/modes/farm/land.js),
// its 2 logs on the ground, carried one at a time or moved with the Force, a storage that opens like a crate with 10 white circles
// (src/kit/site/storage.js, the rules in src/core/storage.js), the first one free, then 50 logs from the planet's storages; and an empty
// crate for 5 logs (S231). Nothing on the planet builds them now (S617): the rules are the board's to ask.
import { run, assert, RULES, visit, touch, forceDrag, chop, logs, stock } from './helpers/farm-world.mjs';

const { storagesOf, choppedOf, logsIn, buildStorage, buildCrate } = await import('../src/core/storage.js');
const { looseOf } = await import('../src/core/home.js');
// A storage, then crates, built as the board will (src/core/storage.js), and drawn.
const storageAt = ({ s }, at) => { assert.ok(buildStorage(s.save, s.station, at)); s.storages.refresh(); };
const crateAt = ({ s }, at) => { const ok = buildCrate(s.save, s.station, at); s.cargo.refresh(); return ok; };

run({
  'tap a tree at the yard\'s edge: he walks over, chops it, it falls and 2 logs lie on the ground (S222)': () => {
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
  'a log carried to the storage goes in; opened, its white circles show it, and it comes back out (S230)': () => {
    const world = visit(), { s, save } = world;
    storageAt(world, { x: -150, z: -250 });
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
  'a log dropped on the storage with the Force goes in, and the one beside it it passed over with it (S233, S262)': () => {
    const world = visit(), { s } = world;
    storageAt(world, { x: -150, z: -250 });
    chop(world);
    forceDrag(world, logs(s)[0], { x: -150, z: -250 });
    assert.equal(logsIn(s.station), 2);
  },
  'a crate costs 5 logs: without them nothing is built, with them an empty crate stands there that opens onto 5 empty circles (S231)': () => {
    const world = visit(), { s } = world;
    stock(s, RULES.crateLogs - 1);
    assert.equal(crateAt(world, { x: -150, z: -250 }), false);
    assert.equal(looseOf(s.station).filter(c => !c.single).length, 0, 'nothing is built');
    storagesOf(s.station)[0].slots[0].count = RULES.crateLogs;
    assert.equal(crateAt(world, { x: -150, z: -250 }), true);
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
    crateAt(world, { x: -150, z: -250 });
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
  'with the floor full of loose crates a new crate is refused and costs nothing (S231, S111)': () => {
    const world = visit(), { s } = world;
    stock(s, RULES.crateLogs);
    for (let i = 0; i < RULES.looseAtFirst; i++) looseOf(s.station).push({ item: 'rock', count: 1, x: 200 + i * 40, z: 300 });
    s.cargo.refresh();
    assert.equal(crateAt(world, { x: -150, z: -250 }), false);
    assert.equal(looseOf(s.station).filter(c => !c.single).length, RULES.looseAtFirst);
    assert.equal(logsIn(s.station), RULES.crateLogs, 'nothing paid');
  },
  'an empty storage opens onto 10 empty circles (S230)': () => {
    const world = visit(), { s } = world;
    storageAt(world, { x: -150, z: -250 });
    touch(world, 'tap', s.storages.nodes()[0]);
    const circles = world.scene.nodes.filter(n => n.kind === 'crate-item');
    assert.equal(circles.length, RULES.storageSlots);
    assert.equal(circles.filter(n => n.occupied).length, 0);
  },
  'what he chopped and built stays on the planet after he goes home and comes back (S217)': () => {
    const world = visit(), { s, save, place } = world;
    storageAt(world, { x: -150, z: -250 });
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
