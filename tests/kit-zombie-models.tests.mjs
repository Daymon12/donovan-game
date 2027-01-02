// Tests the owner's zombie models in the game (kit/zombie.js, kit/baked-model.js) with the real files in the real Babylon, no screen: all five
// load and share their shapes, stand about on their feet, walk without sliding, get up off the ground, light up when hit, and leave nothing behind.
import { readFileSync } from 'node:fs';
import fixture from './helpers/fixture.cjs';
import './helpers/real-kid.cjs'; // (the real Babylon, reading the real files)

const { run, assert } = fixture;
const { makeZombie, LOOKS } = await import('../src/kit/zombie.js');
const { HEIGHT } = await import('../src/kit/person.js');

const engine = new BABYLON.NullEngine(), scene = new BABYLON.Scene(engine), METRE = HEIGHT / 1.65;
engine.getCaps().maxVertexUniformVectors = 256; // (a phone's)
scene.activeCamera = new BABYLON.FreeCamera('eye', new BABYLON.Vector3(0, 60, -200), scene);
const kinds = Object.keys(LOOKS), all = kinds.map(kind => makeZombie(scene, kind)), twin = makeZombie(scene, 'zombie-normal');
const ok = await Promise.all([...all, twin].map(z => z.ready));
// Where the graphics chip puts each corner of its fine shape now (metres from where it stands), and the corners of each foot.
const baked = z => z.meshes[0].bakedVertexAnimationManager, row = z => baked(z).animationParameters.z;
const corners = z => {
  const mesh = z.meshes.find(m => m.name.endsWith('_Far')), { texture } = baked(z), wide = texture.getSize().width * 4, m = texture._texture._bufferView;
  const at = mesh.getVerticesData('position'), bones = mesh.getVerticesData('matricesIndices'), weights = mesh.getVerticesData('matricesWeights');
  const world = mesh.computeWorldMatrix(true), out = [], p = new BABYLON.Vector3();
  for (let v = 0; v < at.length / 3; v++) {
    const [x, y, zz] = at.slice(v * 3, v * 3 + 3), to = [0, 0, 0];
    for (let k = 0; k < 4; k++) {
      const w = weights[v * 4 + k], o = row(z) * wide + bones[v * 4 + k] * 16;
      if (w) for (let c = 0; c < 3; c++) to[c] += w * (x * m[o + c] + y * m[o + 4 + c] + zz * m[o + 8 + c] + m[o + 12 + c]);
    }
    BABYLON.Vector3.TransformCoordinatesFromFloatsToRef(...to, world, p);
    out.push([p.x / METRE, p.y / METRE, p.z / METRE]);
  }
  return out;
};
// The bone that holds each corner most.
const holds = z => {
  const mesh = z.meshes.find(m => m.name.endsWith('_Far')), bones = mesh.getVerticesData('matricesIndices');
  const weights = mesh.getVerticesData('matricesWeights');
  return Array.from({ length: bones.length / 4 }, (_, v) => {
    const most = [0, 1, 2, 3].reduce((a, b) => (weights[v * 4 + b] > weights[v * 4 + a] ? b : a));
    return mesh.skeleton.bones[bones[v * 4 + most]].name;
  });
};
const reach = z => { const ys = corners(z).map(p => p[1]); return { lo: Math.min(...ys), hi: Math.max(...ys) }; };
const live = (z, ms, speed = 0, more = {}, each = () => {}) => { for (let t = 0; t < ms; t += 16) { z.animateZombie(16, speed, more); each(t); } };

