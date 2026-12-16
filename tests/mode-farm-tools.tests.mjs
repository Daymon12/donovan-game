// Tests his tools and backpack (S235-S241): the axe, shovel and pickaxe (models in src/kit/tools.js, the rules in src/core/tools.js)
// lie on every dock's workbench, one of each; he must have the axe to chop; a long press on him opens his backpack's 5 rings
// (src/kit/site/backpack.js), for tools only; a tap on him drops what he holds (a tool into the backpack while it has room); a tool
// set down stays where it was left, and any bench calls it back, taking it from wherever it lay.
import { run, assert, newSave, lists, RULES, enter, visit, touch, chop, edgeTree, logs, steps, within, forceDrag } from './helpers/farm-world.mjs';

const { backpackOf, hasTool, onBench, fromBench, intoBackpack, outOfBackpack, dropHeld } = await import('../src/core/tools.js');
const { looseOf, intoShip, putBoxItem, canPutBoxItem } = await import('../src/core/home.js');
const { buildStorage, intoStorage, choppedOf } = await import('../src/core/storage.js');
const { packTrailer, trailerOf } = await import('../src/core/trailer.js');

// The bench's box opened (S251): the tools he does not have lie on the ground beside it.
const benchTool = (world, id) => {
  if (!world.s.workbench.open) touch(world, 'tap', world.s.workbench.node);
  return world.s.workbench.tools().find(n => n.tool === id);
};
const rings = scene => scene.nodes.filter(n => n.kind === 'backpack-ring');
const AXE = { item: 'axe', count: 1, single: true, tool: true };
const openPack = world => {
  touch(world, 'tap', world.s.player, world.s.player.position, 30); // (a tap on him opens it, S364)
  world.s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
};

