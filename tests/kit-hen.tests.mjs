// Tests the owner's chicken models in the game (kit/hen.js, kit/hen-model.js) with the real files in the real Babylon, no screen: the right
// model and feathers for each chicken, one copy of the shapes and colours for all of them, one draw each and no bones of its own, the size the owner chose,
// walking, running and pecking, growing up, and nothing left behind.
import { readFileSync } from 'node:fs';
import fixture from './helpers/fixture.cjs';
import './helpers/real-kid.cjs'; // (the real Babylon, reading the real files)

const { run, assert } = fixture;
const { makeHen, henLook, FEATHERS, HATCHES, METRE } = await import('../src/kit/hen.js');
const { NEAR } = await import('../src/kit/hen-model.js');
const { lightModel } = await import('../src/kit/controls/touch.js');

const engine = new BABYLON.NullEngine(), scene = new BABYLON.Scene(engine);
engine.getCaps().maxVertexUniformVectors = 256; // (a phone's)
const settle = () => new Promise(done => setTimeout(done, 5));
scene.activeCamera = new BABYLON.FreeCamera('eye', new BABYLON.Vector3(0, 60, -200), scene);
scene.useConstantAnimationDeltaTime = true;
const frames = (hen, n, each = () => [false]) => { for (let i = 0; i < n; i++) { hen.animateHen(16, ...each(i)); scene.render(); } };
const drawn = hen => [...hen.getChildMeshes()].filter(m => m.getTotalVertices() > 0 && m.visibility > 0);
// Its corners as the graphics chip puts them: each moved by the bones' matrices in the row of the pose it shows.
const posed = mesh => {
  const { texture, animationParameters: { z: row } } = mesh.bakedVertexAnimationManager, wide = texture.getSize().width * 4;
  const all = texture._texture._bufferView, at = mesh.getVerticesData('position'), out = new Float32Array(at.length);
  const bones = mesh.getVerticesData('matricesIndices'), weights = mesh.getVerticesData('matricesWeights');
  for (let v = 0; v < at.length / 3; v++) {
    for (let k = 0; k < 4; k++) {
      const w = weights[v * 4 + k], m = row * wide + bones[v * 4 + k] * 16;
      const [x, y, z] = at.slice(v * 3, v * 3 + 3);
      if (w) for (let c = 0; c < 3; c++) out[v * 3 + c] += w * (x * all[m + c] + y * all[m + 4 + c] + z * all[m + 8 + c] + all[m + 12 + c]);
    }
  }
  return out;
};
const tall = hen => {
  let lo = Infinity, hi = -Infinity;
  for (const mesh of drawn(hen)) {
    const at = posed(mesh), world = mesh.computeWorldMatrix(true), p = new BABYLON.Vector3();
    for (let i = 0; i < at.length; i += 3) {
      BABYLON.Vector3.TransformCoordinatesFromFloatsToRef(at[i], at[i + 1], at[i + 2], world, p);
      [lo, hi] = [Math.min(lo, p.y), Math.max(hi, p.y)];
    }
  }
  return { lo, hi };
};

const plain = [0, 1, 2, 3, 4, 5, 6].map(color => makeHen(scene, { color }));
const twin = makeHen(scene, { color: 1 }), farmer = makeHen(scene, { color: 3, farmer: true, soldier: true });
const soldier = makeHen(scene, { color: 0, soldier: true, xp: 18 }), growing = { color: 4, age: 0 }, chick = makeHen(scene, growing);
const all = [...plain, twin, farmer, soldier, chick], ok = await Promise.all(all.map(hen => hen.ready));
frames(twin, 5);
const sizes = { hen: tall(twin), chick: tall(chick) };
const boss = makeHen(scene, { id: 'a', crew: 'a', color: 1 }), aide = makeHen(scene, { id: 'b', crew: 'a', color: 1 });
await Promise.all([boss.ready, aide.ready]);
frames(boss, 5);
frames(aide, 5);
const ranks = { boss: tall(boss).hi, aide: tall(aide).hi };
boss.dispose();
aide.dispose();

// Up to its hen's day, then a hen.
growing.age = 0.99;
frames(chick, 2);
const nearly = tall(chick);
growing.age = 1;
chick.animateHen(16);
const while1 = drawn(chick).map(m => m.name);
await chick.ready;
await settle();
const after1 = drawn(chick).map(m => m.name);
// A job: the same chicken gets its hat.
const worker = { color: 1, age: 1 }, working = makeHen(scene, worker);
await working.ready;
worker.farmer = true;
working.animateHen(16);
await working.ready;
await settle();
const hatted = drawn(working).map(m => m.name);
working.dispose();
// Gone before its file is in: nothing comes later.
const short = makeHen(scene, { color: 0 });
short.dispose();
const late = await short.ready;

