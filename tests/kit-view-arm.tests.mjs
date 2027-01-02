// Tests how the view stays before walls (src/kit/view-arm.js, src/kit/hiders.js) on the real new station: all round its tower on both decks, near and
// far, it never ends up inside or behind a wall, in the open it is not touched, and it comes in quickly and goes out softly.
import { assert } from './helpers/site-world.mjs';
import { fromDisk, ready, X, Y } from './helpers/station-world.mjs';
import { ARM, createViewArm, onArm, placeFor } from '../src/kit/view-arm.js';
import { trianglesOf } from '../src/kit/hiders.js';
import { arraysOf, readPack } from '../src/kit/packed.js';
import { K } from '../src/modes/station/index.js';

// The station's solid parts, in the site's units: what is first between two points.
async function walls(s) {
  const pack = readPack(await fromDisk('assets/station/station.bin'));
  const all = pack.parts.filter(p => p.kind === 'lit' && p.name === 'hull').map(part => {
    const { positions, indices } = arraysOf(part), at = positions.map((v, i) => (i % 3 === 1 ? v - s.floors.base : v) / K);
    return trianglesOf(at, indices);
  });
  return (a, b) => all.reduce((best, w) => { const t = w.hits(a, b); return t !== null && (best === null || t < best) ? t : best; }, null);
}
// The open view of him, facing way, from close behind (site.js), or the far one.
const openOf = ({ x, y, z }, way, close) => (close
  ? { alpha: -Math.PI / 2 - way, beta: 1.37, radius: 6.2 / K, target: { x: x + Math.sin(way) * 45, y: y + 42, z: z + Math.cos(way) * 45 } }
  : { alpha: -2.056, beta: 1.12, radius: 20 / K, target: { x, y, z } });
const footOf = ({ x, y, z }) => ({ x, y: y + ARM.from / K, z }), long = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

const cases = {
  async 'the lines find what an honest try of every triangle finds'() {
    const at = [], n = 400, rnd = i => { const v = Math.sin(i * 12.9898) * 43758.5453; return v - Math.floor(v); };
    for (let i = 0; i < n; i++) {
      const c = [0, 1, 2].map(k => rnd(i * 3 + k) * 20);
      for (let v = 0; v < 3; v++) for (let k = 0; k < 3; k++) at.push(c[k] + rnd(5000 + i * 9 + v * 3 + k) * 3);
    }
    const whole = trianglesOf(at, [...at.keys()].slice(0, n * 3));
    const each = Array.from({ length: n }, (_, i) => trianglesOf(at.slice(i * 9, i * 9 + 9), [0, 1, 2]));
    let met = 0;
    for (let i = 0; i < 300; i++) {
      const [a, b] = [0, 3].map(o => ({ x: rnd(9000 + i * 6 + o) * 30 - 5, y: rnd(9001 + i * 6 + o) * 30 - 5, z: rnd(9002 + i * 6 + o) * 30 - 5 }));
      const all = each.map(w => w.hits(a, b)).filter(t => t !== null), got = whole.hits(a, b);
      assert.ok(all.length ? Math.abs(got - Math.min(...all)) < 1e-5 : got === null, `${i}: ${got}`);
      met += all.length > 0;
    }
    assert.ok(met > 50);
  },
  async 'all round the tower on both decks, near and far, he is in sight and the view is before the wall'() {
    const { s } = await ready(), between = await walls(s), count = { spots: 0, moved: 0, tight: 0 }, bad = [];
    for (const [level, xs, ys] of [['upper', [-17, -3], [-5, 6]], ['lower', [-6, 7], [-7, 8]]]) {
      for (let bx = xs[0]; bx <= xs[1]; bx++) for (let by = ys[0]; by <= ys[1]; by++) {
        const x = (bx - X) / K, z = (by - Y) / K, q = s.floors.at(level, x, z);
        const room = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => s.floors.at(level, x + a * 0.3 / K, z + b * 0.3 / K));
        if (room.some(r => !r || r.solid)) continue; // (he does not fit there)
        for (let h = 0; h < 9; h++) {
          const him = { x, y: q.y, z }, foot = footOf(him), open = openOf(him, h * Math.PI / 4, h < 8);
          const { share, beta, centred } = placeFor(between, foot, open);
          const { eye } = onArm(foot, { ...open, beta }, share, centred), far = long(eye, foot) * K;
          count.spots++;
          count.moved += share < 1;
          count.tight += far < ARM.whole - 0.1;
          if (between(foot, eye) !== null && share < 1) bad.push([level, bx, by, h, far.toFixed(1)].join(' '));
        }
      }
    }
    assert.ok(count.moved > 300, JSON.stringify(count));
    assert.ok(bad.length < count.moved * 0.02, `${bad.length}: ${bad.slice(0, 20).join(', ')} ${JSON.stringify(count)}`);
    assert.ok(count.tight < count.spots * 0.1, JSON.stringify(count));
  },
  async 'in the open the camera is not touched; before a wall it comes in quickly, the way it looks kept, and goes out softly'() {
    const him = { x: 0, y: 0, z: 0 }, target = new BABYLON.Vector3(0, 42, 45), camera = { alpha: -Math.PI / 2, beta: 1.37, radius: 228, target };
    const arm = createViewArm({ meshes: [] }, { camera, who: () => him, close: () => true });
    const was = () => [camera.alpha, camera.beta, camera.radius, target.y, target.z];
    const run = ms => { for (let t = 0; t < ms; t += 16) { arm.before(); arm.after(16); } }, first = was();
    run(600);
    assert.deepEqual(was(), first);
    const wall = (a, b) => (b.z < -120 && a.z > -120 ? (a.z + 120) / (a.z - b.z) : null);
    // (the arm asks its own hiders: a wall 120 behind him)
    arm.hiders.between = wall;
    Object.assign(arm.hiders, { look() {} });
    run(400);
    const eye = target.z - Math.sin(camera.beta) * camera.radius;
    assert.ok(camera.alpha === first[0] && eye > -120 && eye < -60, `${eye}`);
    arm.hiders.between = () => null;
    run(200);
    assert.ok(arm.share < 0.99, 'not at once');
    run(6000);
    arm.before();
    assert.deepEqual(was().map(v => +v.toFixed(6)), first.map(v => +v.toFixed(6)));
  },
};
let failures = 0;
for (const [name, test] of Object.entries(cases)) {
  try { await test(); } catch (error) { failures++; console.error(`not ok: ${name}\n${error.stack}`); }
}
console.log(`${Object.keys(cases).length - failures} of ${Object.keys(cases).length} passed`);
if (failures) process.exitCode = 1;
