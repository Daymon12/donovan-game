// Tests the clearing on chicken planet that was the zombies' (land.js, S283): as big as the yard, about 500 ft off in the forest; and that
// no zombies live on the planet any more: they are in their capsule on the big ship (tests/kit-site-zombies.tests.mjs).
import { run, assert, visit, steps } from './helpers/farm-world.mjs';

const { landPlan, clearingSquares } = await import('../src/modes/farm/land.js');
const { TUNING } = await import('../src/modes/farm/tuning.js');
const { HEIGHT } = await import('../src/kit/person.js');

const S = TUNING.tile;
const inside = (a, p) => p.x > a.left && p.x < a.right && p.z > a.front && p.z < a.back;
const s0 = plan => plan.strip.front - 2 * S; // (beside the strip to the yard)
const middle = a => ({ x: (a.left + a.right) / 2, z: (a.front + a.back) / 2 });

run({
  'the zombie area is a clearing as big as the yard, cut out of the forest about 500 ft from the yard (S283)': () => {
    const plan = landPlan(), [c] = plan.clearings, { yard } = plan;
    assert.equal(c.right - c.left, yard.right - yard.left);
    assert.equal(c.back - c.front, yard.back - yard.front);
    const feet = Math.hypot(middle(c).x - middle(yard).x, middle(c).z - middle(yard).z) / (HEIGHT / TUNING.clearing.playerFeet);
    assert.ok(Math.abs(feet - 500) < S / 10, `${Math.round(feet)} ft away`);
    assert.ok(!plan.trees.some(t => inside(c, t)), 'no tree stands in it (rocks may: the map has some, S406)');
    for (const side of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const at = { x: middle(c).x + side[0] * (c.right - c.left) * 0.6, z: middle(c).z + side[1] * (c.back - c.front) * 0.6 };
      if (side[0] < 0) at.z = s0(plan); // (on its yard side the strip from the yard comes in, S333: the forest beside it)
      assert.ok(plan.trees.some(t => Math.hypot(t.x - at.x, t.z - at.z) < 2 * S), `forest round it ${side}`);
    }
    const sq = clearingSquares();
    assert.ok(plan.grid.paintable(sq.i + 3, sq.j + 3), 'it is open ground, no tree or rock on it');
    assert.ok(plan.open(middle(c).x, middle(c).z) && plan.open(0, 0) && !plan.open(c.left - 2 * S, middle(c).z));
  },
  'the map\'s ground reaches past the forest on every side, the far side of the zombie area too (S397)': () => {
    const { s } = visit(), { limits, clearings: [c] } = s.plan;
    for (const x of [limits.minX + 1, c.right + 60, limits.maxX - 1]) {
      for (const z of [limits.minZ + 1, 0, limits.maxZ - 1]) assert.ok(s.ground.colourAt({ x, z }), `ground at ${x}, ${z}`);
    }
  },
  'no zombies live here: nothing for a gun to hit, and none come': () => {
    const { s, place } = visit();
    steps(place, 2000);
    assert.deepEqual(s.enemies(), []);
    assert.ok(!s.scene?.transformNodes?.some?.(n => n.name === 'zombie'));
  },
});
