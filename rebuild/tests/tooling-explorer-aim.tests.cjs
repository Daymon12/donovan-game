'use strict';
// Real Babylon math regression for src/kit/explorer.js: Force/carry rotations must keep their world direction under
// the reflected glTF root, even while the player turns. This executes the bundled runtime without a GPU or network.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { run, assert } = require('./helpers/fixture.cjs');
const sandbox = { module: { exports: {} }, console, setTimeout, clearTimeout };
sandbox.exports = sandbox.module.exports;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../lib/babylon.js'), 'utf8'), sandbox);
globalThis.BABYLON = sandbox.module.exports;

(async () => {
  const { poseRotation } = await import('../src/kit/explorer.js');
  const B = BABYLON, down = new B.Vector3(0, -1, 0), axis = B.Axis.X;
  function turn(vector, quaternion) {
    const matrix = B.Matrix.Identity();
    quaternion.toRotationMatrix(matrix);
    return B.Vector3.TransformNormal(vector, matrix).normalize();
  }
  function check(mirror, heading, angle) {
    const headingMatrix = B.Matrix.RotationY(heading);
    const parent = B.Matrix.Scaling(mirror, 1, 1).multiply(headingMatrix);
    const worldAxis = B.Vector3.TransformNormal(axis, headingMatrix).normalize();
    const localDown = B.Vector3.TransformNormal(down, parent.clone().invert()).normalize();
    const actual = B.Vector3.TransformNormal(turn(localDown, poseRotation(parent, worldAxis, angle, B.Quaternion.Identity())), parent).normalize();
    const expected = turn(down, B.Quaternion.RotationAxis(worldAxis, angle));
    assert.ok(B.Vector3.Dot(actual, expected) > 0.99999,
      `arm points away from target: mirror=${mirror}, heading=${heading}, angle=${angle}, dot=${B.Vector3.Dot(actual, expected)}`);
  }
  run({
    'a reflected glTF arm points forward for the existing Force angle at every player heading': () => {
      for (const heading of [0, Math.PI / 2, Math.PI, -Math.PI / 3]) check(-1, heading, -1.5);
    },
    'unreflected parents and carry/flight limb angles keep their existing directions': () => {
      for (const mirror of [1, -1]) for (const angle of [-1.1, -0.25, 0.3]) check(mirror, 0.7, angle);
    },
  });
})().catch(error => { console.error(error); process.exitCode = 1; });
