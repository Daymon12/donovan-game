// Tests digging, fences and breaking rock on chicken planet (S242-S260, S616): the land is squares (src/modes/farm/land.js gives the grid),
// each dark brown, tan or green (src/kit/site/ground.js draws the cut ones, src/core/ground.js keeps them); a digging stroke cuts the
// squares it passes, a layer at a time (S255, S407); a fence or gate goes on an edge where two colours meet (src/kit/site/fences.js): wood
// (a log), metal (5 rocks), a gate 2 logs; he breaks a rock into 2 rocks. Digging and fences are the board's to ask now (S617).
import { run, assert, RULES, visit, touch, within, stock, steps } from './helpers/farm-world.mjs';

const { TIPS } = await import('../src/core/ground.js');
const { looseOf } = await import('../src/core/home.js');
const { TUNING: FARM } = await import('../src/modes/farm/tuning.js');
const { TUNING: KIT } = await import('../src/kit/site/tuning.js');
const { storagesOf, fencesOf, logsIn, itemsIn } = await import('../src/core/storage.js');

const middle = (s, i, j) => s.ground.middle(i, j);
// Is square i, j open grass on the map's valley floor, all of it, with no tree or rock on it?
const grassy = (s, i, j) => {
  const m = middle(s, i, j), h = s.ground.size / 2 - 1;
  const open = [[0, 0], [-h, -h], [h, -h], [h, h], [-h, h]].every(([a, b]) => !s.blockers.blocked(m.x + a, m.z + b, s.ground.heightAt(m.x + a, m.z + b)));
  const green = [[0, 0], [-h, -h], [h, -h], [h, h], [-h, h]].every(([a, b]) => s.ground.colourAt({ x: m.x + a, z: m.z + b }) === 'green');
  return open && green && s.plan.grid.paintable(i, j) && Math.abs(s.ground.heightAt(m.x, m.z)) < 30;
};
// A column of n open grass squares near the yard ([i, j], [i, j + 1], ...), with open grass on their left too (for colour edges).
function grassRun(s, n) {
  const squares = [];
  for (let i = -30; i < 60; i++) for (let j = -30; j < 45; j++) squares.push([i, j]);
  const far = ([i, j]) => Math.hypot(middle(s, i, j).x, middle(s, i, j).z);
  for (const [i, j] of squares.sort((a, b) => far(a) - far(b))) {
    const run = [...Array(n).keys()].map(k => [i, j + k]);
    if (run.every(([a, b]) => grassy(s, a, b) && grassy(s, a - 1, b))) return run;
  }
  throw Error(`no run of ${n} grass squares`);
}
// The first square of a grass run cut to dark brown: its sides are colour edges to lay fences on.
function brownSquare(s, n = 1) {
  const run = grassRun(s, n), tip = s.save.shovelTip;
  s.save.shovelTip = 'brown';
  run.forEach(([i, j]) => assert.ok(s.ground.brush(middle(s, i, j)), `cut ${i},${j}`));
  s.save.shovelTip = tip;
  const m = middle(s, ...run[0]); // (he stands beside it)
  s.player.position.set(m.x + s.ground.size * 1.5, s.ground.heightAt(m.x + s.ground.size * 1.5, m.z), m.z);
  return run;
}
const cutsOf = s => Object.keys(s.station.cuts ?? {});

