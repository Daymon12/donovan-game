// kit/dodge.js, kit/controls/flick.js: a flick of the thumb on the left wheel's top piece rolls him that way; a push only moves him.
import { readFileSync } from 'node:fs';
import fixture from './helpers/fixture.cjs';
import { enter } from './helpers/site-world.mjs';
const { run, assert } = fixture;
const { createFlick, FLICK } = await import('../src/kit/controls/flick.js');
const { ROLL, travelAt } = await import('../src/kit/dodge.js');
const { attachLeftWheel, leftWheelLayout } = await import('../src/kit/controls/main-button.js');
const { AREAS } = await import('../src/kit/controls/areas.js');
const { createWalker } = await import('../src/kit/walker.js');
const { createBlockers } = await import('../src/kit/collide.js');
const { GAIT } = await import('../src/kit/gait.js');

// A thumb that goes through the spots [x, y, ms it takes to get there], read every `every` ms:
// the dodges it sets off, in degrees from straight ahead (right 90).
function thumb(path, every = 16) {
  const flick = createFlick(), out = [];
  let [x, y, t] = [0, 0, 1000];
  flick.down(t);
  for (const [tx, ty, ms] of path) {
    const n = Math.max(1, Math.round(ms / every)), [fx, fy] = [x, y];
    for (let i = 1; i <= n; i++) {
      [x, y, t] = [fx + (tx - fx) * i / n, fy + (ty - fy) * i / n, t + ms / n];
      if (tx === fx && ty === fy) continue; // (a still thumb sends nothing)
      const way = flick.at(x, y, t);
      if (way) out.push(Math.round(Math.atan2(way.x, -way.y) * 36 / Math.PI) * 5);
    }
  }
  return out;
}
const body = (blockers = null, ladders = []) => {
  const node = new BABYLON.TransformNode('kid', new BABYLON.Scene({}));
  return { node, walker: createWalker(node, { tuning: GAIT, blockers, ladders }) };
};
const go = (walker, ms, step = 16) => { for (let t = 0; t < ms; t += step) walker.update(step); };

