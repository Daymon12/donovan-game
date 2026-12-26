// Tests core/export.js (S375): the farm saves as chicken-planet.glb, cameras, lights and switched-off nodes are left out,
// and the serializer is called with the open scene and the keep rule.
import fixture from './helpers/fixture.cjs';

const { run, assert } = fixture;
const { exportScene, fileNameFor, keeps, bakeArrays } = await import('../src/core/export.js');

// A 4x4 matrix as 16 numbers (row-major, Babylon's layout): a move by x, y, z scaled by k.
const moved = (x, y, z, k = 1) => [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, x, y, z, 1];
const tri = { positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], normals: [0, 0, 1, 0, 0, 1, 0, 0, 1], indices: [0, 1, 2] };
const baked = bakeArrays(tri, [moved(10, 0, 0), moved(0, 0, 0, 0), moved(0, 5, 0, 2)]);

const node = (cls, on = true) => ({ getClassName: () => cls, isEnabled: () => on });

// The serializer is asynchronous; run it first and check what it saw in the cases below.
const seen = {};
globalThis.BABYLON = { GLTF2Export: { GLBAsync: async (scene, name, opts) => {
  Object.assign(seen, { scene, name, opts });
  return { downloadFiles: () => { seen.downloaded = true; } };
} } };
const scene = { meshes: [] };
const extra = { disposed: false, dispose() { this.disposed = true; } };
const saved = await exportScene(scene, 'farm', { extras: async () => [extra] });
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
  'a mesh drawn many times (thin instances) is left out: its baked copy goes in its place, so Blender 3.5 sees every tree'() {
    assert.equal(keeps({ ...node('Mesh'), thinInstanceCount: 40 }), false);
    assert.equal(keeps({ ...node('Mesh'), visibility: 0 }), false, 'a box only a finger finds is not in the file');
  },
  'baking copies the shape once per instance, moved and sized by it, and skips removed (zero-size) instances'() {
    assert.equal(baked.indices.length, 6);
    assert.deepEqual(baked.indices, [0, 1, 2, 3, 4, 5]);
    assert.deepEqual(baked.positions.slice(0, 9), [10, 0, 0, 11, 0, 0, 10, 1, 0]);
    assert.deepEqual(baked.positions.slice(9), [0, 5, 0, 2, 5, 0, 0, 7, 0]);
    assert.deepEqual(baked.normals.slice(9, 12), [0, 0, 1]);
  },
  'extra things (the asset shelf) are built before saving and taken away after'() {
    assert.equal(extra.disposed, true);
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
