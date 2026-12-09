// Tests core/export.js (S375): the farm saves as chicken-planet.glb, cameras, lights and switched-off nodes are left out,
// and the serializer is called with the open scene and the keep rule.
import fixture from './helpers/fixture.cjs';

const { run, assert } = fixture;
const { exportScene, fileNameFor, keeps } = await import('../src/core/export.js');

const node = (cls, on = true) => ({ getClassName: () => cls, isEnabled: () => on });

// The serializer is asynchronous; run it first and check what it saw in the cases below.
const seen = {};
globalThis.BABYLON = { GLTF2Export: { GLBAsync: async (scene, name, opts) => {
  Object.assign(seen, { scene, name, opts });
  return { downloadFiles: () => { seen.downloaded = true; } };
} } };
const scene = {};
const saved = await exportScene(scene, 'farm');
globalThis.BABYLON = {};
const missing = await exportScene({}, 'farm').then(() => null, error => error);

run({
  'the farm saves as chicken-planet.glb, other places under their own name'() {
    assert.equal(fileNameFor('farm'), 'chicken-planet.glb');
    assert.equal(fileNameFor('station'), 'station.glb');
  },
  'meshes stay; cameras, lights and switched-off nodes are left out'() {
    assert.equal(keeps(node('Mesh')), true);
    assert.equal(keeps(node('TransformNode')), true);
    assert.equal(keeps(node('ArcRotateCamera')), false);
    assert.equal(keeps(node('HemisphericLight')), false);
    assert.equal(keeps(node('Mesh', false)), false);
  },
  'exporting hands the scene and the keep rule to the serializer, then downloads'() {
    assert.equal(saved, 'chicken-planet.glb');
    assert.equal(seen.scene, scene);
    assert.equal(seen.name, 'chicken-planet');
    assert.equal(seen.opts.shouldExportNode, keeps);
    assert.equal(seen.downloaded, true);
  },
  'with no serializer loaded it says so instead of failing quietly'() {
    assert.match(String(missing?.message), /serializers/);
  },
});
