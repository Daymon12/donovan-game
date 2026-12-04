// Tests painting the ground and breaking rock on chicken planet (S242-S246): the land is squares (src/modes/farm/land.js gives the
// grid), each grey, dark brown, tan or green (src/kit/site/ground.js draws the painted ones, src/core/ground.js keeps them); a double
// tap on the shovel in his backpack changes its tip's colour, and the shovel lifted with the Force paints every square it passes over,
// never under a tree; the fence tool lifted the same way lays a fence on each edge where two colours meet (src/kit/site/fences.js),
// metal where it touches grey (5 rocks) and wood otherwise (a log); the pickaxe breaks a rock into 2 rocks, swung like the axe.
import { run, assert, lists, RULES, visit, touch, forceDrag, within, stock, steps } from './helpers/farm-world.mjs';

const { shovelTip, paintOf, TIPS } = await import('../src/core/ground.js');
const { fromBench, intoBackpack, backpackOf } = await import('../src/core/tools.js');
const { looseOf } = await import('../src/core/home.js');
const { storagesOf, fencesOf, logsIn, itemsIn } = await import('../src/core/storage.js');

const rings = scene => scene.nodes.filter(n => n.kind === 'backpack-ring');
// He takes tool id from the bench into ring i of his backpack, and the backpack opens.
function pack(world, id, i = 0) {
  const { s } = world;
  assert.ok(fromBench(s.save, lists, id, s.station) && intoBackpack(s.save, s.station, i));
  touch(world, 'hold', s.player, s.player.position, 30);
  s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
  return rings(world.scene)[i];
}
const middle = (s, i, j) => s.ground.middle(i, j);

