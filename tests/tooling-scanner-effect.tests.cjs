'use strict';
// Real Babylon NullEngine tests for src/kit/scanner-effect.js: visible activation, moving target, fade, picking and disposal.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { run, assert } = require('./helpers/fixture.cjs');
const sandbox = { module: { exports: {} }, console, setTimeout, clearTimeout,
  window: { addEventListener() {}, removeEventListener() {} } };
sandbox.exports = sandbox.module.exports;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../lib/babylon.js'), 'utf8'), sandbox);
globalThis.BABYLON = sandbox.module.exports;

(async () => {
  const { createScannerEffect } = await import('../src/kit/scanner-effect.js');
  const B = BABYLON;
  function world() {
    const engine = new B.NullEngine(), scene = new B.Scene(engine);
    const target = B.MeshBuilder.CreateBox('held-crate', { size: 20 }, scene);
    target.position.set(100, 25, 50); target.computeWorldMatrix(true);
    const lens = new B.StandardMaterial('lens', scene);
    lens.emissiveColor = new B.Color3(0.1, 0.6, 0.8);
    target.material = lens;
    const source = new B.Vector3(0, 35, 0);
    const effect = createScannerEffect(scene, () => source.clone(), lens);
    return { engine, scene, target, lens, source, effect };
  }
  run({
    'holding an object lights a beam from wrist to its surface and a target marker': () => {
      const w = world();
      assert.equal(w.effect.beam.isEnabled(), false);
      w.effect.update(180, w.target);
      assert.ok(w.effect.beam.isEnabled() && w.effect.ring.isEnabled());
      assert.ok(w.effect.beam.scaling.y > 50);
      const before = w.effect.ring.position.clone();
      w.target.position.x += 30; w.target.computeWorldMatrix(true);
      w.effect.update(16, w.target);
      assert.ok(w.effect.ring.position.x > before.x + 20, 'marker follows the moved target');
      assert.ok(w.scene.meshes.filter(m => m.name.startsWith('scanner-')).every(m => !m.isPickable));
      assert.ok(w.lens.emissiveColor.b > 0.8, 'the watch lens brightens while active');
      w.scene.dispose(); w.engine.dispose();
    },
    'where it touches something to grab, a big glowing ball sits on the contact; not on open floor': () => {
      const w = world(), glow = () => w.scene.getMeshByName('scanner-target-glow');
      w.effect.update(180, w.target);
      assert.ok(glow().isEnabled());
      assert.ok(glow().getBoundingInfo().boundingBox.extendSize.x * 2 * glow().scaling.x >= 20, 'seen from the top view');
      assert.ok(B.Vector3.Distance(glow().position, w.effect.ring.position) < 0.01);
      const near = glow().scaling.x, thin = w.effect.beam.scaling.x;
      w.scene.activeCamera = new B.FreeCamera('far', new B.Vector3(0, 2000, 0), w.scene);
      w.scene.activeCamera.getViewMatrix(true);
      w.effect.update(0, w.target);
      assert.ok(glow().scaling.x > near * 1.8 && w.effect.beam.scaling.x > thin * 3, 'bigger and thicker from far off, so it still shows');
      w.effect.update(16, new B.Vector3(200, 35, 0));
      assert.equal(glow().isEnabled(), false);
      w.scene.dispose(); w.engine.dispose();
    },
    'a lockable hit has a much thicker tip than free aim and the lock ring tightens during dwell': () => {
      const w = world(), tip = w.scene.getMeshByName('scanner-target-spot');
      w.effect.update(180, new B.Vector3(200, 35, 0));
      const freeSize = tip.scaling.x, freeAlpha = tip.material.alpha;
      assert.equal(w.effect.ring.isEnabled(), false, 'free aim does not advertise a lock');
      w.effect.update(16, w.target, 0);
      assert.ok(tip.scaling.x >= freeSize * 5, 'the target contact is clearly thicker immediately');
      assert.ok(tip.material.alpha > freeAlpha, 'a valid target has a brighter contact');
      assert.ok(w.effect.ring.isEnabled());
      const wide = w.effect.ring.scaling.x;
      w.effect.update(16, w.target, 0.9);
      assert.ok(w.effect.ring.scaling.x < wide, 'steady aim tightens the lock ring');
      w.effect.update(16, new B.Vector3(200, 35, 0));
      assert.equal(w.effect.ring.isEnabled(), false, 'losing a target clears the lock cue immediately');
      assert.ok(tip.scaling.x <= freeSize * 1.1);
      w.scene.dispose(); w.engine.dispose();
    },
    'a scan draws the ring wide and fills it in to the lock size (S444)': () => {
      const w = world();
      w.effect.update(180, w.target, 0);
      const lock = w.effect.ring.scaling.x;
      w.effect.update(16, w.target, 0, { scanning: true });
      const start = w.effect.ring.scaling.x;
      assert.ok(start > lock * 1.3, 'a scan starts wider than a lock');
      w.effect.update(16, w.target, 1, { scanning: true });
      assert.ok(w.effect.ring.scaling.x < start * 0.5, 'and fills in as it goes');
      w.scene.dispose(); w.engine.dispose();
    },
    'release fades out and restores the lens; disposing removes every effect mesh and material': () => {
      const w = world();
      w.effect.update(180, w.target);
      w.effect.update(90, null);
      assert.equal(w.effect.beam.isEnabled(), true, 'partway through a short fade');
      w.effect.update(100, null);
      assert.equal(w.effect.beam.isEnabled(), false);
      assert.equal(w.effect.ring.isEnabled(), false);
      assert.ok(Math.abs(w.lens.emissiveColor.b - 0.8) < 0.001);
      w.effect.dispose();
      assert.equal(w.scene.meshes.length, 1, 'only the original target remains');
      assert.equal(w.scene.materials.length, 1, 'only the original lens material remains');
      w.scene.dispose(); w.engine.dispose();
    },
  });
})().catch(error => { console.error(error); process.exitCode = 1; });
