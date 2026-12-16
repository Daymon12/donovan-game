// Behaviour checks for kit/explorer.js, kit/person.js and core/assets.js: greeting, interruption, loading again and late-load disposal.
import fixture from './helpers/fixture.cjs';
import { readFileSync, readdirSync } from 'node:fs';
import { install } from './helpers/fake-babylon.mjs';
const { assert } = fixture;
const live = install();
const { attachExplorer, faceCamera } = await import('../src/kit/explorer.js');
const { GAIT } = await import('../src/kit/gait.js');
const { STRIDE } = await import('../src/kit/kid-moves.js');
const { loadModel } = await import('../src/core/assets.js');

const observable = () => ({
  fns: [], add(fn) { this.fns.push(fn); return fn; },
  remove(fn) { this.fns = this.fns.filter(f => f !== fn); },
  notify() { for (const fn of this.fns) fn(); },
});
function setup(loader) {
  const scene = new BABYLON.Scene({});
  scene.activeCamera = { position: { x: 100, y: 100, z: 0 } };
  scene.onAfterAnimationsObservable = observable();
  const person = new BABYLON.TransformNode('player', scene);
  person.jacket = { diffuseColor: BABYLON.Color3.FromHexString('#123456') };
  BABYLON.SceneLoader = { LoadAssetContainerAsync: loader };
  return { scene, person };
}
function container() {
  const bone = { rotationQuaternion: 'his own pose' };
  const clips = ['Explorer_Wave', 'Explorer_Idle', 'Explorer_Walk_InPlace', 'Kid_Walk', 'Kid_Run', 'Explorer_Scan', 'Kid_Idle', 'Kid_Blink',
    'Kid_Stand', 'Kid_Strafe_Run_Right', 'Kid_Turn90_Right', 'Kid_Jump'].map(name => ({
    name, from: 0, to: name === 'Kid_Run' ? 21 : name === 'Kid_Walk' ? 29 : 120, weight: -1, speedRatio: 1, onAnimationGroupEndObservable: observable(),
    targetedAnimations: [{ target: bone, animation: { targetProperty: 'rotationQuaternion' } }],
    start(loop) { this.loop = loop; this.playing = true; }, stop() { this.playing = false; }, goToFrame(frame, weighted) {
      assert.ok(Number.isFinite(frame), `${name} starts at a real frame, or his bones are lost and he vanishes`);
      this.went = frame;
      this.weighted = !!weighted;
      bone.rotationQuaternion = `${name} alone`; // (as Babylon does)
    },
  }));
  return { bone, meshes: [{ parent: null }], transformNodes: [], materials: [], animationGroups: clips,
    addAllToScene() { this.added = true; }, dispose() { this.disposed = true; } };
}
// The kid's file itself (S419): the clips the game plays and the bones it poses and hangs the scanner on.
function glbJson(file) {
  const bytes = readFileSync(new URL(`../${file}`, import.meta.url)), length = bytes.readUInt32LE(12);
  return JSON.parse(bytes.subarray(20, 20 + length).toString('utf8'));
}
const cases = {
  'Cruiser Kid has the player clips, a wrist scanner, and two jetpack nozzles'() {
    const gltf = glbJson('assets/characters/cruiser-kid.glb'), names = gltf.nodes.map(node => node.name);
    for (const clip of ['Explorer_Wave', 'Explorer_Idle', 'Kid_Walk', 'Kid_Run', 'Explorer_Scan', 'Kid_Aim'])
      assert.ok(gltf.animations.some(a => a.name === clip), `${clip} is in cruiser-kid.glb`);
    for (const bone of ['Head', 'LeftArm', 'RightArm', 'LeftUpLeg', 'RightUpLeg', 'LeftForeArm']) assert.ok(names.includes(`mixamorig:${bone}`), bone);
    assert.equal(gltf.skins.length, 1);
    for (const mesh of gltf.meshes) for (const p of mesh.primitives)
      assert.ok(!('COLOR_0' in p.attributes), `${mesh.name}: no leftover vertex paint (it reddens his face)`);
    assert.ok(names.includes('Cruiser_Kid_Body'), 'the Cruiser Kid mesh is present');
    assert.ok(!gltf.materials.some(m => m.name === 'Explorer | Clear helmet dome'), 'Cruiser Kid goes without a helmet');
    for (const name of ['Scanner | Cyan emitter', 'Scanner | Blue projector diode', 'Scanner | Glowing teal trim', 'Outfit | Slate jacket'])
      assert.ok(gltf.materials.some(m => m.name === name), `${name}: the game lights or colours it`);
    assert.ok(!gltf.animations.some(a => /mixamo|\.001$|Before_Pack|shots/.test(a.name)), 'no leftover clips');
    const emitter = gltf.nodes.findIndex(node => node.name === 'Scanner_Emitter');
    const arm = gltf.nodes.find(node => node.name === 'mixamorig:LeftForeArm').children;
    assert.ok(arm.includes(emitter), 'the laser rides his left forearm');
    for (const part of ['Cruiser_Wrist_Scanner', 'Scanner_Blaster']) assert.ok(arm.includes(names.indexOf(part)), `${part} is on it too`);
    assert.ok(gltf.nodes[names.indexOf('Scanner_Blaster')].children.includes(names.indexOf('Scanner_Pulse')), 'the flash is at the blaster\'s muzzle');
    const spine = gltf.nodes.find(node => node.name === 'mixamorig:Spine1');
    for (const side of ['Left', 'Right']) {
      const nozzle = gltf.nodes.findIndex(node => node.name === `Jet_Nozzle_${side}`);
      assert.ok(spine.children.includes(nozzle), `${side} nozzle moves with his jetpack`);
    }
  },
  async 'the first clip faces the camera, waves once, then idles'() {
    const model = container();
    let requested;
    const { scene, person } = setup(async (_, url) => { requested = url; return model; });
    const explorer = attachExplorer(person, scene, 60);
    assert.equal(await explorer.ready, true);
    assert.equal(requested, 'assets/characters/cruiser-kid.glb');
    explorer.update();
    assert.equal(explorer.state.current, 'Explorer_Wave');
    assert.equal(model.animationGroups[0].loop, false);
    assert.ok(Math.abs(person.rotation.y - Math.PI / 2) < 0.001);
    model.animationGroups[0].onAnimationGroupEndObservable.notify();
    explorer.update(); explorer.update();
    assert.equal(explorer.state.current, 'move'); assert.equal(model.animationGroups.find(g => g.name === 'Kid_Idle').weight, 1, 'after the wave, he idles');
    person.dispose(); scene.dispose();
  },
  async 'walking and gameplay actions interrupt the greeting immediately'() {
    const { scene, person } = setup(async () => container());
    const explorer = attachExplorer(person, scene, 60);
    await explorer.ready; explorer.update();
    explorer.pose(true, false); explorer.update();
    assert.equal(explorer.state.waving, false);
    explorer.pose(false, false); person.pointing = true;
    assert.equal(explorer.wave(), false);
    explorer.update();
    assert.equal(explorer.state.waving, false);
    person.dispose(); scene.dispose();
  },
  async 'a light push walks, a full push runs, and he blends smoothly between them; standing, he idles (S422)'() {
    const model = container(), { scene, person } = setup(async () => model);
    const explorer = attachExplorer(person, scene, 60), clip = name => model.animationGroups.find(g => g.name === name);
    await explorer.ready; explorer.update(); model.animationGroups[0].onAnimationGroupEndObservable.notify();
    const frames = (n, pace, moving = true) => { for (let i = 0; i < n; i++) { explorer.pose(moving, false);
      if (moving) person.position.z += pace * GAIT.speed * 16;
      explorer.update(16);
    } };
    frames(60, 0.2);
    assert.ok(clip('Kid_Walk').weight > 0.99 && clip('Kid_Run').weight < 0.01, 'a light push: he walks');
    assert.ok(clip('Kid_Walk').playing && clip('Kid_Walk').loop && !clip('Kid_Run').playing, 'only what shows is playing');
    model.bone.rotationQuaternion = 'his own pose';
    while (!clip('Kid_Run').playing) frames(1, 1);
    assert.equal(model.bone.rotationQuaternion, 'his own pose', 'a clip joining in never shows alone, not for one frame (a jolt)');
    assert.equal(clip('Kid_Run').weighted, false, 'nor is it handed to the mix early: counted twice he flickers bigger, at 0 he vanishes');
    const mid = clip('Kid_Run').weight;
    assert.ok(mid > 0 && mid < 0.5, `no snap: the run fades in (${mid})`);
    frames(60, 1);
    assert.ok(clip('Kid_Run').weight > 0.99 && clip('Kid_Walk').weight < 0.01, 'a full push: he runs');
    const { ms, ground } = STRIDE.Kid_Run, over = ground * clip('Kid_Run').speedRatio / ms;
    assert.ok(Math.abs(over - GAIT.speed) < 0.003, `running, his steps cover the ground he covers (${over})`);
    frames(4, 0.6);
    const w = model.animationGroups.filter(g => g.playing && g.name !== 'Kid_Blink').reduce((sum, g) => sum + g.weight, 0);
    assert.ok(Math.abs(w - 1) < 1e-6, 'the weights always add up to one');
    frames(60, 0, false);
    assert.ok(clip('Kid_Idle').weight > 0.99, 'standing still: he idles');
    person.dispose(); scene.dispose();
  },
  async 'on the jetpack he only stands, up, hovering and down: no falling animation, and his limbs are left to the clip (S492)'() {
    const model = container(), { scene, person } = setup(async () => model);
    const explorer = attachExplorer(person, scene, 60), clip = name => model.animationGroups.find(g => g.name === name);
    await explorer.ready; explorer.update(); model.animationGroups[0].onAnimationGroupEndObservable.notify();
    person.flame = { isEnabled: () => true };
    let before = 1;
    for (let i = 0; i < 90; i++) {
      explorer.pose(false, true); explorer.update(16);
      assert.ok(!clip('Kid_Jump').playing, `no jump clip (frame ${i})`);
      assert.ok(explorer.state.limbs.every(limb => !limb.hold), 'no hanging pose');
      const now = clip('Kid_Idle').weight;
      if (i) assert.ok(before - now < 0.2, 'he eases into standing, no snap');
      before = now;
    }
    assert.ok(clip('Kid_Stand').weight > 0.99);
    person.dispose(); scene.dispose();
  },
  'his own face and eyes carry the blink, the wide eyes and the looks, apart, so neither clip moves the other (S487, S488)'() {
    const gltf = glbJson('assets/characters/cruiser-kid.glb');
    const shapes = name => gltf.meshes[gltf.nodes.find(node => node.name === name).mesh].extras.targetNames;
    assert.deepEqual(shapes('Cruiser_Kid_Face'), ['Blink_Half', 'Blink_Closed', 'Eyes_Wide']);
    assert.deepEqual(shapes('Cruiser_Kid_Eyes'), ['Look_Left', 'Look_Right']);
    const moved = clip => gltf.animations.find(a => a.name === clip).channels.map(c => c.target)
      .filter(t => t.path === 'weights').map(t => gltf.nodes[t.node].name);
    assert.deepEqual(moved('Kid_Blink'), ['Cruiser_Kid_Face']); assert.deepEqual(moved('Kid_Idle'), ['Cruiser_Kid_Eyes']);
    for (const mesh of gltf.meshes) assert.ok((mesh.weights ?? []).every(w => w === 0), 'at rest he wears his normal, relaxed face');
  },
  async 'left alone he looks around from the start of the clip; busy hands or a seat keep him still; he blinks throughout (S487)'() {
    const model = container(), { scene, person } = setup(async () => model);
    const explorer = attachExplorer(person, scene, 60), clip = name => model.animationGroups.find(g => g.name === name);
    await explorer.ready; explorer.update();
    assert.ok(clip('Kid_Blink').playing && clip('Kid_Blink').loop, 'he blinks while he waves');
    const frames = moving => { for (let i = 0; i < 120; i++) { explorer.pose(moving, false);
      if (moving) person.position.z += GAIT.speed * 16;
      explorer.update(16);
    } };
    frames(true);
    assert.ok(clip('Kid_Blink').playing, 'and while he runs');
    clip('Kid_Idle').went = null; frames(false);
    assert.equal(clip('Kid_Idle').went, 0, 'stopping starts the idle over, so he never stops mid-look');
    for (const busy of ['carrying', 'pointing', 'seated']) {
      person[busy] = true; frames(false);
      assert.ok(clip('Kid_Stand').weight > 0.99 && !clip('Kid_Idle').playing, `${busy}: no looking around`);
      person[busy] = false; frames(false);
      assert.ok(clip('Kid_Idle').weight > 0.99, 'then he looks around again');
    }
    person.dispose(); scene.dispose();
  },
  async 'aiming one way and running another he strafes; turning on the spot he steps round (S489)'() {
    const model = container(), { scene, person } = setup(async () => model);
    const explorer = attachExplorer(person, scene, 60), clip = name => model.animationGroups.find(g => g.name === name);
    await explorer.ready; explorer.update();
    person.pointing = true; person.rotation.y = 0; person.heading = Math.PI / 2;
    for (let i = 0; i < 60; i++) { explorer.pose(true, false); person.position.x += GAIT.speed * 16; explorer.update(16); }
    assert.ok(clip('Kid_Strafe_Run_Right').weight > 0.99 && !clip('Kid_Run').playing, 'facing up, going right: a right strafe');
    for (let i = 0; i < 60; i++) { explorer.pose(false, false); explorer.update(16); }
    assert.ok(clip('Kid_Stand').weight > 0.99);
    person.rotation.y = 1.5; explorer.update(16);
    assert.ok(clip('Kid_Turn90_Right').playing, 'a quick turn');
    person.dispose(); scene.dispose();
  },
  'his face, hands, arms and legs are one skin colour'() {
    const gltf = glbJson('assets/characters/cruiser-kid.glb'), colour = m => (m.pbrMetallicRoughness.baseColorFactor ?? [1, 1, 1, 1]).join();
    const used = name => gltf.meshes[gltf.nodes.find(n => n.name === name).mesh].primitives.map(p => gltf.materials[p.material]);
    const skin = used('Cruiser_Kid_Body').find(m => m.name === 'Warm peach | skin');
    assert.ok(used('Cruiser_Kid_Face').includes(skin), 'his face is the skin of his arms and legs');
    assert.ok(!used('Cruiser_Kid_Body').some(m => colour(m) === '1,1,1,1'), 'nothing is left plain white (his hands were)');
  },
  async 'every seat shows the kid, sitting: the jeep and tractor drivers and the ship pilot (S427)'() {
    const { seatedPerson } = await import('../src/kit/person.js');
    const { makeJeep } = await import('../src/kit/jeep.js');
    const scene = new BABYLON.Scene({}); scene.onAfterAnimationsObservable = observable();
    BABYLON.SceneLoader = { LoadAssetContainerAsync: async () => container() };
    const seated = seatedPerson(scene);
    assert.ok(seated.explorer && seated.seated, 'the kid, flagged as sitting');
    assert.ok(seated.legs.every(l => l.rotation.x === -1.3) && seated.arms.every(a => a.rotation.x === -1), 'knees up, hands forward');
    assert.ok(makeJeep(scene).driver.explorer, 'the jeep\'s driver is the kid');
    scene.dispose();
  },
  async 'he is the only character: while his file loads nothing stands in for him, so no old figure flashes'() {
    const { makePerson } = await import('../src/kit/person.js');
    const scene = new BABYLON.Scene({}); scene.onAfterAnimationsObservable = observable();
    let finish;
    BABYLON.SceneLoader = { LoadAssetContainerAsync: () => new Promise(resolve => { finish = resolve; }) };
    const before = live.meshes, person = makePerson(scene);
    assert.ok(person.explorer, 'every person is the kid');
    assert.equal(live.meshes - before, person.jetFlames.length, 'only his two flames are drawn, and they are off');
    assert.equal(person.flame.enabled, false);
    finish(container()); assert.equal(await person.explorer.ready, true);
    person.dispose(); scene.dispose();
    const files = readdirSync(new URL('../assets/characters/', import.meta.url)).filter(f => /\.(glb|blend)$/.test(f));
    assert.ok(files.every(f => f.startsWith('cruiser-kid')), `no other character's files: ${files}`);
  },
  async 'a load that fails is tried again; one that never works says why'() {
    let calls = 0;
    const once = setup(async () => { if (++calls === 1) throw Error('wifi dropped'); return container(); });
    const explorer = attachExplorer(once.person, once.scene, 60, { retryMs: 0 });
    assert.equal(await explorer.ready, true); assert.equal(calls, 2);
    once.person.dispose(); once.scene.dispose();
    const never = setup(async () => { throw Error('offline asset missing'); });
    const gone = attachExplorer(never.person, never.scene, 60, { retryMs: 0 });
    assert.equal(await gone.ready, false);
    assert.match(gone.state.error, /offline asset missing/);
    never.person.dispose(); never.scene.dispose();
  },
  async 'leaving before loading completes disposes the late model'() {
    let finish;
    const model = container();
    const { scene, person } = setup(() => new Promise(resolve => { finish = resolve; }));
    const explorer = attachExplorer(person, scene, 60);
    person.dispose(); finish(model);
    assert.equal(await explorer.ready, false);
    assert.equal(model.disposed, true);
    assert.equal(model.added, undefined);
    scene.dispose();
  },
  async 'models cannot fetch outside the bundled asset directory'() {
    await assert.rejects(loadModel('https://example.com/player.glb', {}), /not under assets/);
    const { scene, person } = setup(async () => null);
    faceCamera(person, null);
    assert.equal(person.rotation.y, 0);
    person.dispose(); scene.dispose();
  },
};
let failures = 0;
for (const [name, test] of Object.entries(cases)) {
  try { await test(); } catch (error) { failures++; console.error(`not ok: ${name}\n${error.stack}`); }
}
console.log(`${Object.keys(cases).length - failures} of ${Object.keys(cases).length} passed`);
if (failures) process.exitCode = 1;
