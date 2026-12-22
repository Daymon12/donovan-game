// Tests his backpack on chicken planet (src/kit/site/backpack.js, src/core/backpack.js, S236, S479) and that he needs no tools (S616): from
// the start he chops, breaks rock and cuts hay with empty hands; a tap on him opens five white rings, for capsules only, or sets down
// what he holds.
import { run, assert, RULES, visit, touch, chop, edgeTree, logs, steps } from './helpers/farm-world.mjs';

const { backpackOf } = await import('../src/core/backpack.js');
const { toolOf } = await import('../src/kit/controls/areas.js');
const { looseOf } = await import('../src/core/home.js');
const { choppedOf } = await import('../src/core/storage.js');
const rings = scene => scene.nodes.filter(n => n.kind === 'backpack-ring');
const openPack = world => {
  touch(world, 'tap', world.s.player, world.s.player.position, 30); // (a tap on him opens it, S364)
  world.s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
};

run({
  'a new player chops a tree with nothing in his backpack and no tool drawn (S616)': () => {
    const world = visit(), { s, scene } = world, tree = edgeTree(s);
    assert.deepEqual(backpackOf(s.save), Array(RULES.backpackRings).fill(null));
    touch(world, 'tap', 'pine', { x: tree.x, y: 60, z: tree.z }, 0);
    const working = new Set();
    for (let i = 0; i < 900; i++) {
      world.place.update(16);
      if (s.chop.working) working.add(s.chop.working);
    }
    assert.deepEqual([...working], ['tree'], 'it says what he is working on, for the animation to show');
    assert.ok(choppedOf(s.station).includes(tree.key));
    assert.ok(!scene.nodes.some(n => /^tool-/.test(n.name)), 'no tool is drawn');
    assert.equal(s.save.hands, null);
  },
  'with his hands full he shakes and chops nothing': () => {
    const world = visit(), { s } = world, tree = edgeTree(s);
    s.save.hands = { item: 'rock', count: 1, single: true };
    touch(world, 'tap', 'pine', { x: tree.x, y: 60, z: tree.z }, 900);
    assert.equal(choppedOf(s.station).length, 0);
  },
  'the backpack shuts when he gets into the jeep, and a tap on him while he drives does not open it (S257, S364)': () => {
    const world = visit(), { s, scene } = world;
    openPack(world);
    assert.equal(rings(scene).length, RULES.backpackRings);
    touch(world, 'tap', s.jeepKit.jeep);
    assert.equal(s.jeepKit.driving, true, 'he is in');
    assert.equal(rings(scene).length, 0, 'shut');
    openPack(world);
    assert.equal(rings(scene).length, 0, 'it stays shut while he drives');
  },
  'holding something, a tap on him sets it down and the backpack stays shut; empty-handed, the next tap opens it (S364)': () => {
    const world = visit(), { s, scene } = world;
    s.save.hands = { item: 'rock', count: 1 };
    touch(world, 'tap', s.player, s.player.position, 30);
    assert.equal(s.save.hands, null, 'he set the rock down');
    assert.equal(rings(scene).length, 0, 'the backpack did not open');
    touch(world, 'tap', s.player, s.player.position, 30);
    assert.equal(rings(scene).length, RULES.backpackRings, 'with empty hands it opens');
    assert.equal(s.player.position.y, 0, 'no jetpack');
  },
  'a ring with a capsule shows it; a tap lifts it and cancel puts it back; another tap on him shuts the rings (S236, S479)': () => {
    const world = visit(), { s, scene } = world;
    backpackOf(s.save)[0] = { item: 'capsule', count: 1, single: true, holds: { kind: 'item', item: 'log', count: 1 } };
    openPack(world);
    assert.deepEqual(rings(scene).map(r => !!r.occupied), [true, false, false, false, false]);
    touch(world, 'tap', rings(scene)[0], rings(scene)[0].position, 30);
    assert.ok(s.force.active && s.save.hands?.item === 'capsule', 'tap lifts capsule immediately');
    assert.ok(s.force.cancel(), 'cancel puts it back in the backpack');
    assert.ok(backpackOf(s.save)[0], 'back in the backpack');
    openPack(world);
    assert.equal(rings(scene).length, 0);
    steps(world.place, 2);
  },
  'tap him while he carries a log: it lies at his feet (S235)': () => {
    const world = visit(), { s } = world;
    chop(world);
    touch(world, 'tap', logs(s)[0]);
    touch(world, 'tap', s.player);
    assert.equal(s.save.hands, null);
    const p = s.player.position;
    assert.ok(looseOf(s.station).some(c => c.item === 'log' && Math.hypot(c.x - p.x, c.z - p.z) < 40));
  },
  'the backpack stays open while he holds still, and closes the second he moves': () => {
    const world = visit(), { s, scene } = world;
    openPack(world);
    assert.equal(rings(scene).length, RULES.backpackRings, 'open while still');
    steps(world.place, 10);
    assert.equal(rings(scene).length, RULES.backpackRings, 'still open while holding still');
    s.player.position.x += 5;
    steps(world.place, 1);
    assert.equal(rings(scene).length, 0, 'closed the second he moved');
  },
  'clicking him opens his backpack and switches the UI tool to backpack': () => {
    const world = visit(), { s, scene } = world;
    assert.notEqual(toolOf(s.save), 'backpack', 'starts on another tool');
    openPack(world);
    assert.equal(rings(scene).length, RULES.backpackRings, 'backpack rings open');
    assert.equal(toolOf(s.save), 'backpack', 'UI switches to backpack tool');
  },
});
