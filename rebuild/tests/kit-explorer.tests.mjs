// Behaviour checks for kit/explorer.js, kit/person.js and core/assets.js: greeting, interruption, fallback and late-load disposal.
import fixture from './helpers/fixture.cjs';
import { readFileSync } from 'node:fs';
import { install } from './helpers/fake-babylon.mjs';
const { assert } = fixture;
install();
const { attachExplorer, faceCamera } = await import('../src/kit/explorer.js');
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
  const fallback = { setEnabled(value) { this.enabled = value; } };
  person.getChildMeshes = () => [fallback];
  BABYLON.SceneLoader = { LoadAssetContainerAsync: loader };
  return { scene, person, fallback };
}
function container() {
  const clips = ['Explorer_Wave', 'Explorer_Idle', 'Explorer_Walk_InPlace', 'Kid_Walk', 'Kid_Run', 'Explorer_Scan'].map(name => ({
    name, from: 0, to: name === 'Kid_Run' ? 21 : name === 'Kid_Walk' ? 29 : 120, weight: -1, speedRatio: 1, onAnimationGroupEndObservable: observable(),
    start(loop) { this.loop = loop; this.playing = true; }, stop() { this.playing = false; }, goToFrame() {},
  }));
  return { meshes: [{ parent: null }], transformNodes: [], materials: [], animationGroups: clips,
    addAllToScene() { this.added = true; }, dispose() { this.disposed = true; } };
}
// The kid's file itself (S419): the clips the game plays and the bones it poses and hangs the scanner on.
function glbJson(file) {
  const bytes = readFileSync(new URL(`../${file}`, import.meta.url)), length = bytes.readUInt32LE(12);
  return JSON.parse(bytes.subarray(20, 20 + length).toString('utf8'));
}
const cases = {
  'the kid is the main character: rigged, with the wave, idle, run and scan clips, his dome helmet and the scanner on his left forearm'() {
    const gltf = glbJson('assets/characters/kid.glb'), names = gltf.nodes.map(node => node.name);
    for (const clip of ['Explorer_Wave', 'Explorer_Idle', 'Kid_Run', 'Explorer_Scan'])
      assert.ok(gltf.animations.some(a => a.name === clip), `${clip} is in kid.glb`);
    for (const bone of ['Head', 'LeftArm', 'RightArm', 'LeftUpLeg', 'RightUpLeg', 'LeftForeArm']) assert.ok(names.includes(`mixamorig:${bone}`), bone);
    assert.equal(gltf.skins.length, 1);
    assert.ok(gltf.materials.some(m => m.name === 'Explorer | Clear helmet dome'), 'the dome helmet (S420)');
    assert.ok(gltf.materials.some(m => m.name === 'Explorer | Scanner cyan'), 'the wrist scanner\'s lens (S420)');
    assert.ok(!gltf.animations.some(a => /mixamo|\.001$/.test(a.name)), 'no leftover clips');
    const emitter = gltf.nodes.findIndex(node => node.name === 'Scanner_Emitter');
    assert.ok(gltf.nodes.find(node => node.name === 'mixamorig:LeftForeArm').children.includes(emitter), 'the scanner rides his left forearm');
  },
  async 'the first clip faces the camera, waves once, then idles'() {
    const model = container();
    let requested;
    const { scene, person, fallback } = setup(async (_, url) => { requested = url; return model; });
    const explorer = attachExplorer(person, scene, 60);
    assert.equal(await explorer.ready, true);
    assert.equal(requested, 'assets/characters/kid.glb');
    assert.equal(fallback.enabled, false);
    explorer.update();
    assert.equal(explorer.state.current, 'Explorer_Wave');
    assert.equal(model.animationGroups[0].loop, false);
    assert.ok(Math.abs(person.rotation.y - Math.PI / 2) < 0.001);
    model.animationGroups[0].onAnimationGroupEndObservable.notify();
    explorer.update(); explorer.update();
    assert.equal(explorer.state.current, 'move'); assert.equal(model.animationGroups[1].weight, 1, 'after the wave, he idles');
    person.dispose(); scene.dispose();
  },
  async 'walking and gameplay actions interrupt the greeting immediately'() {
    const { scene, person } = setup(async () => container());
    const explorer = attachExplorer(person, scene, 60);
    await explorer.ready; explorer.update();
    explorer.pose(true, false, 1); explorer.update();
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
    const frames = (n, pace, moving = true) => { for (let i = 0; i < n; i++) { explorer.pose(moving, false, pace); explorer.update(16); } };
    frames(60, 0.3);
    assert.ok(clip('Kid_Walk').weight > 0.99 && clip('Kid_Run').weight < 0.01, 'a light push: he walks');
    assert.ok(clip('Kid_Walk').playing && clip('Kid_Run').playing && clip('Kid_Walk').loop, 'both loop together, in step');
    frames(1, 1);
    const mid = clip('Kid_Run').weight;
    assert.ok(mid > 0 && mid < 0.5, `no snap: the run fades in (${mid})`);
    frames(60, 1);
    assert.ok(clip('Kid_Run').weight > 0.99 && clip('Kid_Walk').weight < 0.01, 'a full push: he runs');
    assert.ok(Math.abs(clip('Kid_Run').speedRatio - 1) < 0.01, 'running, the run plays at its own speed');
    frames(4, 0.6);
    const w = clip('Kid_Walk').weight + clip('Kid_Run').weight + clip('Explorer_Idle').weight;
    assert.ok(Math.abs(w - 1) < 1e-6, 'the weights always add up to one');
    frames(60, 0, false);
    assert.ok(clip('Explorer_Idle').weight > 0.99, 'standing still: he idles');
    person.dispose(); scene.dispose();
  },
  async 'the helmet glass shows: a light blue-tinted bubble you can see, his face still clear through it (S423)'() {
    const model = container(), glass = { name: 'Explorer | Clear helmet dome', alpha: 0.035, roughness: 0.65, emissiveColor: null };
    model.materials.push(glass);
    const { scene, person } = setup(async () => model);
    await attachExplorer(person, scene, 60).ready;
    assert.ok(glass.alpha >= 0.15 && glass.alpha <= 0.3, `seen, not milky (${glass.alpha})`);
    assert.ok(glass.roughness < 0.4, 'a glassy shine');
    assert.ok(glass.emissiveColor, 'a faint glow so it shows in the dark station');
    person.dispose(); scene.dispose();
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
    const read = file => readFileSync(new URL(`../src/kit/${file}`, import.meta.url), 'utf8');
    const src = read('site/tractor.js') + read('ship/hangar.js');
    assert.ok(!/makePerson\(scene\)/.test(src), 'no seat draws the old figure');
    scene.dispose();
  },
  async 'an unavailable model keeps the original player visible'() {
    const { scene, person, fallback } = setup(async () => { throw Error('offline asset missing'); });
    const explorer = attachExplorer(person, scene, 60);
    assert.equal(await explorer.ready, false);
    assert.equal(fallback.enabled, true);
    assert.match(explorer.state.error, /offline asset missing/);
    person.dispose(); scene.dispose();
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
