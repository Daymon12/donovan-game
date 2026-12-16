// Tests chicken planet's woods as a wall (src/modes/farm/woods.js, land.js, src/kit/site/jeep.js, S337, S338): he
// cannot walk in between the trees; a chopped tree opens its square, so chopping is the only way further in; and the jeep stops a
// little short of every tree, so no part of it goes into a tree's trunk or branches.
import { run, assert, visit, steps, chop } from './helpers/farm-world.mjs';

const { landPlan, landBlockers } = await import('../src/modes/farm/land.js');
const { CANOPY } = await import('../src/modes/farm/woods.js');
const { TUNING } = await import('../src/modes/farm/tuning.js');
const { createDrive, DOORS, SIZE } = await import('../src/kit/jeep.js');
const { TUNING: SITE } = await import('../src/kit/site/tuning.js');

const S = TUNING.tile;
// How far a tree's middle is from the jeep's body (its box, seen from above), less the tree's branches: below 0 it is in the tree.
function room(jeep, tree) {
  const h = jeep.rotation.y, c = Math.cos(h), t = Math.sin(h), dx = tree.x - jeep.position.x, dz = tree.z - jeep.position.z;
  const u = c * dx - t * dz, v = t * dx + c * dz; // (the tree in the jeep's own frame: u to its right, v ahead)
  const ou = Math.max(Math.abs(u) - SIZE.w / 2, 0), ov = Math.max(v - SIZE.front, -SIZE.rear - v, 0);
  return Math.hypot(ou, ov) - tree.size * CANOPY;
}
const closest = (s, jeep) => Math.min(...s.plan.trees.filter(t => !t.down).map(t => room(jeep, t)));

// He drives the jeep from the middle of the yard towards point (held, the way a finger steers it), and the closest it came to a tree.
function driveTo(point, from = { x: 0, z: -60 }) {
  const world = visit(), { s } = world, kit = s.jeepKit;
  kit.board();
  kit.drive.place(from.x, from.z, Math.atan2(point.x - from.x, point.z - from.z));
  steps(world.place, 5);
  let near = Infinity;
  for (let i = 0; i < 500; i++) {
    if (i % 10 === 0) kit.steer(point);
    world.place.update(16);
    near = Math.min(near, closest(s, kit.jeep));
  }
  return { world, s, near, end: closest(s, kit.jeep) };
}