run({
  "a squad's leader is a little bigger than its followers": () => {
    assert.ok(ranks.boss > ranks.aide * 1.15 && ranks.boss < ranks.aide * 1.3, `${ranks.boss} ${ranks.aide}`);
  },
  'each chicken has its own model: a chick, a hen, a farmer, a soldier; a farmer first, and a chick has no job yet': () => {
    assert.equal(henLook({ age: 0.4, soldier: true }).model, 'chick');
    assert.equal(henLook({ color: 1 }).model, 'hen');
    assert.equal(henLook({ farmer: true, soldier: true }).model, 'farmer');
    assert.equal(henLook({ soldier: true }).model, 'military');
    assert.equal(henLook().model, 'hen');
  },
  'its feathers are the nearest to its own colour in the save, every colour has some, and chicks hatch in each kind': () => {
    assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(color => henLook({ color }).feathers),
      ['white', 'rust', 'white', 'gold', 'cocoa', 'white', 'rust', 'white']);
    assert.deepEqual(HATCHES.map(color => FEATHERS[color]).sort(), ['cocoa', 'gold', 'rust', 'white']);
  },
  'every file loads and shows, facing +z': () => {
    assert.deepEqual(ok, all.map(() => true), all.map(hen => hen.body.error).join());
    const mesh = twin.body.meshes.find(m => m.name === 'Chicken_Near'), at = posed(mesh), world = mesh.computeWorldMatrix(true), z = [];
    for (let i = 0; i < at.length; i += 3) z.push(BABYLON.Vector3.TransformCoordinates(BABYLON.Vector3.FromArray(at, i), world));
    const top = Math.max(...z.map(p => p.y)), tail = z.filter(p => p.y > top * 0.3 && p.y < top * 0.6);
    assert.ok(Math.min(...tail.map(p => p.z)) < -6, 'its tail behind');
  },
  'they are the size the owner chose: a hen 0.6 m, a chick under half of it, feet on the ground': () => {
    assert.ok(Math.abs(sizes.hen.hi / METRE - 0.6) < 0.03, `${sizes.hen.hi / METRE} m`);
    assert.ok(Math.abs(sizes.chick.hi / METRE - 0.28) < 0.02, `${sizes.chick.hi / METRE} m`);
    for (const { lo } of Object.values(sizes)) assert.ok(Math.abs(lo) < 0.6, `its feet at ${lo}`);
  },
  'all share one shape and one set of colours, and each is one draw, posed by itself with no bones to work out (30 on a phone)': () => {
    const [a, b] = [plain[1], twin].map(hen => hen.body.meshes);
    a.forEach((mesh, i) => assert.ok(mesh.geometry === b[i].geometry && mesh.material === b[i].material));
    assert.equal(plain[6].body.meshes[0].material, a[0].material, 'one material for every rust hen');
    assert.notEqual(plain[0].body.meshes[0].material, a[0].material);
    assert.notEqual(a[0].bakedVertexAnimationManager, b[0].bakedVertexAnimationManager);
    assert.equal(a[0].bakedVertexAnimationManager.texture, b[0].bakedVertexAnimationManager.texture);
    assert.deepEqual([scene.skeletons.length, scene.animationGroups.length], [0, 0]);
    assert.equal(new Set(all.flatMap(hen => hen.body.meshes).map(m => m.material.bumpTexture)).size, 3,
      'one relief picture a model (the chick is a hen by now)');
  },
  'far off it is the light shape, near by the fine one': () => {
    const near = twin.body.meshes.find(m => m.name === 'Chicken_Near'), far = twin.body.meshes.find(m => m.name === 'Chicken_Far');
    const eye = scene.activeCamera, at = z => { eye.position.set(0, 10, z); eye.computeWorldMatrix(true); return near.getLOD(eye); };
    assert.equal(at(-NEAR * 0.7), near);
    assert.equal(at(-NEAR * 1.5), far);
    assert.ok(far.getTotalIndices() / 3 <= 3300, 'at most 3300 triangles each');
    eye.position.set(0, 60, -200);
  },
  'it stands, pecks now and then, walks, and runs when scared or going fast': () => {
    const seen = new Set(), hen = plain[0];
    frames(hen, 1500, () => { seen.add(hen.body.clip); return [false]; });
    assert.ok(seen.has('Idle') && seen.has('Peck'), [...seen].join());
    frames(hen, 30, i => { hen.position.x = i * 0.35; return [true]; });
    assert.equal(hen.body.clip, 'Walk');
    frames(hen, 30, i => { hen.position.x = i * 3.2; return [true]; });
    assert.equal(hen.body.clip, 'Run', 'catching up with him');
    frames(hen, 30, () => [false]);
    assert.ok(!['Walk', 'Run'].includes(hen.body.clip), 'and it stands again');
    frames(hen, 8, () => [true, true]);
    assert.equal(hen.body.clip, 'Run');
    assert.ok(hen.getChildTransformNodes(true)[0].position.y > 0, 'scared, it hops along');
  },
  'marching, all show the same step at the same moment, and at attention they stand still and only look about when told': () => {
    const pair = [soldier, farmer], pose = hen => hen.body.meshes[0].bakedVertexAnimationManager.animationParameters.z;
    const march = cycles => pair.map(hen => { hen.marchHen(16, cycles); return pose(hen); });
    const [a, b] = march(3.25);
    assert.equal(soldier.body.clip, 'Walk');
    assert.equal(a, b, 'in step');
    assert.notEqual(march(3.6)[0], a);
    assert.equal(march(4.25)[0], a, 'round again');
    const seen = new Set();
    for (let i = 0; i < 1500; i++) { march(null); seen.add(soldier.body.clip); }
    assert.deepEqual([...seen], ['Idle']);
    soldier.look();
    march(null);
    assert.equal(soldier.body.clip, 'LookAround');
    for (let i = 0; i < 300; i++) march(null);
    assert.equal(soldier.body.clip, 'Idle');
  },
  'strolling, a foot on the ground stays on its spot and the other is lifted: it does not float (tools/blender/hen-steps.py)': () => {
    for (const [hen, pace, gait] of [[plain[2], 0.022 * 16, 'Walk'], [farmer, 0.022 * 16, 'Walk'], [soldier, 0.055 * 16, 'Run']]) {
      const mesh = hen.body.meshes.find(m => m.name.endsWith('_Near'));
      let last = null, slid = 0, went = 0, lifted = 0;
      hen.position.set(0, 0, 0);
      const feet = posed(mesh).reduce((all, v, i, at) => (i % 3 === 1 && v < 0.012 ? [...all, (i - 1) / 3] : all), []);
      frames(hen, 150, i => {
        hen.position.z += pace;
        if (i < 5) return [true];
        const at = posed(mesh), world = mesh.computeWorldMatrix(true);
        const now = feet.map(v => BABYLON.Vector3.TransformCoordinates(BABYLON.Vector3.FromArray(at, v * 3), world));
        const down = now.map((p, k) => [p.y, k]).sort((a, b) => a[0] - b[0])[0][1];
        if (last && last[down].y < 0.9) { slid += Math.abs(now[down].z - last[down].z); went += pace; }
        lifted = Math.max(lifted, ...now.map(p => p.y));
        last = now;
        return [true];
      });
      assert.equal(hen.body.clip, gait);
      assert.ok(went > 20 && slid < went * (gait === 'Walk' ? 0.35 : 0.6), // (running, both feet are off the ground a while)
        `slid ${slid.toFixed(1)} of ${went.toFixed(1)}`);
      assert.ok(lifted > 0.04 * METRE, `a foot lifted ${lifted / METRE} m`);
    }
  },
  'a chick grows bigger as it lives, then it is a hen, and a chicken with a new job gets its hat, never gone in between': () => {
    assert.ok(nearly.hi > sizes.chick.hi * 1.4 && nearly.hi < sizes.hen.hi, `${nearly.hi} the day before`);
    assert.ok(while1.length > 0, 'still drawn while the hen loads');
    assert.deepEqual(after1.sort(), ['Chicken_Far', 'Chicken_Near'], after1.join());
    assert.deepEqual(hatted.sort(), ['ChickenFarmer_Far', 'ChickenFarmer_Near']);
  },
  'a finger finds its touch box, bigger than it is, and only the one touched lights up': () => {
    const box = twin.getChildMeshes().find(m => m.name === 'hen-touch');
    assert.ok(box.isPickable && box.visibility === 0 && twin.body.meshes.every(m => !m.isPickable));
    assert.ok(box.getBoundingInfo().boundingBox.extendSize.y * 2 > sizes.hen.hi);
    lightModel(scene, twin, 1);
    assert.ok(twin.body.meshes.every(m => m.renderOverlay) && plain[1].body.meshes.every(m => !m.renderOverlay));
    lightModel(scene, twin, 0);
    assert.ok(twin.body.meshes.every(m => !m.renderOverlay));
  },
  'taken away it leaves nothing behind, and one gone before its file came in never comes': () => {
    assert.equal(late, false);
    all.forEach(hen => hen.dispose());
    assert.deepEqual([scene.meshes.length, scene.skeletons.length, scene.animationGroups.length], [0, 0, 0]);
  },
  'the models stay small enough for a phone': () => {
    for (const file of ['chicken', 'chick', 'chicken-farmer', 'chicken-military']) {
      assert.ok(readFileSync(new URL(`../assets/chickens/${file}.glb`, import.meta.url)).length < 2.1e6, file);
    }
  },
});
