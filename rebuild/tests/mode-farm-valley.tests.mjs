// Tests chicken planet's valley (src/modes/farm/valley.js, its place in land.js and tuning.js, S372): an open meadow in front of the
// forest, cliffs on the left, back and right that stop him, a trail from the meadow by the stream up the foot of the left and back
// cliffs to a flat dirt summit on the back cliff's top; he walks the trail all the way up and onto the summit.
import { run, assert, visit, steps } from './helpers/farm-world.mjs';

const { landPlan, landBlockers } = await import('../src/modes/farm/land.js');
const { STEP } = await import('../src/kit/collide.js');
const { TUNING } = await import('../src/modes/farm/tuning.js');

const V = TUNING.valley;

run({
  'an open meadow lies in front of the forest, as deep as the tuning says (S372)': () => {
    const plan = landPlan(), { meadow, limits } = plan.valley, blocked = landBlockers(plan);
    assert.ok(meadow.back - meadow.front >= V.meadow);
    assert.equal(meadow.front, limits.minZ, 'the meadow runs to the valley\'s front edge');
    assert.ok(plan.trees.every(t => t.z > meadow.back), 'no tree stands in the meadow');
    for (let x = meadow.left + 40; x < meadow.right - 40; x += 211) {
      if (x > plan.stream.left - 20 && x < plan.stream.right + 20) continue; // (the stream runs on through it)
      for (let z = meadow.front + 30; z < meadow.back - 30; z += 173) assert.equal(blocked.blocked(x, z), false, `meadow at ${x},${z}`);
    }
  },
  'cliffs stand on the left, back and right: he cannot walk or jet into them from below': () => {
    const plan = landPlan(), { cliffs } = plan.valley, blocked = landBlockers(plan);
    assert.deepEqual(cliffs.map(c => c.side).sort(), ['back', 'left', 'right']);
    for (const c of cliffs) {
      const x = (c.left + c.right) / 2, z = (c.front + c.back) / 2;
      assert.equal(blocked.blocked(x, z), true, `the ${c.side} cliff`);
      assert.equal(blocked.blocked(x, z, 200), true, `too high to jet onto the ${c.side} cliff`);
      assert.equal(blocked.floorAt(x, z, V.high), V.high, `the ${c.side} cliff's top is ${V.high} up`);
    }
  },
  'the trail starts on the meadow by the stream and climbs gently to the cliff top at the summit': () => {
    const plan = landPlan(), { trail, summit } = plan.valley, blocked = landBlockers(plan);
    assert.ok(trail.start.z < plan.valley.meadow.back && trail.start.z > plan.valley.meadow.front, 'it starts out on the meadow');
    assert.ok(trail.start.x < plan.stream.left, 'beside the stream');
    let y = 0;
    for (const p of trail.points(30)) {
      const up = blocked.floorAt(p.x, p.z, y);
      assert.ok(up >= y - 0.01 && up - y < STEP, `a gentle step at ${p.x.toFixed(0)},${p.z.toFixed(0)}: ${y.toFixed(1)} to ${up.toFixed(1)}`);
      y = up;
    }
    assert.ok(Math.abs(y - V.high) < STEP, `it ends at the cliff top (${y.toFixed(0)})`);
    assert.ok(trail.end.x <= summit.left + 1 && trail.end.x >= summit.left - V.trail, 'it ends at the summit\'s edge');
  },
  'the summit is flat dirt on the back cliff\'s top': () => {
    const plan = landPlan(), { summit, cliffs } = plan.valley, back = cliffs.find(c => c.side === 'back'), blocked = landBlockers(plan);
    assert.ok(summit.front >= back.front && summit.back <= back.back, 'on the back cliff');
    assert.equal(blocked.floorAt((summit.left + summit.right) / 2, (summit.front + summit.back) / 2, V.high), V.high);
    assert.equal(summit.right - summit.left, V.summit.w);
  },
  'he walks up the trail from the meadow to the summit (S372)': () => {
    const world = visit(), { s } = world, { trail, summit } = s.plan.valley;
    s.player.position.set(trail.start.x, 0, trail.start.z - 40);
    for (const to of [trail.corner, trail.end, { x: (summit.left + summit.right) / 2, z: (summit.front + summit.back) / 2 }]) {
      s.walker.goTo(to);
      steps(world.place, 3000);
    }
    const p = s.player.position;
    assert.ok(p.x > summit.left && p.x < summit.right && p.z > summit.front && p.z < summit.back, `on the summit: ${p.x.toFixed(0)},${p.z.toFixed(0)}`);
    assert.ok(Math.abs(p.y - V.high) < 1, `up on the cliff top (${p.y.toFixed(0)})`);
  },
  'the valley is drawn: cliffs, the trail, the summit and the meadow': () => {
    const { scene } = visit();
    for (const name of ['cliff-rock', 'cliff-band', 'cliff-top', 'trail-ledge', 'trail-dirt', 'summit']) {
      assert.ok(scene.meshes.some(m => m.name === name), `${name} is drawn`);
    }
  },
});
