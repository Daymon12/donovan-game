// Tests his tools and backpack (S235-S241): the axe, shovel and pickaxe (models in src/kit/tools.js, the rules in src/core/tools.js)
// lie on every dock's workbench, one of each; he must have the axe to chop; a long press on him opens his backpack's 5 rings
// (src/kit/site/backpack.js), for tools only; a tap on him drops what he holds (a tool into the backpack while it has room); a tool
// set down stays where it was left, and any bench calls it back, taking it from wherever it lay.
import { run, assert, newSave, lists, RULES, enter, visit, touch, chop, edgeTree, logs, steps, within, forceDrag } from './helpers/farm-world.mjs';

const { backpackOf, hasTool, onBench, fromBench, intoBackpack, outOfBackpack, dropHeld } = await import('../src/core/tools.js');
const { looseOf, ontoSpot, intoShip, putBoxItem, canPutBoxItem } = await import('../src/core/home.js');
const { buildStorage, intoStorage, choppedOf } = await import('../src/core/storage.js');
const { packTrailer, trailerOf } = await import('../src/core/trailer.js');

const benchTool = (s, id) => s.workbench.tools().find(n => n.tool === id);
const rings = scene => scene.nodes.filter(n => n.kind === 'backpack-ring');
const AXE = { item: 'axe', count: 1, single: true, tool: true };

run({
  'a new save: the axe, shovel, pickaxe and fence tool lie on the workbench and his backpack is empty (S237, S248)': () => {
    const { s, save } = enter();
    assert.deepEqual(onBench(save, lists), ['axe', 'shovel', 'pickaxe', 'fence-tool']);
    assert.deepEqual(s.workbench.tools().map(n => n.tool), ['axe', 'shovel', 'pickaxe', 'fence-tool']);
    assert.deepEqual(backpackOf(save), Array(RULES.backpackRings).fill(null));
  },
  'without the axe a tap on a tree shakes him and nothing is chopped (S237)': () => {
    const world = visit(), { s } = world, tree = edgeTree(s);
    touch(world, 'tap', 'pine', { x: tree.x, y: 60, z: tree.z }, 900);
    assert.equal(choppedOf(s.station).length, 0);
  },
  'tap the axe on the bench: he walks over and holds it; tap him: it goes into his backpack, and the bench no longer shows it (S237, S235)': () => {
    const world = visit(), { s } = world;
    touch(world, 'tap', benchTool(s, 'axe'));
    assert.deepEqual(s.save.hands, AXE);
    touch(world, 'tap', s.player);
    assert.equal(s.save.hands, null);
    assert.equal(backpackOf(s.save)[0], 'axe');
    assert.deepEqual(s.workbench.tools().map(n => n.tool), ['shovel', 'pickaxe', 'fence-tool']);
  },
  'long press on him: 5 white rings round him; a tool goes into a ring and comes back out; a log does not (S236)': () => {
    const world = visit(), { s, scene } = world;
    touch(world, 'tap', benchTool(s, 'shovel'));
    touch(world, 'hold', s.player, s.player.position, 30);
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    assert.equal(rings(scene).length, RULES.backpackRings);
    assert.equal(s.player.position.y, 0, 'no jetpack');
    touch(world, 'tap', rings(scene)[2], rings(scene)[2].position, 30);
    assert.equal(backpackOf(s.save)[2], 'shovel');
    assert.equal(rings(scene)[2].occupied, true);
    touch(world, 'tap', rings(scene)[2], rings(scene)[2].position, 30);
    assert.equal(s.save.hands?.item, 'shovel');
    assert.equal(backpackOf(s.save)[2], null);
    touch(world, 'hold', s.player, s.player.position, 30);
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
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
  'a tool lifted out of a ring with the Force lies on the ground where it was let go, and a tap picks it up (S238)': () => {
    const world = visit(), { s, scene } = world;
    assert.ok(fromBench(s.save, lists, 'pickaxe', s.station) && intoBackpack(s.save, s.station, 1));
    touch(world, 'hold', s.player, s.player.position, 30);
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    const ring = rings(scene)[1], to = { x: -250, z: -100 };
    forceDrag(world, ring, to);
    assert.ok(looseOf(s.station).some(c => c.item === 'pickaxe' && c.x === to.x && c.z === to.z), 'on the ground');
    assert.equal(hasTool(s.save, 'pickaxe'), false);
    touch(world, 'tap', s.cargo.nodes().find(n => n.item === 'pickaxe'));
    assert.deepEqual(s.save.hands, { ...AXE, item: 'pickaxe' });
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
    touch({ ...home, place: home.place }, 'tap', benchTool(home.s, 'axe'));
    assert.deepEqual(home.save.hands, AXE);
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
  'a tool is never cargo: not into the ship, a floor spot, a storage or a crate; dropped with room in the backpack it goes there (S236, S235)': () => {
    const save = newSave(), home = save.stations[0];
    assert.ok(fromBench(save, lists, 'axe', home));
    save.ship.slots[0] = null;
    assert.equal(intoShip(save, lists, home) || ontoSpot(save, 0, home), false);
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
