// kit/aim-pose.js: how he holds the wrist device out: arms that reach, elbows that bend the right way, and no arm inside his body.
import fixture from './helpers/fixture.cjs';
import { install } from './helpers/fake-babylon.mjs';
const { run, assert } = fixture;
install();
const { STANCE, elbowAt, aimWay, stance } = await import('../src/kit/aim-pose.js');

const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }), len = v => Math.hypot(v.x, v.y, v.z);
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
// His own sizes in the game: shoulders, upper arm, forearm (he faces +z, his left is -x).
const left = { x: -4.4, y: 39.1, z: -0.5 }, right = { x: 4.4, y: 39.1, z: -0.5 }, UPPER = 7.3, FORE = 6.3;
const ahead = { x: 0, y: 0, z: 1 }, side = { x: 1, y: 0, z: 0 };

run({
  'an elbow sits where both halves of the arm meet, on the side it should bend to'() {
    const hand = { x: 2, y: 33, z: 8 }, elbow = elbowAt(right, hand, UPPER, FORE, { x: 0.5, y: -1, z: 0 });
    assert.ok(near(len(sub(elbow, right)), UPPER) && near(len(sub(hand, elbow)), FORE));
    assert.ok(elbow.y < (right.y + hand.y) / 2, 'down, not up');
    const far = elbowAt(right, { x: 4.4, y: 39.1, z: 90 }, UPPER, FORE, { x: 0, y: -1, z: 0 });
    assert.ok(near(len(sub(far, right)), UPPER) && Object.values(far).every(Number.isFinite), 'out of reach: a straight arm');
  },
  'the laser arm points where he aims, held out in front and clear of his body, up, level and down'() {
    for (const pitch of [-0.8, -0.3, 0, 0.5]) {
      const way = { x: 0, y: Math.sin(pitch), z: Math.cos(pitch) }, s = stance(left, right, way, ahead, side, UPPER, FORE);
      const fore = sub(s.leftHand, s.leftElbow);
      assert.ok(near((fore.x * way.x + fore.y * way.y + fore.z * way.z) / FORE, 1), 'his forearm, and the device on it, lie along the laser');
      assert.ok(near(len(sub(s.leftElbow, left)), UPPER), 'his upper arm keeps its length');
      for (const joint of ['leftElbow', 'leftHand', 'rightElbow', 'rightHand']) {
        const p = s[joint], inside = Math.abs(p.x) < 4.5 && p.z < 2 && p.y < 41;
        assert.ok(!inside, `${joint} is not in his body at ${pitch} (${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)})`);
      }
      const brace = sub(s.rightHand, s.leftElbow), along = (brace.x * fore.x + brace.y * fore.y + brace.z * fore.z) / FORE;
      assert.ok(along > 0 && along < FORE && len(brace) < FORE, 'his right hand is at that forearm, steadying it');
      assert.ok(len(sub(s.rightHand, right)) <= UPPER + FORE, 'and can reach it');
    }
  },
  'he aims no further round, up or down than his arms can go; his body turns the rest'() {
    const w = (x, y, z) => aimWay({ x, y, z }, ahead, side), yaw = v => Math.atan2(v.x, v.z), pitch = v => Math.asin(v.y);
    assert.ok(near(len(w(3, 2, 5)), 1)); assert.ok(near(yaw(w(1, 0, 5)), Math.atan2(1, 5)));
    assert.ok(Math.abs(yaw(w(50, 0, -50))) <= STANCE.yaw + 1e-9, 'something behind him');
    assert.ok(pitch(w(0, -100, 5)) >= -STANCE.down - 1e-9 && pitch(w(0, 100, 5)) <= STANCE.up + 1e-9);
    assert.ok(Object.values(w(0, 0, 0)).every(Number.isFinite), 'a target on top of him');
  },
});
