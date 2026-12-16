// Tests chicken planet's valley (src/modes/farm/valley.js, its place in land.js and tuning.js, S372) on the map made in Blender
// (S397, S410): an open meadow in front of the forest; the ground is the Blender model, drawn as made; its cliffs stop him walking
// up them, and jetting above one he comes down on its top.
import { run, assert, visit, steps } from './helpers/farm-world.mjs';

const { landPlan, landBlockers } = await import('../src/modes/farm/land.js');
const { STEP } = await import('../src/kit/collide.js');
const { TUNING } = await import('../src/modes/farm/tuning.js');

const V = TUNING.valley;
// Going left from the yard along a line with no tree on the way, the first spot where the ground rises more than a step in one
// move: the foot of a cliff.
function cliffFoot(s) {
  for (let z = -300; z <= 300; z += 30) {
    for (let x = 0; x > -3000; x -= 5) {
      if (s.plan.treeAt(x, z) || s.plan.treeAt(x - 60, z)) break;
      if (s.ground.heightAt(x - 5, z) - s.ground.heightAt(x, z) > STEP) return { x, z };
    }
  }
  throw Error('no cliff left of the yard');
}

run({
  'an open meadow lies in front of the forest, as deep as the tuning says (S372)': () => {
    const plan = landPlan(), { meadow, limits } = plan.valley, blocked = landBlockers(plan);
    assert.ok(meadow.back - meadow.front >= V.meadow);
    assert.equal(meadow.front, limits.minZ, 'the meadow runs to the valley\'s front edge');
    assert.ok(plan.trees.every(t => t.z > meadow.back), 'no tree stands in the meadow');
    for (let x = meadow.left + 40; x < meadow.right - 40; x += 211) {
      for (let z = meadow.front + 30; z < meadow.back - 30; z += 173) assert.equal(blocked.blocked(x, z), false, `meadow at ${x},${z}`);
    }
  },
  'the ground is the Blender model, drawn as made (S397, S410)': () => {
    const { scene, s } = visit();
    assert.ok(scene.meshes.filter(m => m.name.startsWith('ground-') && m.isGround).length > 10, 'its chunks are drawn');
    assert.equal(s.ground.colourAt({ x: 0, z: 0 }), 'tan', 'the yard is the map\'s tan');
    assert.equal(s.ground.heightAt(0, 0), 0);
  },
  'a cliff stops him walking up it; jetting above its top he comes down on it (S372)': () => {
    const world = visit(), { s } = world, foot = cliffFoot(s), { z } = foot, top = s.ground.heightAt(foot.x - 60, z);
    assert.ok(top > 100, `a real cliff (${top.toFixed(0)} high)`);
    assert.equal(s.blockers.blocked(foot.x - 10, z, 0), true, 'from its foot it is a wall');
    assert.equal(s.blockers.blocked(foot.x - 60, z, top + 1), false, 'above its top it is open');
    assert.ok(Math.abs(s.blockers.floorAt(foot.x - 60, z, top + 1) - top) < 1, 'and its top is ground to land on');
    s.player.position.set(foot.x + 60, s.ground.heightAt(foot.x + 60, z), z);
    s.walker.goTo({ x: foot.x - 200, z });
    steps(world.place, 600);
    assert.ok(s.player.position.x > foot.x - 10, `walking, he stops at its foot (${s.player.position.x.toFixed(0)})`);
  },
});
