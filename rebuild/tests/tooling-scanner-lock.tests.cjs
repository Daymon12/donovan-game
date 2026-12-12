// Real Babylon integration for src/kit/site/scanner.js and scanner-stick.js: occlusion, world targets and lift source identity.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { run, assert } = require('./helpers/fixture.cjs');
const sandbox = { module: { exports: {} }, console, setTimeout, clearTimeout,
  window: { addEventListener() {}, removeEventListener() {} } };
sandbox.exports = sandbox.module.exports;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../lib/babylon.js'), 'utf8'), sandbox);
globalThis.BABYLON = sandbox.module.exports;
(async () => {
  const { createSiteScanner } = await import('../src/kit/site/scanner.js');
  const B = BABYLON;
  function world(kind = 'crate', driving = null) {
    const engine = new B.NullEngine(), scene = new B.Scene(engine);
    scene.activeCamera = new B.FreeCamera('view', new B.Vector3(0, 100, -200), scene);
    scene.activeCamera.setTarget(B.Vector3.Zero());
    const player = new B.TransformNode('player', scene), node = new B.TransformNode('target', scene);
    const body = B.MeshBuilder.CreateBox('body', { size: 30 }, scene);
    body.parent = node; node.kind = kind; node.position.set(200, 15, 0);
    node.computeWorldMatrix(true); body.computeWorldMatrix(true);
    let lifted = null;
    const force = { active: false, begin(source) { lifted = source; this.active = true; return true; } };
    const s = { player, force, save: {}, rooms: kind === 'pen' ? { pen: node } : {},
      jeepKit: driving ? { driving: true, jeep: driving(scene) } : {}, tractor: {}, ship: null };
    const stick = createSiteScanner(scene, s, { down() {}, up() {}, move() {}, tap() {} });
    return { engine, scene, player, node, stick, lifted: () => lifted };
  }
  run({
    'while he drives he can still use the Force: the scanner locks other things, never the vehicle he sits in (S427)': () => {
      const w = world('crate', scene => { const j = new B.TransformNode('jeep', scene); j.kind = 'jeep'; return j; });
      w.stick.down(0, 0); w.stick.move(90, 0); w.stick.update(750);
      assert.equal(w.lifted()?.kind, 'crate');
      w.scene.dispose(); w.engine.dispose();
      const v = world('jeep', () => null);
      v.stick.down(0, 0); v.stick.move(90, 0); v.stick.update(900);
      assert.equal(v.lifted(), null, 'his own jeep is not locked');
      v.scene.dispose(); v.engine.dispose();
    },
    'a real world target locks through its visible child mesh and lifts the correct source': () => {
      const w = world(); w.stick.down(0, 0); w.stick.move(90, 0); w.stick.update(750);
      assert.equal(w.lifted()?.node, w.node); assert.equal(w.lifted()?.kind, 'crate');
      w.scene.dispose(); w.engine.dispose();
    },
    'an opaque wall prevents locking and room buildings retain their existing lift identity': () => {
      const w = world('pen');
      const wall = B.MeshBuilder.CreateBox('wall', { width: 20, height: 100, depth: 100 }, w.scene);
      wall.position.x = 100; wall.computeWorldMatrix(true);
      w.stick.down(0, 0); w.stick.move(90, 0); w.stick.update(900);
      assert.equal(w.lifted(), null);
      wall.dispose(); w.stick.update(750);
      assert.equal(w.lifted()?.kind, 'building'); assert.equal(w.lifted()?.id, 'pen');
      w.scene.dispose(); w.engine.dispose();
    },
  });
})();
