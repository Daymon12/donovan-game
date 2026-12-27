// Tests the owner's zombie models in the game (kit/zombie.js, kit/baked-model.js) with the real files in the real Babylon, no screen: all five
// load and share their shapes, stand on their feet, walk as quick as they go, light up when hit, and leave nothing behind.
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
const row = z => z.meshes[0].bakedVertexAnimationManager.animationParameters.z;
// Its corners as the graphics chip puts them, how low and how high.
const reach = z => {
  const mesh = z.meshes.find(m => m.name.endsWith('_Near')), { texture } = mesh.bakedVertexAnimationManager, wide = texture.getSize().width * 4;
  const m = texture._texture._bufferView, at = mesh.getVerticesData('position'), p = new BABYLON.Vector3();
  const bones = mesh.getVerticesData('matricesIndices'), weights = mesh.getVerticesData('matricesWeights'), world = mesh.computeWorldMatrix(true);
  let [lo, hi] = [Infinity, -Infinity];
  for (let v = 0; v < at.length / 3; v++) {
    const [x, y, zz] = at.slice(v * 3, v * 3 + 3), out = [0, 0, 0];
    for (let k = 0; k < 4; k++) {
      const w = weights[v * 4 + k], o = row(z) * wide + bones[v * 4 + k] * 16;
      if (w) for (let c = 0; c < 3; c++) out[c] += w * (x * m[o + c] + y * m[o + 4 + c] + zz * m[o + 8 + c] + m[o + 12 + c]);
    }
    BABYLON.Vector3.TransformCoordinatesFromFloatsToRef(...out, world, p);
    [lo, hi] = [Math.min(lo, p.y), Math.max(hi, p.y)];
  }
  return { lo: lo / METRE, hi: hi / METRE };
};

run({
  'all five load, each the fine shape and the light one, sharing one copy': () => {
    assert.ok(ok.every(Boolean), all.map(z => z.error).join());
    for (const z of all) assert.equal(z.meshes.length, 2, z.kind);
    assert.ok(twin.meshes[0].geometry === all[0].meshes[0].geometry && twin.meshes[0].material === all[0].meshes[0].material);
  },
  'standing they come to rest on their feet, each at its own size, the main boss the tallest': () => {
    const tall = {};
    for (const z of all) {
      for (let i = 0; i < 400; i++) z.animateZombie(16, 0);
      const was = row(z), { lo, hi } = reach(z);
      z.animateZombie(16, 0);
      assert.equal(row(z), was, `${z.kind} stands still`);
      assert.ok(Math.abs(lo) < 0.16, `${z.kind} on the ground: ${lo}`);
      assert.ok(hi > 1.3 && hi < z.look.tall * 1.25 && hi > z.look.tall * 0.7, `${z.kind} ${hi}`);
      tall[z.kind] = hi;
    }
    assert.ok(tall['zombie-boss'] > tall['zombie-medium'] && tall['zombie-medium'] > tall['zombie-normal'], JSON.stringify(tall));
  },
  'walking, its steps go as quick as it does': () => {
    const poses = speed => {
      const seen = new Set();
      for (let i = 0; i < 40; i++) { twin.animateZombie(16, speed); seen.add(row(twin)); }
      return seen.size;
    };
    const own = twin.look.feet * METRE / 1000;
    assert.ok(poses(own) > 10 && poses(own * 2) > poses(own) * 1.4);
  },
  'hit, it alone lights up white': () => {
    twin.flash(true);
    assert.ok(twin.meshes.every(m => m.renderOverlay) && all[0].meshes.every(m => !m.renderOverlay));
    twin.flash(false);
    assert.ok(twin.meshes.every(m => !m.renderOverlay));
  },
  'small enough for a phone, and gone without a trace': () => {
    for (const { file } of Object.values(LOOKS)) assert.ok(readFileSync(new URL(`../${file}`, import.meta.url)).length < 1.3e6, file);
    [...all, twin].forEach(z => z.dispose());
    assert.equal(scene.meshes.length, 0);
  },
});
