// kit/gait.js, kit/kid-moves.js and kit/walker.js: his feet keep up with the ground, he speeds up and slows down, and swings round.
import fixture from './helpers/fixture.cjs';
import { install } from './helpers/fake-babylon.mjs';
const { run, assert } = fixture;
install();
const { GAIT, turnToward, createPush, sideways } = await import('../src/kit/gait.js');
const { CLIPS, STRIDE, strideMs, moveMix } = await import('../src/kit/kid-moves.js');
const { createWalker } = await import('../src/kit/walker.js');

const setup = () => {
  const scene = new BABYLON.Scene({}), node = new BABYLON.TransformNode('walker', scene);
  return { scene, node, walker: createWalker(node, { tuning: GAIT }) };
};
const speeds = (walker, node, n) => Array.from({ length: n }, () => {
  const { x, z } = node.position; walker.update(16); return Math.hypot(node.position.x - x, node.position.z - z) / 16;
});

run({
  'a step covers the ground he covers: no skating at any pace he walks or runs'() {
    for (const pace of [0.25, 0.4, 0.6, 0.8, 1]) for (const rel of [0, 0.3, Math.PI / 4, Math.PI / 2, 2.5, Math.PI]) {
      const speed = pace * GAIT.speed * sideways(rel), mix = moveMix({ moving: true, speed, rel }), ms = strideMs(mix, speed);
      const along = [[CLIPS.walk, 0, 1], [CLIPS.run, 0, 1], [CLIPS.walkBack, 0, -1], [CLIPS.runBack, 0, -1], [CLIPS.walkLeft, -1, 0],
        [CLIPS.runLeft, -1, 0], [CLIPS.walkRight, 1, 0], [CLIPS.runRight, 1, 0]];
      const sum = i => along.reduce((t, a) => t + (mix[a[0]] ?? 0) * STRIDE[a[0]].ground * a[i], 0);
      assert.ok(Math.abs(Math.hypot(sum(1), sum(2)) / ms - speed) < speed * 0.02, `speed ${speed}, rel ${rel}`);
      const faster = STRIDE[CLIPS.run].ms / ms;
      assert.ok(faster < 2.4, `his legs never go silly fast (${faster.toFixed(2)} at ${speed})`);
    }
  },
  'standing against something, his legs slow right down but never stop or run backward'() {
    assert.ok(strideMs({ [CLIPS.run]: 1 }, 0) < 3000 && strideMs({ [CLIPS.run]: 1 }, 0) > 0);
    assert.ok(strideMs({ [CLIPS.run]: 0.5, [CLIPS.runBack]: 0.5 }, 0.18) >= 300, 'half way between forward and back');
  },
  'he speeds up over a moment, a small cushion, and slides to a stop when the stick is let go'() {
    const { scene, node, walker } = setup();
    walker.goTo({ x: 0, z: 5000 });
    const up = speeds(walker, node, 30);
    assert.ok(up[0] > 0 && up[0] < GAIT.speed * 0.3, 'not at full speed at once'); assert.ok(Math.abs(up[29] - GAIT.speed) < 1e-6);
    assert.ok(up.findIndex(v => v > GAIT.speed * 0.95) * 16 <= 360, 'up to a run in about a third of a second');
    walker.stop();
    const down = speeds(walker, node, 30);
    assert.ok(down[0] > GAIT.speed * 0.6 && down[29] === 0, 'he eases to a stop, and does stop');
    scene.dispose();
  },
  'turning round he swings instead of snapping, and is round within a moment'() {
    const { scene, node, walker } = setup();
    walker.goTo({ x: 0, z: 5000 }); speeds(walker, node, 30);
    walker.goTo({ x: 0, z: -5000 });
    let last = node.rotation.y, most = 0;
    for (let i = 0; i < 40; i++) {
      walker.update(16);
      most = Math.max(most, Math.abs(Math.atan2(Math.sin(node.rotation.y - last), Math.cos(node.rotation.y - last)))); last = node.rotation.y;
      if (i === 25) assert.ok(Math.cos(node.rotation.y - Math.PI) > 0.97, 'round in under half a second');
    }
    assert.ok(most <= GAIT.turn * 16 + 1e-9, `never more than his turning speed in a frame (${most})`);
    assert.ok(Math.abs(turnToward(3, -3, 16, GAIT.turn) - 3) < 0.29 && turnToward(3, -3, 16, GAIT.turn) > 3, 'the short way round');
    assert.equal(turnToward(0, 0.01, 16, GAIT.turn), 0.01);
    scene.dispose();
  },
  'he still gets exactly where he is sent, stops there, and is not carried on after being moved'() {
    const { scene, node, walker } = setup();
    let there = 0; walker.goTo({ x: 130, z: 40 }, () => { there++; });
    speeds(walker, node, 120);
    assert.equal(there, 1); assert.deepEqual([node.position.x, node.position.z], [130, 40]);
    walker.goTo({ x: 5000, z: 40 }); speeds(walker, node, 20);
    node.position.x = 0; walker.stop(); // (set down somewhere else: the ship, a seat)
    assert.equal(speeds(walker, node, 1)[0], 0, 'no push left over');
    scene.dispose();
    const push = createPush(); push.toward(1, 0, 0.18, 16); push.stop();
    assert.deepEqual(push.toward(0, 0, 0, 16), { x: 0, z: 0 });
  },
});