run({
  'the ground is tan on the yard and green round it; a double tap on the shovel in his backpack turns its tip through the four colours (S243)': () => {
    const world = visit(), { s } = world;
    assert.equal(s.ground.colourAt(middle(s, 3, 3)), 'tan');
    assert.equal(s.ground.colourAt(middle(s, -1, 3)), 'green');
    const ring = pack(world, 'shovel');
    assert.equal(shovelTip(s.save), 'tan');
    const seen = [];
    for (let n = 0; n < TIPS.length; n++) {
      touch(world, 'doubleTap', ring, ring.position, 30);
      seen.push(shovelTip(s.save));
      assert.equal(ring.tool.tip, shovelTip(s.save), 'the tip on the ring shows it');
    }
    assert.deepEqual(seen, ['brown', 'grey', 'green', 'tan']);
    assert.equal(backpackOf(s.save)[0], 'shovel', 'a double tap leaves it in the backpack');
  },
  'the shovel lifted out of its ring with the Force paints every square it passes over, like a brush (S246, S242)': () => {
    const world = visit(), { s, scene } = world, ring = pack(world, 'shovel');
    touch(world, 'doubleTap', ring, ring.position, 30); // (brown)
    const to = middle(s, 4, 10);
    forceDrag(world, ring, to);
    assert.equal(s.ground.colourAt(to), 'brown');
    assert.equal(s.ground.colourAt({ x: to.x + 40, z: to.z + 30 }), 'brown', 'and the square it went over first');
    assert.ok(Object.values(paintOf(s.station)).every(c => c === 'brown'));
    assert.ok(scene.meshes.some(m => m.name === 'paint'), 'drawn');
    assert.ok(s.cargo.nodes().some(n => n.item === 'shovel'), 'let go, the shovel lies on the ground');
  },
  'painting costs Force: the shovel held up lasts twice a building, then the Force lets go of it (S247, S249)': () => {
    const world = visit(), { s, place } = world, ring = pack(world, 'shovel');
    touch(world, 'hold', ring, ring.position, 30);
    assert.ok(s.force.active);
    const lasts = RULES.forceSeconds * 1000 / RULES.forceWeights.painting;
    assert.equal(lasts, 2 * RULES.forceSeconds * 1000);
    steps(place, Math.ceil((lasts - 30 * 16 - 300) / 16));
    assert.equal(s.force.active, true, 'still painting');
    steps(place, 40);
    assert.equal(s.force.active, false, 'out of Force');
    assert.ok(s.cargo.nodes().some(n => n.item === 'shovel') || backpackOf(s.save).includes('shovel'), 'set down, not lost');
    assert.equal(s.save.hands, null);
  },
  'it never paints under a standing tree (S243)': () => {
    const world = visit(), { s } = world;
    const tree = s.plan.trees.find(t => !t.down);
    s.save.shovelTip = 'grey';
    assert.equal(s.ground.brush(tree), false);
    assert.equal(s.ground.colourAt(tree), 'green');
    assert.equal(s.ground.brush(middle(s, 2, 2)), true);
    assert.equal(s.ground.colourAt(middle(s, 2, 2)), 'grey');
  },
  'what he painted is still there when he comes back (S243, S217)': () => {
    const world = visit(), { s, save, place } = world;
    s.save.shovelTip = 'grey';
    s.ground.brush(middle(s, 5, 5));
    place.exit();
    const again = visit(save);
    assert.equal(again.s.ground.colourAt(middle(again.s, 5, 5)), 'grey');
  },
  'the fence tool lifted with the Force lays a section on each colour edge it passes over; on grey it is metal and costs 5 rocks (S248, S244, S245)': () => {
    const world = visit(), { s } = world;
    s.save.shovelTip = 'grey';
    s.ground.brush(middle(s, 6, 9));
    storagesOf(s.station).push({ x: -300, z: -300, turn: 0, slots: [{ item: 'rock', count: RULES.metalFenceRocks * 4 }] });
    s.station.freeStorageUsed = true;
    s.storages.refresh();
    const ring = pack(world, 'fence-tool');
    const edge = { x: middle(s, 6, 9).x - s.ground.size / 2, z: middle(s, 6, 9).z };
    forceDrag(world, ring, { x: edge.x + 9, z: edge.z - 6 });
    const fences = fencesOf(s.station), fence = fences.find(f => f.x === edge.x && f.z === edge.z);
    assert.ok(fence?.metal, 'a metal section on the edge it was let go over');
    assert.ok(Math.abs(Math.abs(fence.turn) - Math.PI / 2) < 1e-9, 'along the edge');
    assert.ok(fences.every(f => f.metal), 'and on every grey edge it passed, each one metal');
    assert.equal(itemsIn(s.station, 'rock'), RULES.metalFenceRocks * (4 - fences.length), '5 rocks each');
    assert.ok(world.scene.meshes.some(m => m.name === 'fence-rail' && within(m, s.fences.nodes()[0])));
    assert.equal(s.workbench.models?.().some?.(n => n.building === 'fence') ?? false, false, 'the bench builds no fences');
  },
  'on a tan and dark brown edge it is wood and costs a log; over the middle of one colour it lays nothing (S244, S245, S248)': () => {
    const world = visit(), { s } = world;
    stock(s, 2);
    s.save.shovelTip = 'brown';
    s.ground.brush(middle(s, 6, 9));
    const ring = pack(world, 'fence-tool');
    forceDrag(world, ring, middle(s, 3, 9));
    assert.equal(fencesOf(s.station).length, 0, 'no edge there');
    const tool = s.cargo.nodes().find(n => n.item === 'fence-tool');
    const edge = { x: middle(s, 6, 9).x, z: middle(s, 6, 9).z + s.ground.size / 2 };
    forceDrag(world, tool, { x: edge.x - 7, z: edge.z + 5 });
    const fence = fencesOf(s.station).find(f => f.x === edge.x && f.z === edge.z);
    assert.equal(fence?.metal, undefined, 'wood');
    assert.equal(logsIn(s.station), 2 - fencesOf(s.station).length, 'a log each');
  },
  'with the pickaxe he breaks a rock: he swings it, the rock is gone and 2 rocks lie there; without it he cannot (S242, S241)': () => {
    const world = visit(), { s, scene } = world;
    const rock = s.plan.rocks.slice().sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
    const stand = { x: rock.x + 50, z: rock.z };
    s.player.position.set(stand.x, 0, stand.z);
    touch(world, 'tap', 'rock', { x: rock.x, y: 10, z: rock.z }, 300);
    assert.equal(rock.down, false, 'no pickaxe: nothing');
    assert.ok(fromBench(s.save, lists, 'pickaxe', s.station) && intoBackpack(s.save, s.station));
    s.player.position.set(stand.x, 0, stand.z);
    touch(world, 'tap', 'rock', { x: rock.x, y: 10, z: rock.z }, 0);
    let held = false;
    const swung = new Set();
    for (let i = 0; i < 900; i++) {
      world.place.update(16);
      if (s.chop.working) {
        held ||= scene.nodes.some(n => n.name === 'tool-pickaxe' && within(n, s.player));
        swung.add(Math.round(s.player.arms[1].rotation.x * 10));
      }
    }
    assert.equal(rock.down, true);
    assert.ok(held && swung.size > 3, 'the pickaxe swings in his hand');
    assert.equal(looseOf(s.station).filter(c => c.item === 'rock' && c.single).length, 2);
    assert.equal(s.blockers.blocked(rock.x, rock.z), false, 'it no longer stands in the way');
    steps(world.place, 10);
  },
});
