'use strict';
// Real Babylon NullEngine tests for the laser's collisions (src/kit/site/scanner.js): what it finds and where it stops.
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
  const { createSiteScanner } = await import('../src/kit/site/scanner.js');
  const B = BABYLON;
  // He stands at the origin facing -z, on a floor whose top is y 26.
  function world() {
    const engine = new B.NullEngine(), scene = new B.Scene(engine);
    const player = new B.TransformNode('player', scene);
    player.position.set(0, 12, 0); player.rotation.y = Math.PI;
    const box = (name, size, x, y, z) => {
      const mesh = B.MeshBuilder.CreateBox(name, size, scene);
      mesh.position.set(x, y, z); mesh.computeWorldMatrix(true);
      return mesh;
    };
    box('floor', { width: 2000, height: 14, depth: 2000 }, 0, 19, 0);
    const s = { player, force: { active: false }, save: { ship: { slots: [] } } };
    const scanner = createSiteScanner(scene, s, {});
    return { engine, scene, box, scanner, done() { scene.dispose(); engine.dispose(); } };
  }
  run({
    'a log sunk level with the floor is still found: the floor does not hide it': () => {
      const w = world(), log = w.box('log', { size: 30 }, 0, 17, -60);
      log.kind = 'crate';
      assert.ok(w.scanner.aim().node === log, "the log is found");
      w.done();
    },
    'the laser stops where it hits something solid, and runs its full length over open floor': () => {
      const w = world();
      assert.ok(w.scanner.aim().point.z < -600, 'open floor');
      w.box('wall', { width: 200, height: 200, depth: 10 }, 0, 60, -100);
      const { node, point } = w.scanner.aim();
      assert.ok(!node, 'a wall is nothing to grab');
      assert.ok(Math.abs(point.z + 95) < 1, `stops on the near face, not at ${point.z}`);
      w.done();
    },
    'only what the laser really runs into is taken: its edge counts, what stands beside the line does not': () => {
      const w = world(), log = w.box('log', { size: 30 }, 40, 41, -120);
      log.kind = 'crate';
      assert.ok(!w.scanner.aim().node, 'beside the line');
      log.position.x = 13; log.computeWorldMatrix(true);
      assert.ok(w.scanner.aim().node === log, 'its edge');
      log.away = true;
      assert.ok(!w.scanner.aim().node, 'put away with the board: not there to take');
      w.done();
    },
    'what stands behind a wall is not found': () => {
      const w = world(), crate = w.box('crate', { size: 30 }, 0, 41, -200);
      crate.kind = 'crate';
      w.box('wall', { width: 200, height: 200, depth: 10 }, 0, 60, -100);
      assert.ok(!w.scanner.aim().node);
      w.done();
    },
  });
})();
