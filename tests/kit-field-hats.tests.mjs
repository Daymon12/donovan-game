// Checks the shared military model in hen.js and the explorer accessory in field-hats.js.
import fixture from './helpers/fixture.cjs';
import { install } from './helpers/fake-babylon.mjs';
const { run, assert } = fixture;
install();
const { makeHen } = await import('../src/kit/hen.js');
const { makeCowboyHat } = await import('../src/kit/field-hats.js');
run({
  'military gear uses the field helmet and farmers retain their straw hat': () => {
    const soldierScene = new BABYLON.Scene({});
    makeHen(soldierScene, { soldier: true, xp: 18 });
    const names = soldierScene.nodes.map(node => node.name);
    for (const part of ['army-helmet', 'army-helmet-rim', 'army-helmet-badge']) assert.ok(names.includes(part));
    assert.ok(!names.includes('comb'));
    const farmScene = new BABYLON.Scene({});
    makeHen(farmScene, { farmer: true, xp: 18 });
    assert.ok(farmScene.nodes.some(node => node.name === 'straw-hat'));
    assert.ok(!farmScene.nodes.some(node => node.name === 'army-helmet'));
  },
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