run({
  'a new save: the axe, shovel, pickaxe and fence tool are at the workbench and his backpack is empty (S237, S248)': () => {
    const { save } = enter();
    assert.deepEqual(onBench(save, lists), ['axe', 'shovel', 'pickaxe', 'fence-tool']);
    assert.deepEqual(backpackOf(save), Array(RULES.backpackRings).fill(null));
  },
  'tap the bench: the four tools lie on the ground beside it in a row; tap it again: they are gone (S251)': () => {
    const world = visit(), { s } = world;
    assert.equal(s.workbench.tools().length, 0, 'shut: none');
    touch(world, 'tap', s.workbench.node);
    const tools = s.workbench.tools(), bench = s.workbench.node.position;
    assert.deepEqual(tools.map(n => n.tool), ['axe', 'shovel', 'pickaxe', 'fence-tool']);
    assert.ok(tools.every(n => n.parent?.ring && n.parent.position.y < 5), 'each lying on the ground in its own white circle (S256)');
    const at = tools.map(n => n.parent.position);
    assert.ok(at.every(p => Math.hypot(p.x - bench.x, p.z - bench.z) < 260), 'beside the bench');
    const gaps = at.slice(1).map((p, i) => Math.hypot(p.x - at[i].x, p.z - at[i].z));
    assert.ok(gaps.every(g => g > 30), 'side by side, the circles apart');
    touch(world, 'tap', s.workbench.node);
    assert.equal(s.workbench.tools().length, 0);
  },
  'without the axe a tap on a tree shakes him and nothing is chopped (S237)': () => {
    const world = visit(), { s } = world, tree = edgeTree(s);
    touch(world, 'tap', 'pine', { x: tree.x, y: 60, z: tree.z }, 900);
    assert.equal(choppedOf(s.station).length, 0);
  },
  'tap the axe beside the bench: he walks over and it goes straight into his backpack, his hands stay empty (S252)': () => {
    const world = visit(), { s } = world;
    touch(world, 'tap', benchTool(world, 'axe'));
    assert.equal(s.save.hands, null);
    assert.equal(backpackOf(s.save)[0], 'axe');
    assert.deepEqual(s.workbench.tools().map(n => n.tool), ['shovel', 'pickaxe', 'fence-tool']);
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
  },
  'with every ring full a tool beside the bench shakes and stays there; he cannot use it (S252)': () => {
    const world = visit(), { s } = world;
    s.save.backpack = ['shovel', 'pickaxe', 'fence-tool', 'spare', 'spare']; // (more tools than rings: later ones)
    const axe = benchTool(world, 'axe');
    touch(world, 'tap', axe);
    assert.equal(hasTool(s.save, 'axe'), false);
    assert.equal(s.save.hands, null);
    assert.ok(s.workbench.tools().some(n => n.tool === 'axe'), 'it stays beside the bench');
    const tree = edgeTree(s);
    touch(world, 'tap', 'pine', { x: tree.x, y: 60, z: tree.z }, 900);
    assert.equal(choppedOf(s.station).length, 0, 'no axe, no chopping');
  },
  'a tap on him: 5 white rings round him with his tools; a tap on the axe shakes it, it has no layer (S236, S254, S364)': () => {
    const world = visit(), { s, scene } = world;
    touch(world, 'tap', benchTool(world, 'axe'));
    openPack(world);
    assert.equal(rings(scene).length, RULES.backpackRings);
    assert.equal(s.player.position.y, 0, 'no jetpack');
    assert.equal(rings(scene)[0].occupied, true);
    touch(world, 'tap', rings(scene)[0], rings(scene)[0].position, 30);
    assert.equal(backpackOf(s.save)[0], 'axe', 'still in the backpack');
    assert.equal(s.save.hands, null, 'never in his hands');
    openPack(world);
    assert.equal(rings(scene).length, 0, 'a second long press shuts it');
    const save = newSave(), home = save.stations[0];
    save.hands = { item: 'log', count: 1, single: true };
    assert.equal(intoBackpack(save, home), false, 'only tools');
  },
  'with the axe in his backpack he chops, and the axe swings in his hand while he does (S237, S241)': () => {
    const world = visit(), { s, scene } = world, tree = edgeTree(s);
    assert.ok(fromBench(s.save, lists, 'axe', s.station) && intoBackpack(s.save, s.station));
    touch(world, 'tap', 'pine', { x: tree.x, y: 60, z: tree.z }, 0);
    let swung = new Set(), held = false;
    for (let i = 0; i < 900; i++) {
      world.place.update(16);
      if (s.chop.chopping) {
        held ||= scene.nodes.some(n => n.name === 'tool-axe' && within(n, s.player));
        swung.add(Math.round(s.player.arms[1].rotation.x * 10));
      }
    }
    assert.ok(choppedOf(s.station).includes(tree.key));
    assert.ok(held, 'the axe is in his hand');
    assert.ok(swung.size > 3, 'his arm swings it');
    assert.equal(s.save.hands, null);
    assert.equal(backpackOf(s.save)[0], 'axe', 'and it goes back in his backpack');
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
  'a tool lifted out of a ring with the Force lies on the ground where it was let go, and a tap puts it back in his backpack (S238, S252)': () => {
    const world = visit(), { s, scene } = world;
    assert.ok(fromBench(s.save, lists, 'pickaxe', s.station) && intoBackpack(s.save, s.station, 1));
    touch(world, 'tap', s.player, s.player.position, 30); // (a tap on him opens his backpack, S364)
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    const ring = rings(scene)[1], to = { x: -250, z: -100 };
    forceDrag(world, ring, to);
    assert.ok(looseOf(s.station).some(c => c.item === 'pickaxe' && c.x === to.x && c.z === to.z), 'on the ground');
    assert.equal(hasTool(s.save, 'pickaxe'), false);
    touch(world, 'tap', s.cargo.nodes().find(n => n.item === 'pickaxe'));
    assert.equal(s.save.hands, null);
    assert.ok(backpackOf(s.save).includes('pickaxe'));
    assert.equal(looseOf(s.station).some(c => c.item === 'pickaxe'), false, 'gone off the ground');
  },
  'a tool left on chicken planet stays there; the station’s bench calls it back, and it is gone from the planet (S238, S239)': () => {
    const world = visit(), { s, save, place } = world;
    assert.ok(fromBench(s.save, lists, 'axe', s.station));
    looseOf(s.station).push({ ...s.save.hands, x: -100, z: -200 });
    s.save.hands = null;
    place.exit();
    const again = visit(save);
    assert.ok(looseOf(again.s.station).some(c => c.item === 'axe'), 'it stays where he left it');
    again.place.exit();
    assert.deepEqual(onBench(save, lists), ['axe', 'shovel', 'pickaxe', 'fence-tool'], 'every bench still shows it');
    const home = enter(save);
    touch(home, 'tap', benchTool(home, 'axe'));
    assert.ok(backpackOf(home.save).includes('axe'));
    assert.equal(Object.values(save.sites).some(site => site.floor?.loose?.some(c => c.item === 'axe')), false, 'gone from the planet');
  },
  'a tool goes in the trailer, and calling it back at a bench takes it out (S238, S239)': () => {
    const save = newSave(), home = save.stations[0];
    assert.ok(fromBench(save, lists, 'shovel', home));
    assert.ok(packTrailer(save, home));
    assert.ok(trailerOf(save, home).slots.some(b => b?.item === 'shovel'));
    assert.ok(fromBench(save, lists, 'shovel', home));
    assert.equal(trailerOf(save, home).slots.some(b => b?.item === 'shovel'), false);
  },
  'a tool is never cargo: not into the ship, a storage or a crate; dropped with room in the backpack it goes there (S236, S235)': () => {
    const save = newSave(), home = save.stations[0];
    assert.ok(fromBench(save, lists, 'axe', home));
    save.ship.slots[0] = null;
    assert.equal(intoShip(save, lists, home), false);
    buildStorage(save, home, { x: 0, z: 0 });
    assert.equal(intoStorage(save, home, 0), false);
    const crate = { item: null, count: 0, made: true, x: 9, z: 9 };
    looseOf(home).push(crate);
    assert.equal(canPutBoxItem(save, lists, { box: crate, slots: looseOf(home), index: 0, loose: true }, home), false);
    assert.equal(putBoxItem(save, lists, { box: crate, slots: looseOf(home), index: 0, loose: true }, home), false);
    assert.equal(fromBench(save, lists, 'shovel', home), false, 'his hands are full');
    assert.equal(dropHeld(save, { x: 5, z: 5 }, home), 'backpack');
    assert.equal(outOfBackpack(save, 0, home), true);
    assert.deepEqual(save.hands, AXE);
  },
});