run({
  'all five load, each the fine shape and the light one, sharing one copy': () => {
    assert.ok(ok.every(Boolean), all.map(z => z.error).join());
    for (const { file, feet } of Object.values(LOOKS)) {
      const raw = readFileSync(new URL(`../${file}`, import.meta.url)), j = JSON.parse(raw.subarray(20, 20 + raw.readUInt32LE(12)));
      const own = j.nodes.find(n => n.extras).extras;
      assert.deepEqual([own.walk_speed_m_per_s, own.run_speed_m_per_s], [feet.Walk, feet.Run], file);
    }
    for (const z of all) assert.equal(z.meshes.length, 2, z.kind);
    assert.ok(twin.meshes[0].geometry === all[0].meshes[0].geometry && twin.meshes[0].material === all[0].meshes[0].material);
  },
  'standing about, each is on its feet at its own size, moving a little, the main boss the tallest': () => {
    const tall = {};
    for (const z of all) {
      const rows = new Set();
      live(z, 1500, 0, {}, () => rows.add(row(z)));
      const { lo, hi } = reach(z);
      assert.ok(['Idle', 'Look'].includes(z.moving) && rows.size > 20, z.kind);
      assert.ok(Math.abs(lo) < 0.05, `${z.kind} on the ground: ${lo}`);
      assert.ok(hi < z.look.tall * 1.1 && hi > z.look.tall * 0.65, `${z.kind} ${hi}`);
      tall[z.kind] = hi;
    }
    assert.ok(tall['zombie-boss'] > tall['zombie-medium'] && tall['zombie-medium'] > tall['zombie-normal'], JSON.stringify(tall));
  },
  'a foot on the ground holds while the body goes over it, walking and hurrying, and no foot goes under': () => {
    for (const z of all) {
      const foot = holds(z);
      for (const [gait, feet] of Object.entries(z.look.feet)) {
        const speed = feet * METRE / 1000, hurry = gait === 'Run', slips = [];
        live(z, 1000, speed, { hurry });
        assert.equal(z.moving, gait);
        let was = null;
        live(z, 1600, speed, { hurry }, t => {
          if (t % 32) return;
          const now = corners(z);
          const down = was && now.map((p, i) => i).filter(i => now[i][1] < 0.02 && was[i][1] < 0.02);
          const slip = side => {
            const own = down?.filter(i => foot[i] === side) ?? [];
            return own.length > 2 ? Math.abs(own.reduce((n, i) => n + now[i][2] - was[i][2], 0) / own.length / 0.032 + feet) : Infinity;
          };
          assert.ok(Math.min(...now.map(p => p[1])) > -0.05, `${z.kind} ${gait} goes under`);
          const least = Math.min(slip('Foot.L'), slip('Foot.R')); // (some drag the other foot after them)
          if (least < Infinity) slips.push(least);
          was = now;
        });
        const slip = slips.sort((a, b) => a - b)[slips.length >> 1]; // (the usual; the main boss's boots only just touch down, running)
        assert.ok(slips.length > 8 && slip < Math.max(0.12, feet * (feet > 4 ? 0.35 : 0.2)), `${z.kind} ${gait} slips ${slip.toFixed(3)} m/s of ${feet}`);
      }
    }
  },
  'on the ground it lies low, and gets up onto its feet': () => {
    for (const z of all) {
      live(z, 400, 0, { up: 0 });
      const flat = reach(z);
      assert.ok(z.moving === 'GetUp' && flat.hi < z.look.tall * 0.66 && Math.abs(flat.lo) < 0.08, `${z.kind} ${JSON.stringify(flat)}`);
      live(z, 400, 0, { up: 1 });
      const up = reach(z);
      assert.ok(up.hi > z.look.tall * 0.65 && Math.abs(up.lo) < 0.05, `${z.kind} ${JSON.stringify(up)}`);
    }
  },
  'sniffing the air it holds its nose up and swings its head; only the bosses roar, and the second shoves': () => {
    for (const z of all) {
      const spots = [];
      live(z, 3900, 0, { act: 'Idle' });
      const still = reach(z).hi;
      live(z, 3900, 0, { act: 'Sniff' }, t => { if (t % 480 === 0) spots.push(reach(z).hi); });
      assert.ok(z.moving === 'Sniff' && Math.abs(Math.max(...spots) - still) < 0.5, z.kind);
      for (const act of ['Roar', 'Shove', 'Stomp']) {
        live(z, 600, 0, { act });
        const boss = z.kind === 'zombie-medium' || z.kind === 'zombie-boss';
        const can = act === 'Shove' ? true : act === 'Stomp' ? boss : boss || z.kind === 'zombie-fast';
        assert.equal(z.moving === act, can, `${z.kind} ${act}`);
        live(z, 300, 0, { act: 'Idle' });
      }
    }
  },
  'one movement goes over into the next without a jump, on a picture of its own': () => {
    const speed = twin.look.feet.Walk * METRE / 1000, shared = baked(all[0]).texture;
    live(twin, 2000);
    assert.ok(baked(twin).texture === shared);
    let was = corners(twin), most = 0;
    live(twin, 1200, speed, {}, () => {
      const now = corners(twin);
      most = Math.max(most, ...now.map((p, i) => Math.hypot(...p.map((n, c) => n - was[i][c]))));
      was = now;
    });
    assert.ok(twin.moving === 'Walk' && baked(twin).texture === shared && baked(all[0]).texture === shared);
    assert.ok(most < 0.12, `the most a corner moved in a moment: ${most}`);
  },
  'hit, it alone lights up white': () => {
    twin.flash(true);
    assert.ok(twin.meshes.every(m => m.renderOverlay) && all[0].meshes.every(m => !m.renderOverlay));
    twin.flash(false);
    assert.ok(twin.meshes.every(m => !m.renderOverlay));
  },
  'small enough for a phone, and gone without a trace': () => {
    for (const { file } of Object.values(LOOKS)) assert.ok(readFileSync(new URL(`../${file}`, import.meta.url)).length < 1.4e6, file);
    [...all, twin].forEach(z => z.dispose());
    assert.equal(scene.meshes.length, 0);
  },
});
