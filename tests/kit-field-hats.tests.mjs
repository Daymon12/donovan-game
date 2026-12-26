// Checks the explorer accessory in field-hats.js.
import fixture from './helpers/fixture.cjs';
import { install } from './helpers/fake-babylon.mjs';
const { run, assert } = fixture;
install();
const { makeCowboyHat } = await import('../src/kit/field-hats.js');
run({
  'cowboy hat attaches to the animated head and does not intercept clicks': () => {
    const scene = new BABYLON.Scene({});
    const head = new BABYLON.TransformNode('mixamorig:Head', scene);
    const hat = makeCowboyHat(scene, head);
    assert.equal(hat.parent, head);
    const meshes = scene.meshes.filter(mesh => mesh.parent === hat);
    assert.equal(meshes.length, 3);
    assert.ok(meshes.every(mesh => !mesh.isPickable));
  },
});