run({
  'a digging stroke: the square it is over shows the colour, moving on cuts the squares on its way, held still it cuts nothing (S255)': () => {
    const world = visit(), { s, scene } = world, [i, j] = grassRun(s, 5)[0], from = middle(s, i, j), to = middle(s, i, j + 4);
    assert.equal(s.ground.colourAt({ x: 0, z: 0 }), 'tan', 'the yard');
    assert.equal(s.ground.colourAt(from), 'green', 'grass round it');
    const stroke = s.ground.stroke('brown'), over = (at, n) => { for (let k = 0; k < n; k++) stroke.over(at, 16); };
    const preview = () => scene.meshes.find(m => m.name === 'paint-preview' && m.isEnabled());
    over(middle(s, i + 3, j), 2); // (carried from here to where it starts: the way there cuts nothing)
    over(from, 60);
    assert.deepEqual(cutsOf(s), [], 'held still: nothing cut yet');
    assert.ok(preview() && Math.abs(preview().position.x - from.x) < 1 && Math.abs(preview().position.z - from.z) < 1, 'the square it would cut');
    over(to, 60);
    stroke.end();
    for (let k = 0; k < 4; k++) assert.equal(s.ground.colourAt(middle(s, i, j + k)), 'brown', `square ${i},${j + k} on its way is cut`);
    assert.equal(s.ground.colourAt(middle(s, i - 1, j + 2)), 'green', 'not off its way');
    assert.equal(preview(), undefined, 'done: nothing shows');
    assert.deepEqual(TIPS, ['tan', 'brown'], 'digging only cuts (S407)');
  },
  'the ground is layers, tan at the bottom, brown, then grass: a dirt tip cuts one layer down a time, never past its own colour': () => {
    const world = visit(), { s } = world;
    const [at, grass] = grassRun(s, 2).map(([i, j]) => middle(s, i, j));
    assert.equal(s.ground.colourAt(at), 'green');
    s.save.shovelTip = 'tan';
    assert.equal(s.ground.brush(at), true);
    assert.equal(s.ground.colourAt(at), 'brown', 'cutting the grass gets to the dirt');
    assert.equal(s.ground.brush(at), true);
    assert.equal(s.ground.colourAt(at), 'tan', 'cutting the dirt gets to the tan');
    assert.equal(s.ground.brush(at), false, 'tan is the bottom');
    s.save.shovelTip = 'brown';
    assert.equal(s.ground.brush({ x: 0, z: 0 }), false, 'a brown tip cannot lift the tan yard');
    assert.equal(s.ground.colourAt({ x: 0, z: 0 }), 'tan');
    assert.equal(s.ground.brush(grass), true);
    assert.equal(s.ground.brush(grass), false, 'a brown tip stops at brown');
    assert.equal(s.ground.colourAt(grass), 'brown');
    assert.equal(s.ground.colourAt(at), 'tan', 'nothing lays grass back: it comes from a seed (S407, S408)');
  },
  'the ground steps down a layer a cut: grass to dark brown, then to tan; he stands on it, not in it (S373, S405)': () => {
    const world = visit(), { s } = world, L = KIT.ground.layers, h = sq => s.ground.heightAt(sq.x, sq.z);
    const [[i, j]] = grassRun(s, 1), grass = middle(s, i, j), was = h(grass);
    assert.ok(Math.abs(s.blockers.floorAt(grass.x, grass.z, was) - was) < 0.01, 'he stands on the grass, not in it');
    s.save.shovelTip = 'tan';
    s.ground.brush(grass);
    assert.ok(Math.abs(h(grass) - (was - (L.green - L.brown))) < 0.5, `cut, it steps down to the brown (${h(grass).toFixed(1)})`);
    s.ground.brush(grass);
    assert.ok(Math.abs(h(grass) - (was - (L.green - L.tan))) < 0.5, 'and again to the tan');
  },
  'the jeep, the tractor, chickens and zombies stand on the ground, not in it (src/kit/site/stand.js, S373)': () => {
    const world = visit(), { s, place } = world, kit = s.jeepKit, on = p => s.ground.heightAt(p.x, p.z);
    const [[i, j]] = grassRun(s, 1), grass = middle(s, i, j), yard = { x: 0, z: 0 };
    kit.board();
    kit.drive.place(grass.x, grass.z, 0);
    steps(place, 3);
    assert.ok(Math.abs(kit.jeep.position.y - on(grass)) < 0.5, 'the jeep on the grass');
    kit.drive.place(yard.x, yard.z, 0);
    steps(place, 3);
    assert.ok(Math.abs(kit.jeep.position.y - on(yard)) < 0.5, 'back down on the yard');
    s.tractor.node.position.x = grass.x;
    s.tractor.node.position.z = grass.z;
    steps(place, 3);
    assert.ok(Math.abs(s.tractor.node.position.y - on(grass)) < 0.5, 'the tractor too');
    const zombie = s.zombies.view.models.values().next().value;
    if (zombie) assert.equal(zombie.position.y - s.ground.heightAt(zombie.position.x, zombie.position.z) >= -0.01, true, 'a zombie stands on it');
  },
  'it never paints under a standing tree (S243)': () => {
    const world = visit(), { s } = world;
    const tree = s.plan.trees.find(t => !t.down && s.ground.colourAt(t) === 'green');
    s.save.shovelTip = 'tan';
    assert.equal(s.ground.brush(tree), false);
    assert.equal(s.ground.colourAt(tree), 'green');
    const [[i, j]] = grassRun(s, 1);
    assert.equal(s.ground.brush(middle(s, i, j)), true, 'open grass cuts');
    assert.equal(s.ground.colourAt(middle(s, i, j)), 'brown');
  },
  'what he painted is still there when he comes back (S243, S217)': () => {
    const world = visit(), { s, save, place } = world;
    const [[i, j]] = grassRun(s, 1);
    s.save.shovelTip = 'tan';
    s.ground.brush(middle(s, i, j));
    place.exit();
    const again = visit(save);
    assert.equal(again.s.ground.colourAt(middle(again.s, i, j)), 'brown');
  },
  'a metal section on a colour edge costs 5 rocks (S244, S245, S407)': () => {
    const world = visit(), { s } = world, [[i, j]] = brownSquare(s), edge = { x: middle(s, i, j).x - s.ground.size / 2, z: middle(s, i, j).z };
    storagesOf(s.station).push({ x: -300, z: -300, turn: 0, slots: [{ item: 'rock', count: RULES.metalFenceRocks }] });
    assert.ok(s.fences.lay({ x: edge.x + 9, z: edge.z - 6 }, s.player, 'metal-fence'));
    const [fence] = fencesOf(s.station);
    assert.ok(fence.metal && fence.x === edge.x && fence.z === edge.z, 'on the edge, snapped to it');
    assert.ok(Math.abs(Math.abs(fence.turn) - Math.PI / 2) < 1e-9, 'along the edge');
    assert.equal(itemsIn(s.station, 'rock'), 0, '5 rocks');
    assert.ok(world.scene.meshes.some(m => m.name === 'fence-rail' && within(m, s.fences.nodes()[0])));
    assert.equal(s.fences.lay({ x: edge.x + s.ground.size, z: edge.z }, s.player, 'metal-fence'), false, 'no rocks left: nothing is laid');
  },
  'on a dark brown and grass edge wood costs a log and a gate 2; over the middle of one colour nothing is laid (S244, S245, S260)': () => {
    const world = visit(), { s } = world, [[i, j]] = brownSquare(s), at = middle(s, i, j), half = s.ground.size / 2;
    stock(s, 1 + RULES.gateLogs);
    assert.equal(s.fences.lay({ x: 0, z: 0 }, s.player), false, 'the middle of the tan yard');
    assert.ok(s.fences.lay({ x: at.x - 7, z: at.z + half + 5 }, s.player));
    assert.equal(fencesOf(s.station)[0].metal, undefined, 'wood');
    assert.equal(logsIn(s.station), RULES.gateLogs, 'a log');
    assert.ok(s.fences.lay({ x: at.x - half + 9, z: at.z }, s.player, 'gate'));
    assert.equal(fencesOf(s.station)[1].kind, 'gate');
    assert.equal(logsIn(s.station), 0, '2 logs');
  },
  'a double gate covers two edges side by side and costs doubleGateLogs; a gate never touches another, end to end or round a corner (S260, S261)': () => {
    const world = visit(), { s } = world, S = s.ground.size;
    stock(s, 20);
    const [[i, j0], [, j1]] = brownSquare(s, 2);
    const left = j => ({ x: middle(s, i, j).x - S / 2, z: middle(s, i, j).z });
    assert.ok(s.fences.lay(left(j1), null, 'double-gate'));
    const [double] = fencesOf(s.station);
    assert.equal(double.kind, 'double-gate');
    assert.equal(double.len, 2 * S);
    assert.equal(logsIn(s.station), 20 - RULES.doubleGateLogs, 'wood');
    assert.equal(double.metal, undefined);
    assert.equal(s.fences.lay(left(j0), null, 'gate'), false, 'that edge is taken');
    const corner = { x: middle(s, i, j1).x, z: middle(s, i, j1).z - S / 2 }; // (its edge toward the grass below, round the corner from the gate)
    assert.equal(s.fences.lay(corner, null, 'gate'), false, 'no gate round the corner from a gate');
    storagesOf(s.station).push({ x: -320, z: -300, turn: 0, slots: [{ item: 'rock', count: RULES.metalFenceRocks }] });
    assert.equal(s.fences.lay(corner, null, 'fence'), true, 'a fence may stand there');
  },
  'a gate is shut until he walks up to it: then it swings open and lets him through, and shuts behind him (S260)': () => {
    const world = visit(), { s, place } = world, S = s.ground.size;
    stock(s, 4);
    const [[i, j]] = brownSquare(s);
    const at = { x: middle(s, i, j).x - S / 2, z: middle(s, i, j).z };
    assert.ok(s.fences.lay(at, null, 'gate'));
    const y = s.ground.heightAt(at.x, at.z);
    assert.equal(s.blockers.blocked(at.x, at.z, y), true, 'shut, it stands in the way');
    s.player.position.set(at.x - 40, y, at.z);
    steps(place, 60);
    assert.equal(s.blockers.blocked(at.x, at.z, y), false, 'he is near: open');
    assert.ok(Math.abs(s.fences.nodes()[0].leaves[0].rotation.y) > 1, 'its leaf has swung open');
    s.player.position.set(at.x - 400, y, at.z);
    steps(place, 200);
    assert.equal(s.blockers.blocked(at.x, at.z, y), true, 'shut behind him');
    assert.ok(Math.abs(s.fences.nodes()[0].leaves[0].rotation.y) < 0.1);
  },
  'he breaks a rock with no tool: the rock is gone and 2 rocks lie there (S242, S616)': () => {
    const world = visit(), { s } = world;
    const alone = r => !s.plan.treeAt(r.x, r.z) && !s.plan.trees.some(t => Math.hypot(t.x - r.x, t.z - r.z) < t.size * 0.31 + 30);
    const flat = r => alone(r) && s.ground.cliffs.h(r.x, r.z) === -Infinity && Math.abs(s.ground.heightAt(r.x, r.z)) < 30; // (valley floor, no tree by it)
    const rock = s.plan.rocks.filter(flat).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
    const stand = { x: rock.x + 50, z: rock.z };
    s.player.position.set(stand.x, 0, stand.z);
    touch(world, 'tap', 'rock', { x: rock.x, y: 10, z: rock.z }, 900);
    assert.equal(rock.down, true);
    assert.equal(looseOf(s.station).filter(c => c.item === 'rock' && c.single).length, 2);
    assert.equal(s.blockers.blocked(rock.x, rock.z, s.ground.heightAt(rock.x, rock.z)), false, 'it no longer stands in the way');
    steps(world.place, 10);
  },
});
