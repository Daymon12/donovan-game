// kit/kid-moves.js and kit/walker.js: which of the locomotion pack's clips he shows for the way he goes and the way he faces.
import fixture from './helpers/fixture.cjs';
import { readFileSync } from 'node:fs';
import { install } from './helpers/fake-babylon.mjs';
const { run, assert } = fixture;
install();
const { moveMix, createTurnSense, easeHold, ARMED, CLIPS, STRIDE, strideMs } = await import('../src/kit/kid-moves.js');
const { GAIT } = await import('../src/kit/gait.js');
const { createWalker } = await import('../src/kit/walker.js');

const total = mix => Object.values(mix).reduce((a, b) => a + b, 0);
const most = mix => Object.entries(mix).sort((a, b) => b[1] - a[1])[0][0];

run({
  'every clip he can show is in his file'() {
    const bytes = readFileSync(new URL('../assets/characters/street-raider.glb', import.meta.url));
    const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString('utf8'));
    const names = gltf.animations.map(a => a.name);
    for (const clip of [...Object.values(CLIPS), ...Object.values(ARMED)]) assert.ok(names.includes(clip), clip);
  },
  'facing one way and going another he strafes or walks backward (S489)'() {
    const go = (rel, pace) => moveMix({ moving: true, rel, speed: pace * GAIT.speed });
    assert.equal(most(go(0, 0.3)), CLIPS.walk); assert.equal(most(go(0, 1)), CLIPS.run);
    assert.equal(most(go(Math.PI / 2, 0.3)), CLIPS.walkRight); assert.equal(most(go(Math.PI / 2, 1)), CLIPS.runRight);
    assert.equal(most(go(-Math.PI / 2, 0.3)), CLIPS.walkLeft); assert.equal(most(go(-Math.PI / 2, 1)), CLIPS.runLeft);
    assert.equal(most(go(Math.PI, 0.3)), CLIPS.walkBack); assert.equal(most(go(Math.PI, 1)), CLIPS.runBack);
    const diagonal = go(Math.PI / 4, 0.2);
    assert.ok(Math.abs(diagonal[CLIPS.walk] - 0.5) < 1e-9 && Math.abs(diagonal[CLIPS.walkRight] - 0.5) < 1e-9, 'half and half on a diagonal');
    for (let a = -7; a < 7; a += 0.3) for (const pace of [0.2, 0.7, 1]) assert.ok(Math.abs(total(go(a, pace)) - 1) < 1e-9);
  },
  'with the rifle out he stands and walks the rifle way and runs as ever, and his feet still cover the ground'() {
    assert.deepEqual(moveMix({ armed: true, busy: true }), { Rifle_Idle: 1 });
    const walk = moveMix({ armed: true, moving: true, rel: Math.PI, speed: 0.03 }), run = moveMix({ armed: true, moving: true, speed: GAIT.speed });
    assert.equal(most(walk), 'Rifle_WalkBack'); assert.equal(most(run), CLIPS.run);
    assert.ok(Math.abs(STRIDE.Rifle_WalkBack.ground / strideMs(walk, 0.03) - 0.03) < 1e-9);
  },
  'standing he looks around, stands still when busy, and steps round as he turns'() {
    assert.deepEqual(moveMix({}), { [CLIPS.look]: 1 });
    assert.deepEqual(moveMix({ busy: true }), { [CLIPS.stand]: 1 });
    const sense = createTurnSense();
    sense.update(0, 16);
    assert.equal(sense.update(0, 16), null, 'not turning');
    assert.equal(sense.update(0.04, 16), CLIPS.turnRight, 'a slow turn to his right');
    for (let i = 0; i < 60; i++) sense.update(0.04, 16);
    assert.equal(sense.update(0.04, 16), null, 'and it ends');
    assert.equal(sense.update(0.04 - 1.5, 16), CLIPS.quickLeft, 'a quick turn to his left');
    const wrap = createTurnSense(); wrap.update(Math.PI - 0.02, 16);
    assert.equal(wrap.update(-Math.PI + 0.02, 16), CLIPS.turnRight, 'past straight behind is still a small turn');
    assert.deepEqual(moveMix({ busy: true, turn: CLIPS.turnLeft }), { [CLIPS.turnLeft]: 1 });
  },
  'an arm or leg eases into a pose and out of it, never all at once'() {
    let k = 0, frames = 0;
    while (k < 1) { const next = easeHold(k, true, 16); assert.ok(next - k < 0.1); k = next; frames++; }
    assert.ok(frames * 16 < 250, 'but soon there');
    assert.ok(easeHold(1, false, 16) > 0.9, 'touching the ground it is still nearly where it was'); assert.equal(easeHold(0, false, 16), 0);
  },
  'the walker says which way he is going, whatever way he is turned to face'() {
    const scene = new BABYLON.Scene({}), node = new BABYLON.TransformNode('walker', scene), walker = createWalker(node);
    walker.goTo({ x: 500, z: 0 }); walker.update(16);
    node.rotation.y = 0; // (the laser turns him)
    assert.ok(Math.abs(node.heading - Math.PI / 2) < 1e-9);
    scene.dispose();
  },
});
