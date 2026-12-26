// kit/person.js, kit/explorer.js and kit/walker.js: two blue nozzle flames survive loading and keep jetpack flicker/cut-off behaviour.
import fixture from './helpers/fixture.cjs';
import { install } from './helpers/fake-babylon.mjs';
const { run, assert } = fixture;
install();
const { makePerson, hover, HEIGHT } = await import('../src/kit/person.js');
const { attachExplorer } = await import('../src/kit/explorer.js');
const { createWalker } = await import('../src/kit/walker.js');

run({
  'two separate blue flames start at the default nozzle positions and share the existing switch': () => {
    const scene = new BABYLON.Scene({}), person = makePerson(scene);
    assert.equal(person.jetFlames.length, 2);
    const [left, right] = person.jetFlames;
    const [l, r] = [left.parent, right.parent]; // (each hangs from a pivot at its nozzle, so it tilts without leaving it)
    assert.ok(l.position.x < 0 && r.position.x > 0);
    assert.equal(l.position.x, -r.position.x);
    // They spray back, away from his body, not out to the sides (S424).
    assert.ok(r.rotation.z === 0 && l.rotation.z === 0, 'not out to the sides');
    assert.ok(r.rotation.x > 0.15 && l.rotation.x === r.rotation.x, 'back, away from his legs');
    // Default offsets while the model loads.
    const k = HEIGHT / 1.65, near = (a, b) => Math.abs(a - b) < 1e-9;
    assert.ok(near(person.flame.position.y, 0.581 * k) && near(person.flame.position.z, -0.262 * k), 'height and depth of the jets');
    assert.ok(near(r.position.x, 0.105 * k), 'one under each side of the pack');
    for (const jet of person.jetFlames) {
      assert.equal(jet.parent.parent, person.flame);
      assert.equal(jet.position.x, 0); assert.equal(jet.position.z, 0);
      assert.equal(jet.position.y + jet.opts.height / 2, 0, 'flame mouth stays at its nozzle when scaled');
      assert.equal(jet.material.emissiveColor.toHexString(), '#45c9ff');
    }
    assert.equal(person.flame.enabled, false);
    const walker = createWalker(person);
    walker.jetpack(true);
    assert.equal(person.flame.enabled, true);
    hover(person, 100);
    const before = person.flame.scaling.y;
    hover(person, 150);
    assert.notEqual(person.flame.scaling.y, before);
    walker.jetpack(false);
    assert.equal(person.flame.enabled, false);
    person.dispose(); scene.dispose();
  },
});

// Once his file has loaded, the two jet meshes must still be enabled beneath their common switch.
const scene = new BABYLON.Scene({}), person = makePerson(scene);
const group = name => ({ name, from: 0, to: 60, start() {}, stop() {}, goToFrame() {},
  onAnimationGroupEndObservable: { add() {} } });
BABYLON.SceneLoader = { LoadAssetContainerAsync: async () => ({
  animationGroups: [group('Explorer_Wave'), group('Explorer_Idle')], transformNodes: [], meshes: [], materials: [],
  addAllToScene() {}, dispose() {},
}) };
const explorer = attachExplorer(person, scene, 60);
assert.equal(await explorer.ready, true);
assert.ok(person.jetFlames.every(jet => jet.enabled), 'loading the explorer must not hide either blue flame mesh');
person.dispose(); scene.dispose();
console.log('loaded explorer keeps both blue flames');