run({
  'a flick is a dodge that way, any way: from rest, out of a run forward, and on any screen'() {
    for (const every of [8, 16, 33]) {
      for (let a = -150; a <= 180; a += 30) {
        const [x, y] = [Math.sin(a * Math.PI / 180) * 45, -Math.cos(a * Math.PI / 180) * 45];
        assert.deepEqual(thumb([[x, y, 80]], every), [a], `${a} degrees, every ${every} ms`);
        assert.deepEqual(thumb([[0, 0, 400], [x, y, 80]], every), [a], `${a} degrees after resting there`);
      }
      assert.deepEqual(thumb([[0, -40, 250], [0, -40, 400], [0, -85, 80]], every), [0], 'on forward, the stick all the way out already');
      assert.deepEqual(thumb([[0, -40, 250], [0, -40, 400], [50, -40, 80]], every), [90], `running forward, every ${every} ms`);
    }
    assert.deepEqual(thumb([[20, 0, 200], [20, 0, 300], [60, 0, 80]]), [90], 'farther the way he sidesteps already');
    assert.deepEqual(thumb([[-45, 0, 250], [-45, 0, 500], [45, 0, 120]]), [90], 'quickly from one side to the other');
    assert.deepEqual(thumb([[32, -32, 250], [32, -32, 300], [-30, 32, 120]]), [-135], 'and from one corner to the other');
    assert.deepEqual(thumb([[45, 0, 80], [45, 0, 900], [0, 0, 200], [0, 0, 200], [-45, 0, 80]]), [90, -90], 'one each, and another after it');
  },
  'a push, a change of direction and the way back are no dodge'() {
    for (const every of [8, 16, 33]) for (let a = 0; a < 360; a += 30) {
      const [x, y] = [Math.sin(a * Math.PI / 180) * 45, -Math.cos(a * Math.PI / 180) * 45];
      for (const ms of [170, 250, 500]) assert.deepEqual(thumb([[x, y, ms]], every), [], `a push at ${a} in ${ms} ms, every ${every} ms`);
      assert.deepEqual(thumb([[x, y, 250], [x, y, 400], [-x, -y, 340]], every), [], `turned right about from ${a}`);
      assert.deepEqual(thumb([[x, y, 250], [x, y, 300], [0, 0, 60]], every), [], `let back to the middle from ${a}`);
    }
    const ring = Array.from({ length: 24 }, (_, i) => [Math.sin(i * Math.PI / 12) * 45, -Math.cos(i * Math.PI / 12) * 45, i ? 40 : 250]);
    assert.deepEqual(thumb(ring), [], 'round and round at a steady pace');
    assert.deepEqual(thumb([[45, 0, 250], [45, 0, 300], [0, 0, 60]]), [], 'back to the middle');
    assert.deepEqual(thumb([[45, 0, 80], [0, 0, 80]]), [90], 'a flick and back is one');
  },
  'round the middle is a dead zone: no dodge starts in it however quick the thumb is, only once it is clearly out, the way it comes out'() {
    const D = FLICK.dead, near = D * 0.9;
    for (const every of [8, 16, 33]) {
      for (let a = 0; a < 360; a += 30) {
        const [x, y] = [Math.sin(a * Math.PI / 180) * near, -Math.cos(a * Math.PI / 180) * near];
        assert.deepEqual(thumb([[x, y, 40], [-x, -y, 50], [x, y, 50], [0, 0, 30]], every), [], `wiggling at ${a}, every ${every} ms`);
        assert.deepEqual(thumb([[x * 2, y * 2, 250], [x * 2, y * 2, 300], [-x * 0.8, -y * 0.8, 90]], every), [], `let go of past the middle, ${a}`);
      }
      assert.deepEqual(thumb([[-50, 0, 250], [-50, 0, 300], [50, 0, 120]], every), [90], 'right across it');
    }
    const flick = createFlick(); let out = null, t = 0;
    flick.down(0);
    for (let x = 4; !out && x < 90; x += 4) { out = flick.at(x, 0, t += 8); if (out) assert.ok(x >= D && x < D + 5, `at ${x}`); }
    assert.ok(out?.x > 0.99, 'as soon as it is out');
  },
  'the sidestep starts at once: the stick gets every move of a flick, and the flick only says which side'() {
    const listeners = {}, log = [], l = leftWheelLayout(AREAS.left, 1180, 820);
    let clock = 0;
    const target = { clientWidth: 1180, clientHeight: 820, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1180, height: 820 }),
      addEventListener: (t, fn) => { (listeners[t] ??= []).push(fn); }, removeEventListener() {} };
    const stick = { ready: () => true, down() {}, move: x => (log.push('step'), { x, y: 0 }), up: () => log.push('let go') };
    const strafe = { shown: () => true, down() {}, up() {}, flick: way => log.push(Math.round(way.x)) };
    attachLeftWheel(target, document.createElement('div'), { area: () => AREAS.left, stick: () => stick, tool: () => 'undo', swap() {}, open() {},
      zoom: { shown: () => true }, strafe }, { now: () => clock });
    const fire = (type, x, y) => listeners[type].forEach(fn => fn({ pointerId: 1, clientX: l.x + x * l.k, clientY: l.y - y * l.k,
      stopImmediatePropagation() {} }));
    const slide = (from, to, height, ms) => {
      for (let i = 1; i <= 5; i++) { clock += ms / 5; fire('pointermove', from + (to - from) * i / 5, height); }
    };
    fire('pointerdown', 0, 115); slide(0, 45, 115, 70); fire('pointerup', 45, 115);
    assert.equal(log.filter(x => x === 'step').length, 5); assert.equal(log[0], 'step');
    assert.deepEqual(log.filter(x => x === 1 || x === -1), [1]);
    log.length = 0; clock += 1000;
    fire('pointerdown', 0, 0); slide(0, -45, 0, 70); fire('pointerup', -45, 0);
    assert.ok(!log.includes(-1), 'on the thumbstick itself nothing is new');
  },
  'he rolls that way over the ground and is on his feet again, still facing as he did'() {
    const { node, walker } = body();
    assert.equal(walker.roll(Math.PI / 2), true);
    assert.equal(walker.roll(-Math.PI / 2), false, 'one at a time');
    go(walker, ROLL.ms / 2);
    assert.ok(node.rolling && node.position.x > 60 && node.position.x < 140, 'on his way');
    go(walker, ROLL.ms / 2 + 32);
    assert.ok(!node.rolling && Math.abs(node.position.x - ROLL.far) < 1 && Math.abs(node.position.z) < 1e-6, `${node.position.x}`);
    assert.equal(node.rotation.y, 0);
    assert.equal(travelAt(0), 0); assert.equal(travelAt(1), 1);
  },
  'the stick still held, he runs on out of it; let go in the middle of it, he stops there'() {
    const { node, walker } = body();
    walker.goTo({ x: 9000, z: 0 }); walker.roll(Math.PI / 2); go(walker, ROLL.ms + 16);
    const out = node.position.x;
    go(walker, 96);
    assert.ok(node.position.x - out > GAIT.speed * 96 * 0.8, 'at a run at once');
    walker.stop(); go(walker, 500); walker.goTo({ x: 9000, z: 0 }); walker.roll(Math.PI / 2); walker.stop(); go(walker, ROLL.ms + 16);
    const end = node.position.x; go(walker, 300);
    assert.equal(node.position.x, end);
  },
  'no roll goes through a wall, over an edge, or starts off the floor'() {
    for (const step of [16, 100]) {
      const wall = createBlockers(null, {}); wall.add({ x: 70, z: 0, w: 4, d: 400, h: 200 });
      const a = body(wall); a.walker.roll(Math.PI / 2); go(a.walker, 1000, step);
      assert.ok(a.node.position.x > 20 && a.node.position.x < 70 && !a.node.rolling, `a thin wall: ${a.node.position.x}`);
      const edge = { blocked: () => false, bottomless: x => x > 50, floorAt: () => 0 }, b = body(edge);
      b.walker.roll(Math.PI / 2); go(b.walker, 1000, step);
      assert.ok(b.node.position.x > 30 && b.node.position.x <= 50, `no floor there: ${b.node.position.x}`);
      const deck = { blocked: () => false, floorAt: x => (x > 50 ? 0 : 200) }, c = body(deck);
      c.node.position.y = 200; c.walker.roll(Math.PI / 2); go(c.walker, 1000, step);
      assert.ok(c.node.position.x <= 50 && c.node.position.y === 200, `a deck over the ground: ${c.node.position.x}`);
    }
    const { walker } = body();
    walker.jetpack(true); go(walker, 200);
    assert.equal(walker.roll(0), false, 'not in the air');
  },
  'set down somewhere else, or off on his jetpack, he is out of it'() {
    const { node, walker } = body();
    walker.roll(0); go(walker, 100); node.position.x = 900; go(walker, 32);
    assert.ok(!node.rolling && node.position.x === 900);
    walker.roll(0); go(walker, 100); walker.jetpack(true); go(walker, 32);
    assert.ok(!node.rolling);
  },
  'his file has the clip, it turns him right over, and its numbers are the game’s'() {
    const bytes = readFileSync(new URL('../assets/characters/street-raider.glb', import.meta.url)), n = bytes.readUInt32LE(12);
    const gltf = JSON.parse(bytes.subarray(20, 20 + n).toString('utf8')), clip = gltf.animations.find(a => a.name === ROLL.clip);
    assert.ok(clip);
    const ms = Math.max(...clip.samplers.map(s => gltf.accessors[s.input].max[0])) * 1000;
    assert.ok(ms > ROLL.clipMs + 200, 'and he stands a moment at its end, while it fades out');
    const hips = clip.channels.find(c => gltf.nodes[c.target.node].name === 'Hips' && c.target.path === 'rotation');
    const a = gltf.accessors[clip.samplers[hips.sampler].output], at = 28 + n + gltf.bufferViews[a.bufferView].byteOffset;
    let over = 1;
    for (let i = 0; i < a.count; i++) {
      const [x, z] = [bytes.readFloatLE(at + i * 16), bytes.readFloatLE(at + i * 16 + 8)];
      over = Math.min(over, 1 - 2 * (x * x + z * z)); // (how much of his up still points up)
    }
    assert.ok(over < -0.6, `${over}`);
    assert.ok(FLICK.far / FLICK.ms > 45 / 160, 'a flick is quicker than a brisk push');
  },
  'on the place itself: he rolls the way the thumb went as it is seen, his view and facing stay, and no dodge comes from the jetpack'() {
    const { s, place, scene } = enter(), steps = n => { for (let i = 0; i < n; i++) place.update(16); };
    for (const [x, y, px, pz] of [[1, 0, 0, 1], [-1, 0, 0, -1], [0, -1, -1, 0], [0, 1, 1, 0]]) {
      const at = s.player.position;
      scene.activeCamera = { getTarget: () => ({ x: at.x, y: 0, z: at.z }), position: { x: at.x + 500, y: 300, z: at.z } }; // (looking along -x)
      steps(2);
      const from = { x: at.x, z: at.z }, faced = s.player.rotation.y;
      s.hands.strafe.flick({ x, y });
      assert.ok(Math.abs(Math.sin(s.player.rolling.way) - px) < 1e-6 && Math.abs(Math.cos(s.player.rolling.way) - pz) < 1e-6, `${x}, ${y}`);
      steps(50);
      assert.ok((at.x - from.x) * px + (at.z - from.z) * pz > 20 && !s.player.rolling, `he went there: ${at.x - from.x}, ${at.z - from.z}`);
      assert.equal(s.player.rotation.y, faced);
    }
    s.hands.jet.down(); steps(10); s.hands.strafe.flick({ x: 1, y: 0 });
    assert.ok(!s.player.rolling);
    s.hands.jet.up();
  },
});
