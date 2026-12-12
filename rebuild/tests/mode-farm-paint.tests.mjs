// Tests painting the ground and breaking rock on chicken planet (S242-S255): the land is squares (src/modes/farm/land.js gives the
// grid), each dark brown, tan or green (src/kit/site/ground.js draws the cut ones, src/core/ground.js keeps them); a tap on the shovel
// in his backpack shows its two colours, tan and brown, in its rings (it only cuts, S407), a tap on him the tools again (S254); a colour held and dragged
// floats the shovel, the square under it shows the colour, and moving paints it and each next square on its way, until let go (S255);
// the fence tool held the same way lays a fence on each edge where two colours meet (src/kit/site/fences.js): wood (a log), or metal
// (5 rocks) when its metal fence is chosen (S407); the pickaxe breaks a rock into 2 rocks, swung like the axe.
import { run, assert, lists, RULES, visit, touch, forceDrag, within, stock, steps } from './helpers/farm-world.mjs';

const { shovelTip, paintOf, TIPS } = await import('../src/core/ground.js');
const { fromBench, intoBackpack, backpackOf } = await import('../src/core/tools.js');
const { looseOf } = await import('../src/core/home.js');
const { TUNING: FARM } = await import('../src/modes/farm/tuning.js');
const { TUNING: KIT } = await import('../src/kit/site/tuning.js');
const { storagesOf, fencesOf, logsIn, itemsIn } = await import('../src/core/storage.js');

const rings = scene => scene.nodes.filter(n => n.kind === 'backpack-ring');
// He takes tool id from the bench into ring i of his backpack, and the backpack opens.
function pack(world, id, i = 0) {
  const { s } = world;
  assert.ok(fromBench(s.save, lists, id, s.station) && intoBackpack(s.save, s.station, i));
  touch(world, 'tap', s.player, s.player.position, 30); // (a tap on him opens his backpack, S364)
  s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
  return rings(world.scene)[i];
}
// The shovel in ring 0, its colours shown: the ring of colour.
function colourRing(world, colour) {
  const ring = pack(world, 'shovel');
  touch(world, 'tap', ring, ring.position, 30);
  return rings(world.scene).find(n => n.colour === colour);
}
// A finger moves to point (on the yard) while it holds, for frames.
function slide(world, point, frames = 120) {
  world.scene.pickResult = { hit: true, pickedMesh: world.scene.meshes.find(m => m.name === 'yard'), pickedPoint: { x: point.x, y: 0, z: point.z } };
  world.s.actions.handle({ type: 'holdMove', x: 5, y: 5 });
  steps(world.place, frames);
}
// Square i, j of the yard is dark brown dirt (as if dug so), for a colour edge to lay fences on.
const brownSquare = (s, i, j) => { paintOf(s.station)[`${i},${j}`] = 'brown'; };
const letGo = world => { world.s.actions.handle({ type: 'holdEnd', x: 5, y: 5 }); steps(world.place, 30); };const middle = (s, i, j) => s.ground.middle(i, j);
// Grass squares that can be painted, just left of the yard.
const grassSquares = grid => [...Array(20).keys()].flatMap(j => [-1, -2, -3].map(i => [i, j]))
  .filter(([i, j]) => grid.base(i, j) === 'green' && grid.paintable(i, j));

