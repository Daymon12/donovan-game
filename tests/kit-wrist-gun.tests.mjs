// Tests the wrist device opening into a gun (src/kit/wrist-gun.js, S473): shut it shows nothing; opened, its barrel slides out
// forward from the lens over WRIST_GUN.ms, with its muzzle ring at the end; shut again, it folds away.
import fixture from './helpers/fixture.cjs';
import { install } from './helpers/fake-babylon.mjs';
const { run, assert } = fixture;
install();
const { createWristGun, WRIST_GUN } = await import('../src/kit/wrist-gun.js');

run({
  'it slides out forward from the lens when the gun is chosen, and folds away with the probe (S473)': () => {
    const scene = new BABYLON.Scene({}), lens = new BABYLON.TransformNode('Scanner_Emitter', scene);
    const gun = createWristGun(scene, lens);
    gun.update(16, false);
    assert.equal(gun.opened, 0);
    assert.equal(gun.node.isEnabled(), false, 'shut: nothing shows');
    gun.update(WRIST_GUN.ms / 2, true);
    assert.ok(gun.opened > 0.4 && gun.opened < 0.6, 'half way');
    gun.update(WRIST_GUN.ms, true);
    assert.equal(gun.opened, 1);
    assert.ok(gun.node.isEnabled());
    const ring = scene.meshes.find(m => m.name === 'wrist-gun-muzzle');
    assert.equal(ring.parent.rotation.x, -Math.PI / 2, 'and forward is along his forearm (the lens\'s +y), not down at the floor');
    assert.equal(ring.position.z, WRIST_GUN.barrel, 'the muzzle at the barrel’s end, out in front (+z)');
    gun.update(WRIST_GUN.ms * 2, false);
    assert.equal(gun.opened, 0);
    assert.equal(gun.node.isEnabled(), false);
  },
});
