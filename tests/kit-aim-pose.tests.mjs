// kit/aim-pose.js: how far round, up and down he aims, and the turn that brings his arm onto the aim. The pose itself, on his real
// bones, is tested in kit-kid-aim.tests.mjs.
import fixture from './helpers/fixture.cjs';
import { install } from './helpers/fake-babylon.mjs';
const { run, assert } = fixture;
install();
const { HOLDS, STANCE, aimWay, createAimPose, turnFrom } = await import('../src/kit/aim-pose.js');

const len = v => Math.hypot(v.x, v.y, v.z), near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
const ahead = { x: 0, y: 0, z: 1 }, side = { x: 1, y: 0, z: 0 };

run({
  'he aims no further round, up or down than his arms can go; his body turns the rest'() {
    const w = (x, y, z) => aimWay({ x, y, z }, ahead, side), yaw = v => Math.atan2(v.x, v.z), pitch = v => Math.asin(v.y);
    assert.ok(near(len(w(3, 2, 5)), 1)); assert.ok(near(yaw(w(1, 0, 5)), Math.atan2(1, 5)));
    assert.ok(Math.abs(yaw(w(50, 0, -50))) <= STANCE.yaw + 1e-9, 'something behind him');
    assert.ok(pitch(w(0, -100, 5)) >= -STANCE.down - 1e-9 && pitch(w(0, 100, 5)) <= STANCE.up + 1e-9);
    assert.ok(Object.values(w(0, 0, 0)).every(Number.isFinite), 'a target on top of him');
  },
  'the turn from one way to another is about the line square to both, and nothing when they are the same'() {
    const { axis, angle } = turnFrom({ x: 0, y: 0, z: 2 }, { x: 3, y: 0, z: 0 });
    assert.ok(near(axis.y, 1) && near(angle, Math.PI / 2));
    assert.equal(turnFrom(ahead, ahead).angle, 0);
  },
  'without his bones or the aiming clip there is no pose, and nothing breaks'() {
    assert.equal(createAimPose(() => undefined, {}, {}), null);
    assert.equal(createAimPose(() => undefined, {}, { pose: { targetedAnimations: [] } }, HOLDS.rifle), null);
  },
});
