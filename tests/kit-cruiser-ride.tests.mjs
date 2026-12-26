// The owner's riding animation on the kid's real bones and the real bike (src/kit/ride-pose.js, src/kit/cruiser.js, explorer.js, S494):
// he starts beside the bike, sits on the saddle with his hands on the grips and his feet on the pegs, turns his head into the lean, and
// is left standing as himself again afterwards.
import fixture from './helpers/fixture.cjs';
import real from './helpers/real-kid.cjs';
const { assert } = fixture;
const { makeCruiser, leanOf, CRUISER } = await import('../src/kit/cruiser.js');
const { RIDE_CLIPS } = await import('../src/kit/ride-pose.js');

async function rider() {
  const w = await real.kidWorld(), bike = makeCruiser(w.scene);
  assert.equal(await bike.ready, true, bike.error);
  const sit = (at, lean = 0) => { w.person.seated = true; w.person.riding = { at, lean, tip: leanOf(lean) }; bike.lean(lean); w.frames(3); };
  return { ...w, bike, sit };
}
const face = w => { // the way his head faces, as an angle round from straight ahead (right: positive)
  const m = w.find('Head').getWorldMatrix(), way = BABYLON.Vector3.TransformNormal(BABYLON.Axis.Z, m);
  return Math.atan2(way.x, way.z);
};

const cases = {
  async 'his file has the four riding clips, and the bike is his size'() {
    const w = await rider();
    for (const name of Object.values(RIDE_CLIPS)) assert.ok(w.explorer.state.groups.some(g => g.name === name), name);
    const { min, max } = w.bike.getHierarchyBoundingVectors(true, m => m.name !== 'cruiser-touch');
    assert.ok(max.z - min.z > 75 && max.z - min.z < 95, `its length (${(max.z - min.z).toFixed(0)})`);
    assert.ok(max.z < CRUISER.front + 2 && min.z > -CRUISER.rear - 2 && max.x < CRUISER.half + 2, 'the floor it is said to take');
    assert.ok(min.y > -0.5 && min.y < 3, 'it floats just over the floor');
    w.dispose();
  },
  async 'he starts standing on the floor at its left, and ends on the saddle, hands at the grips, feet up on the pegs'() {
    const w = await rider();
    w.sit(0);
    const stood = w.at('Hips'), foot = w.at('Foot.L');
    assert.ok(stood.x < -14 && foot.y < 8, `beside it on the floor (${stood.x.toFixed(1)}, ${foot.y.toFixed(1)})`);
    w.sit(1);
    const hips = w.at('Hips');
    assert.ok(Math.abs(hips.x) < 1.5 && hips.y > 15 && hips.y < 24, `on the saddle (${hips.x.toFixed(1)}, ${hips.y.toFixed(1)})`);
    for (const [side, sign, name] of [['L', -1, 'left'], ['R', 1, 'right']]) {
      const hand = w.at(`Hand.${side}`), ankle = w.at(`Foot.${side}`);
      assert.ok(Math.abs(hand.x - sign * 14.4) < 3.5 && Math.abs(hand.y - 32) < 4, `${name} hand on its grip (${hand.x.toFixed(1)}, ${hand.y.toFixed(1)})`);
      assert.ok(ankle.x * sign > 11 && ankle.y > 10, `${name} foot up on its peg`);
    }
    w.dispose();
  },
  async 'leaning left he turns his head left, leaning right to the right, as far each way, and he tips over with the bike'() {
    const w = await rider();
    w.sit(1, 0); const ahead = face(w), up = w.at('Head');
    w.sit(1, -1); const left = face(w) - ahead, over = w.at('Head');
    w.sit(1, 1); const right = face(w) - ahead;
    const turn = a => Math.atan2(Math.sin(a), Math.cos(a));
    assert.ok(Math.abs(turn(left)) > 0.15 && Math.sign(turn(left)) === -Math.sign(turn(right)), `${turn(left).toFixed(2)} and ${turn(right).toFixed(2)}`);
    assert.ok(over.x < up.x - 6, 'his head goes over to the left with the bike');
    w.dispose();
  },
  async 'turning while he still gets on, his head comes round into the lean as he sits, with no jump at the end'() {
    const w = await rider();
    let last = null, most = 0;
    for (let at = 0.6; at <= 1.05; at += 0.01) {
      w.sit(Math.min(1, at), 1);
      const now = w.find('Head').rotationQuaternion.clone();
      if (last) most = Math.max(most, 2 * Math.acos(Math.min(1, Math.abs(BABYLON.Quaternion.Dot(now, last)))));
      last = now;
    }
    assert.ok(most < 0.08, `his head turns at most ${most.toFixed(3)} a step`);
    w.dispose();
  },
  async 'off the bike he eases back into standing as himself, his body upright and his hips his own'() {
    const w = await rider();
    w.frames(30);
    const before = w.at('Hips');
    w.sit(1, 1);
    w.person.seated = false; w.person.riding = null;
    w.frames(60);
    assert.ok(w.at('Hips').subtract(before).length() < 1.5, 'standing where he stands');
    assert.equal(w.explorer.state.visual.rotation.z, 0);
    assert.equal(w.explorer.state.visual.position.length(), 0);
    w.dispose();
  },
};
let failures = 0;
for (const [name, test] of Object.entries(cases)) {
  try { await test(); } catch (error) { failures++; console.error(`not ok: ${name}\n${error.stack}`); }
}
console.log(`${Object.keys(cases).length - failures} of ${Object.keys(cases).length} passed`);
if (failures) process.exitCode = 1;