run({
  'the ground is tan on the yard and green round it; a tap on the shovel in his backpack shows its two colours, a tap on him the tools (S254, S407)': () => {
    const world = visit(), { s, scene } = world;
    assert.equal(s.ground.colourAt(middle(s, 3, 3)), 'tan');
    assert.equal(s.ground.colourAt(middle(s, 3, -1)), 'brown', 'a ring of dark brown round the yard');
    assert.equal(s.ground.colourAt(middle(s, 3, -3)), 'green', 'then grass');
    assert.ok(fromBench(s.save, lists, 'axe', s.station) && intoBackpack(s.save, s.station, 1));
    const ring = pack(world, 'shovel');
    touch(world, 'tap', ring, ring.position, 30);
    assert.deepEqual(rings(scene).map(n => n.colour), TIPS, 'the colours in the rings, the tools gone');
    assert.ok(scene.meshes.some(m => m.name === 'colour-disc' && within(m, rings(scene)[0])), 'each ring filled with its colour');
    assert.equal(scene.nodes.some(n => n.name === 'tool-axe' && rings(scene).some(r => within(n, r))), false);
    touch(world, 'tap', rings(scene)[1], rings(scene)[1].position, 30);
    assert.equal(rings(scene)[1].colour, TIPS[1], 'a tap on a colour does nothing but shake');
    assert.deepEqual(TIPS, ['tan', 'brown'], 'no grey and no grass: the shovel only cuts (S407)');
    touch(world, 'tap', s.player, s.player.position, 30);
    assert.deepEqual(rings(scene).map(n => n.colour ?? null), Array(RULES.backpackRings).fill(null), 'the tools are back');
    assert.equal(rings(scene)[1].tool?.item, 'axe');
    assert.equal(s.save.hands, null);
    assert.deepEqual(backpackOf(s.save).slice(0, 2), ['shovel', 'axe']);
  },
  'hold a colour and drag: the shovel floats, the square under it shows the colour, moving on paints the squares on its way; let go, it stops (S255)': () => {
    const world = visit(), { s, scene } = world, brown = colourRing(world, 'brown');
    const from = middle(s, 4, 6), to = middle(s, 4, 10);
    for (let j = 6; j <= 10; j++) paintOf(s.station)[`4,${j}`] = 'green'; // (grass, so the brown tip has something to cut)
    touch(world, 'hold', brown, brown.position, 30);
    assert.ok(s.force.active, 'the Force holds the shovel');
    assert.equal(s.save.hands?.item, 'shovel');
    slide(world, from, 200);
    assert.ok(Object.values(paintOf(s.station)).every(c => c === 'green'), 'held still: nothing cut yet');
    const preview = scene.meshes.find(m => m.name === 'paint-preview' && m.isEnabled());
    assert.ok(preview, 'the square it would paint shows the colour');
    assert.ok(Math.abs(preview.position.x - from.x) < 1 && Math.abs(preview.position.z - from.z) < 1, 'under the shovel');
    slide(world, to, 300);
    for (let j = 6; j < 10; j++) assert.equal(s.ground.colourAt(middle(s, 4, j)), 'brown', `square 4,${j} on its way is painted`);
    assert.equal(s.ground.colourAt(middle(s, 2, 8)), 'tan', 'not off its way');
    letGo(world);
    assert.equal(s.force.active, false);
    assert.equal(s.ground.colourAt(to), 'brown', 'the last square too');
    assert.equal(shovelTip(s.save), 'brown', 'the shovel tip shows the colour it painted');
    assert.equal(s.save.hands, null, 'let go, the shovel goes back in its ring');
    assert.equal(backpackOf(s.save)[0], 'shovel');
    assert.equal(scene.meshes.some(m => m.name === 'paint-preview' && m.isEnabled()), false);
    assert.ok(scene.meshes.some(m => m.name === 'ground-brown'), 'drawn');
  },
  'the ground is layers, tan at the bottom, brown, then grass: a dirt tip cuts one layer down a time, never past its own colour': () => {
    const world = visit(), { s } = world, { grid } = s.plan;
    const [at, grass] = grassSquares(grid).slice(0, 2).map(([i, j]) => middle(s, i, j));
    assert.equal(s.ground.colourAt(at), 'green');
    s.save.shovelTip = 'tan';
    assert.equal(s.ground.brush(at), true);
    assert.equal(s.ground.colourAt(at), 'brown', 'cutting the grass gets to the dirt');
    assert.equal(s.ground.brush(at), true);
    assert.equal(s.ground.colourAt(at), 'tan', 'cutting the dirt gets to the tan');
    assert.equal(s.ground.brush(at), false, 'tan is the bottom');
    s.save.shovelTip = 'brown';
    assert.equal(s.ground.brush(middle(s, 3, 3)), false, 'a brown tip cannot lift the tan yard');
    assert.equal(s.ground.colourAt(middle(s, 3, 3)), 'tan');
    assert.equal(s.ground.brush(grass), true);
    assert.equal(s.ground.brush(grass), false, 'a brown tip stops at brown');
    assert.equal(s.ground.colourAt(grass), 'brown');
    assert.equal(s.ground.colourAt(at), 'tan', 'nothing lays grass back: it comes from a seed (S407, S408)');
  },
  'the ground steps: the tan yard lowest, a ring of brown dirt a step up, then open grass higher, then the trees; he walks up them (S373)': () => {
    const world = visit(), { s } = world, { rings } = FARM, L = KIT.ground.layers, h = sq => s.ground.heightAt(sq.x, sq.z);
    const yard = middle(s, 8, 7), brown = middle(s, 8, -1), grass = middle(s, 8, -1 - rings.brown);
    assert.ok(h(yard) < h(brown) && h(brown) < h(grass), 'tan, then brown, then grass, each higher');
    assert.equal(h(grass), L.green);
    for (let k = 1; k <= rings.brown + rings.grass; k++) {
      assert.equal(s.plan.treeAt(middle(s, 8, -k).x, middle(s, 8, -k).z), null, `no tree ${k} squares behind the yard`);
      assert.equal(s.plan.treeAt(middle(s, FARM.yard.cols - 1 + k, 2).x, middle(s, FARM.yard.cols - 1 + k, 2).z), null);
    }
    assert.equal(s.blockers.floorAt(grass.x, grass.z, 0), L.green, 'he stands on the grass, not in it');
    assert.equal(s.blockers.floorAt(yard.x, yard.z, 0), L.tan);
    s.save.shovelTip = 'tan';
    s.ground.brush(grass);
    assert.equal(h(grass), L.brown, 'cut, it steps down');
  },
  'the jeep, the tractor, chickens and zombies stand on the layers of the ground, not in them (src/kit/site/stand.js, S373)': () => {
    const world = visit(), { s, place } = world, L = KIT.ground.layers, kit = s.jeepKit;
    const grass = middle(s, 8, -1 - FARM.rings.brown), yard = middle(s, 8, 7);
    kit.board();
    kit.drive.place(grass.x, grass.z, 0);
    steps(place, 3);
    assert.equal(kit.jeep.position.y, L.green, 'the jeep on the grass');
    kit.drive.place(yard.x, yard.z, 0);
    steps(place, 3);
    assert.equal(kit.jeep.position.y, L.tan, 'back down on the yard');
    s.tractor.node.position.x = grass.x;
    s.tractor.node.position.z = grass.z;
    steps(place, 3);
    assert.equal(s.tractor.node.position.y, L.green, 'the tractor too');
    const zombie = s.zombies.view.models.values().next().value;
    if (zombie) assert.equal(zombie.position.y - s.ground.heightAt(zombie.position.x, zombie.position.z) >= -0.01, true, 'a zombie stands on it');
  },
  'a colour held still and let go paints nothing (S255)': () => {
    const world = visit(), { s } = world, tan = colourRing(world, 'tan');
    touch(world, 'hold', tan, tan.position, 200);
    letGo(world);
    assert.deepEqual(paintOf(s.station), {});
    assert.equal(backpackOf(s.save)[0], 'shovel');
  },
  'painting costs Force: a full bar lasts 10 s of painting, like a building, then the Force lets go of the shovel (S255, S249)': () => {
    const world = visit(), { s, place } = world, tan = colourRing(world, 'tan');
    s.save.forceLevel = 1; // (at the top level, where every player starts, it costs nothing: S264)
    touch(world, 'hold', tan, tan.position, 30);
    assert.ok(s.force.active);
    const lasts = RULES.forceSeconds * 1000 / RULES.forceWeights.painting;
    assert.equal(lasts, RULES.forceSeconds * 1000 / RULES.forceWeights.building);
    steps(place, Math.ceil((lasts - 30 * 16 - 300) / 16));
    assert.equal(s.force.active, true, 'still painting');
    steps(place, 40);
    assert.equal(s.force.active, false, 'out of Force');
    assert.equal(backpackOf(s.save)[0], 'shovel', 'back in its ring, not lost');
    assert.equal(s.save.hands, null);
  },  'it never paints under a standing tree (S243)': () => {
    const world = visit(), { s } = world;
    const tree = s.plan.trees.find(t => !t.down);
    s.save.shovelTip = 'tan';
    assert.equal(s.ground.brush(tree), false);
    assert.equal(s.ground.colourAt(tree), 'green');
    const [i, j] = grassSquares(s.plan.grid)[0];
    assert.equal(s.ground.brush(middle(s, i, j)), true, 'open grass cuts');
    assert.equal(s.ground.colourAt(middle(s, i, j)), 'brown');
  },
  'what he painted is still there when he comes back (S243, S217)': () => {
    const world = visit(), { s, save, place } = world;
    const [i, j] = grassSquares(s.plan.grid)[0];
    s.save.shovelTip = 'tan';
    s.ground.brush(middle(s, i, j));
    place.exit();
    const again = visit(save);
    assert.equal(again.s.ground.colourAt(middle(again.s, i, j)), 'brown');
  },
  'the metal fence lifted with the Force lays a metal section on each colour edge it passes, 5 rocks each (S248, S244, S245, S407)': () => {
    const world = visit(), { s } = world;
    brownSquare(s, 6, 9);
    storagesOf(s.station).push({ x: -300, z: -300, turn: 0, slots: [{ item: 'rock', count: RULES.metalFenceRocks * 4 }] });
    s.station.freeStorageUsed = true;
    s.storages.refresh();
    const ring = pack(world, 'fence-tool');
    touch(world, 'tap', ring, ring.position, 30);
    const metal = rings(world.scene).find(n => n.fence === 'metal-fence');
    const edge = { x: middle(s, 6, 9).x - s.ground.size / 2, z: middle(s, 6, 9).z };
    forceDrag(world, metal, { x: edge.x + 9, z: edge.z - 6 });
    const fences = fencesOf(s.station), fence = fences.find(f => f.x === edge.x && f.z === edge.z);
    assert.ok(fence?.metal, 'a metal section on the edge it was let go over');
    assert.ok(Math.abs(Math.abs(fence.turn) - Math.PI / 2) < 1e-9, 'along the edge');
    assert.ok(fences.every(f => f.metal), 'and on every edge it passed, each one metal');
    assert.equal(itemsIn(s.station, 'rock'), RULES.metalFenceRocks * (4 - fences.length), '5 rocks each');
    assert.ok(world.scene.meshes.some(m => m.name === 'fence-rail' && within(m, s.fences.nodes()[0])));
    assert.equal(s.workbench.models?.().some?.(n => n.building === 'fence') ?? false, false, 'the bench builds no fences');
  },
  'on a tan and dark brown edge it is wood and costs a log; over the middle of one colour it lays nothing (S244, S245, S248)': () => {
    const world = visit(), { s } = world;
    stock(s, 2);
    brownSquare(s, 6, 9);
    const ring = pack(world, 'fence-tool');
    forceDrag(world, ring, middle(s, 3, 9));
    assert.equal(fencesOf(s.station).length, 0, 'no edge there');
    assert.equal(backpackOf(s.save)[0], 'fence-tool', 'let go, the fence tool goes back in its ring');
    const tool = rings(world.scene)[0];
    const edge = { x: middle(s, 6, 9).x, z: middle(s, 6, 9).z + s.ground.size / 2 };
    forceDrag(world, tool, { x: edge.x - 7, z: edge.z + 5 });
    const fence = fencesOf(s.station).find(f => f.x === edge.x && f.z === edge.z);
    assert.equal(fence?.metal, undefined, 'wood');
    assert.equal(logsIn(s.station), 2 - fencesOf(s.station).length, 'a log each');
  },
  'the fence tool in the backpack shows a fence, a metal fence, a gate and a double gate; a gate dragged lays gates, 2 logs each (S260)': () => {
    const world = visit(), { s, scene } = world;
    stock(s, 20);
    brownSquare(s, 6, 9);
    const ring = pack(world, 'fence-tool');
    touch(world, 'tap', ring, ring.position, 30);
    assert.deepEqual(rings(scene).map(n => n.fence), ['fence', 'metal-fence', 'gate', 'double-gate']);
    assert.ok(scene.meshes.some(m => m.name === 'gate-rail' && within(m, rings(scene)[2])), 'a little gate on its ring');
    const gate = rings(scene).find(n => n.fence === 'gate'), edge = { x: middle(s, 6, 9).x - s.ground.size / 2, z: middle(s, 6, 9).z };
    forceDrag(world, gate, { x: edge.x + 9, z: edge.z - 6 });
    const gates = fencesOf(s.station);
    assert.ok(gates.length > 0 && gates.every(g => g.kind === 'gate'), 'gates, no plain fences');
    assert.equal(logsIn(s.station), 20 - RULES.gateLogs * gates.length, '2 logs each');
    assert.equal(backpackOf(s.save)[0], 'fence-tool', 'let go, back in its ring');
  },
  'a double gate covers two edges side by side and costs doubleGateLogs; a gate never touches another, end to end or round a corner (S260, S261)': () => {
    const world = visit(), { s } = world, S = s.ground.size;
    stock(s, 20);
    for (const j of [8, 9]) brownSquare(s, 6, j);
    const left = j => ({ x: middle(s, 6, j).x - S / 2, z: middle(s, 6, j).z });
    assert.ok(s.fences.lay(left(9), null, 'double-gate'));
    const [double] = fencesOf(s.station);
    assert.equal(double.kind, 'double-gate');
    assert.equal(double.len, 2 * S);
    assert.equal(logsIn(s.station), 20 - RULES.doubleGateLogs, 'wood');
    assert.equal(double.metal, undefined);
    assert.equal(s.fences.lay(left(8), null, 'gate'), false, 'that edge is taken');
    const corner = { x: middle(s, 6, 9).x, z: middle(s, 6, 9).z - S / 2 }; // (the square's edge toward 6,10, round the corner from the gate)
    assert.equal(s.fences.lay(corner, null, 'gate'), false, 'no gate round the corner from a gate');
    storagesOf(s.station).push({ x: -320, z: -300, turn: 0, slots: [{ item: 'rock', count: RULES.metalFenceRocks }] });
    assert.equal(s.fences.lay(corner, null, 'fence'), true, 'a fence may stand there');
  },
  'a gate is shut until he walks up to it: then it swings open and lets him through, and shuts behind him (S260)': () => {
    const world = visit(), { s, place } = world, S = s.ground.size;
    stock(s, 4);
    brownSquare(s, 6, 9);
    const at = { x: middle(s, 6, 9).x - S / 2, z: middle(s, 6, 9).z };
    assert.ok(s.fences.lay(at, null, 'gate'));
    assert.equal(s.blockers.blocked(at.x, at.z), true, 'shut, it stands in the way');
    s.player.position.set(at.x - 40, 0, at.z);
    steps(place, 60);
    assert.equal(s.blockers.blocked(at.x, at.z), false, 'he is near: open');
    assert.ok(Math.abs(s.fences.nodes()[0].leaves[0].rotation.y) > 1, 'its leaf has swung open');
    s.player.position.set(at.x - 400, 0, at.z);
    steps(place, 200);
    assert.equal(s.blockers.blocked(at.x, at.z), true, 'shut behind him');
    assert.ok(Math.abs(s.fences.nodes()[0].leaves[0].rotation.y) < 0.1);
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