run({
  'every square of the woods with a standing tree is solid all over, not just its trunk (S338)': () => {
    const plan = landPlan(), blocked = landBlockers(plan);
    for (const tree of plan.trees) {
      const { i, j } = plan.grid.square(tree.x, tree.z), mid = plan.grid.middle(i, j);
      for (const [dx, dz] of [[0, 0], [-27, -27], [27, 27], [-27, 27], [27, -27], [0, 28], [28, 0]]) {
        assert.equal(blocked.blocked(mid.x + dx, mid.z + dz), true, `square ${tree.key} at ${dx},${dz}`);
      }
    }
  },
  'a chopped tree opens its square, and a bare square in the woods opens only once a chopped one leads to it (S338)': () => {
    const plan = landPlan(), blocked = landBlockers(plan);
    const tree = plan.trees.find(t => t.x > plan.yard.right && t.x < plan.yard.right + S), { i, j } = plan.grid.square(tree.x, tree.z);
    const mid = plan.grid.middle(i, j);
    tree.down = true;
    assert.equal(blocked.blocked(mid.x + 20, mid.z - 20), false, 'the chopped square is open');
    const bare = plan.bareSquares();
    assert.ok(bare.length > 10, 'the woods have bare squares');
    const shut = bare.filter(([a, b]) => blocked.blocked(plan.grid.middle(a, b).x, plan.grid.middle(a, b).z));
    assert.ok(shut.length >= bare.length - 4, 'bare squares with no way in stay solid');
  },
  'he cannot walk into the woods from the yard, whichever way he heads: he stops where they begin (S338)': () => {
    const world = visit(), { s } = world, yard = s.plan.cleared;
    for (const to of [{ x: yard.right + 400, z: yard.back - 30 }, { x: -200, z: yard.front - 900 }, { x: yard.right + 400, z: yard.front - 400 }]) {
      s.player.position.set(0, 0, -60);
      s.walker.goTo(to);
      steps(world.place, 1500);
      const p = s.player.position, d = Math.hypot(to.x - p.x, to.z - p.z), ahead = { x: p.x + (to.x - p.x) / d * S, z: p.z + (to.z - p.z) / d * S };
      assert.ok(d > 30, `he did not get through the woods heading for ${to.x},${to.z}`);
      assert.ok(s.blockers.blocked(ahead.x, ahead.z, p.y), `the woods stop him heading for ${to.x},${to.z}: at ${p.x.toFixed(0)},${p.z.toFixed(0)}`);
    }
  },
  'branches that overhang the yard are solid until their tree is chopped': () => {
    const plan = landPlan(), blocked = landBlockers(plan), yard = plan.cleared;
    const tree = plan.trees.find(t => t.z > yard.back && t.z - t.size * CANOPY < yard.back && Math.abs(t.x) < yard.right - S);
    assert.ok(tree, 'a tree overhangs the back of the yard');
    const z = (yard.back + tree.z - tree.size * CANOPY) / 2;
    assert.equal(blocked.blocked(tree.x, z), true);
    tree.down = true;
    assert.equal(blocked.blocked(tree.x, z), false);
  },
  'a blocked turn keeps the jeep clear so the driver can back away': () => {
    const jeep = { position: { x: 0, z: 0 }, rotation: { y: 0 }, wheels: [] };
    const drive = createDrive(jeep, { canDrive: (x, z, heading) => x + Math.sin(heading) * SIZE.front <= 1 });
    drive.goTo({ x: 100, z: 0 });
    drive.update(16);
    assert.equal(jeep.rotation.y, 0, 'a blocked turn cannot rotate into the obstacle');
    drive.goTo({ x: 0, z: -100 }, { reverse: true });
    drive.update(16);
    assert.ok(jeep.position.z < 0, 'the jeep can back straight away');
  },
  'the driver gets out on the clear side when his jeep door faces the woods': () => {
    const { s } = visit(), kit = s.jeepKit, yard = s.plan.cleared;
    const yaw = Math.PI, body = { half: SIZE.w / 2, front: SIZE.front, rear: SIZE.rear };
    const spots = s.plan.trees.filter(t => !t.down).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)).slice(0, 200);
    const at = spots.flatMap(({ x: tx, z }) => Array.from({ length: 160 }, (_, i) => ({ x: tx - i, z })))
      .find(({ x, z }) => s.vehicleRoom(x, z, yaw, body) && s.blockers.blocked(x + SITE.jeep.exit, z - DOORS.driver.along)
        && !s.blockers.blocked(x - SITE.jeep.exit, z - DOORS.driver.along));
    assert.ok(at, 'the jeep fits by the woods, but its driver door is blocked');
    kit.board();
    kit.drive.place(at.x, at.z, yaw);
    kit.leave();
    assert.equal(kit.driving, false);
    assert.equal(s.blockers.blocked(s.player.position.x, s.player.position.z), false);
  },
  'the tractor and towed trailer need room for their bodies around standing trees': () => {
    const { s } = visit(), { x, z } = s.plan.trees[0], scale = s.jeepKit.jeep.scaling.x;
    // Isolate the whole-body tree check from the point samples used for other ground obstacles.
    s.blockers.blocked = () => false;
    const tractor = s.tractor.drive;
    tractor.place(x - 1, z, Math.PI / 2);
    tractor.goTo({ x: x + 100, z });
    tractor.update(16);
    assert.equal(s.tractor.node.position.x, x - 1, 'the tractor cannot advance into the tree');
    assert.ok(s.trailer.hitchForLoad());
    assert.equal(s.trailer.canTowAt(x, z + SIZE.rear + SITE.trailer.offset * scale, 0), false, 'the trailer cannot fit through it');
  },
  'chopping the tree at the edge lets him into its square, and no further (S338)': () => {
    const world = visit(), { s } = world, tree = chop(world), { i, j } = s.plan.grid.square(tree.x, tree.z);
    assert.ok(tree.down, 'chopped');
    const mid = s.plan.grid.middle(i, j), woods = ([a, b]) => s.blockers.blocked(mid.x + a * S, mid.z + b * S, s.ground.heightAt(mid.x, mid.z));
    const dir = [[1, 0], [0, -1], [0, 1], [-1, 0]].find(woods); // (a side of it the woods go on: the map's trees are not in rows)
    assert.ok(dir, 'woods behind it');
    s.walker.goTo(mid);
    steps(world.place, 600);
    assert.ok(Math.hypot(s.player.position.x - mid.x, s.player.position.z - mid.z) < 15, 'he walks into the chopped square');
    s.walker.goTo({ x: mid.x + dir[0] * 300, z: mid.z + dir[1] * 300 });
    steps(world.place, 600);
    const went = (s.player.position.x - mid.x) * dir[0] + (s.player.position.z - mid.z) * dir[1];
    assert.ok(went < S / 2 + 1, `the woods beyond stop him (${went.toFixed(0)} on)`);
  },
  'the jeep stops a little short of the trees, so no part of it goes into one (S337)': () => {
    const right = { x: 900, z: -380, from: { x: 250, z: -380 } }; // (the right edge below the strip: the ship and trailer are not in the way)
    for (const to of [right, { x: 0, z: 900 }, { x: -100, z: -900 }, { x: 900, z: -900 }, { x: -900, z: 400 }]) {
      const { near, end } = driveTo(to, to.from);
      assert.ok(near >= 0, `the jeep went ${-near} into a tree driving to ${to.x},${to.z}`);
      // (to the left the river stops it first, and behind the yard the map's cliff: mode-farm-valley tests that)
      if (to.x !== -900 && to.z !== 900) assert.ok(end < 40, `it stopped ${end} short of the trees driving to ${to.x},${to.z}: only a little`);
    }
  },
  'the jeep can back away after driving up to the woods': () => {
    const from = { x: 250, z: -380 }, { world, s } = driveTo({ x: 900, z: from.z }, from);
    const { drive, jeep } = s.jeepKit, edge = jeep.position.x;
    drive.goTo(from, { reverse: true });
    steps(world.place, 120);
    assert.ok(jeep.position.x < edge - 100, 'it backs toward the yard');
    assert.ok(closest(s, jeep) >= 0, 'it still clears the trees');
  },
  'driving along the edge of the woods the jeep never goes into a tree (S337)': () => {
    const { world, s } = driveTo({ x: 0, z: 0 });
    const kit = s.jeepKit, { yard } = s.plan;
    let near = Infinity;
    for (const point of [{ x: yard.right - 20, z: yard.back - 20 }, { x: yard.left + 20, z: yard.back - 20 }, { x: yard.right - 20, z: yard.front + 20 }]) {
      for (let i = 0; i < 400; i++) {
        if (i % 10 === 0) kit.steer(point);
        world.place.update(16);
        near = Math.min(near, closest(s, kit.jeep));
      }
    }
    assert.ok(near >= 0, `the jeep went ${-near} into a tree`);
  },
});
