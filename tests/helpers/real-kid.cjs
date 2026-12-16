'use strict';
// Cruiser Kid's real file in the real Babylon, with no screen: for tests of how his bones stand. kidWorld() gives { scene, person,
// frames(n, each), at(name), dispose }: the player as the game makes him, loaded, his greeting over; frames() runs the game's frames.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const lib = name => fs.readFileSync(path.join(__dirname, '../../lib', name), 'utf8');

const quiet = { log() {}, info() {}, warn: console.warn, error: console.error };
const box = { module: { exports: {} }, console: quiet, setTimeout, clearTimeout, performance, URL, TextDecoder, atob, btoa, Blob,
  window: { addEventListener() {}, removeEventListener() {} } };
box.exports = box.module.exports;
vm.runInNewContext(lib('babylon.js'), box);
const BABYLON = box.module.exports;
const loaders = { ...box, BABYLON, module: { exports: {} }, require: () => BABYLON, self: {} };
loaders.exports = loaders.module.exports;
vm.runInNewContext(lib('babylonjs.loaders.min.js'), loaders);
globalThis.BABYLON = BABYLON;

const real = BABYLON.SceneLoader.LoadAssetContainerAsync.bind(BABYLON.SceneLoader);
BABYLON.SceneLoader.LoadAssetContainerAsync = (root, url, scene) =>
  real('', `data:;base64,${fs.readFileSync(path.join(__dirname, '../..', url)).toString('base64')}`, scene, null, '.glb');

const STEP = 16;
async function kidWorld() {
  const { makePerson } = await import('../../src/kit/person.js');
  const engine = new BABYLON.NullEngine(), scene = new BABYLON.Scene(engine);
  scene.activeCamera = new BABYLON.FreeCamera('eye', new BABYLON.Vector3(0, 300, -300), scene);
  scene.useConstantAnimationDeltaTime = true; // (every frame is 16 ms, however long it took)
  const person = makePerson(scene), explorer = person.explorer;
  if (!await explorer.ready) throw Error(explorer.state.error);
  explorer.state.greeted = true;
  const nodes = [...explorer.state.container.transformNodes, ...explorer.state.container.meshes];
  const find = name => nodes.find(n => n.name === name) ?? nodes.find(n => n.name === `mixamorig:${name}`);
  return { engine, scene, person, explorer, find, STEP,
    frames(n, each = () => {}) { for (let i = 0; i < n; i++) { each(i); explorer.update(STEP); scene.render(); } },
    at(name) { const node = find(name); node.parent?.computeWorldMatrix(true); node.computeWorldMatrix(true); return node.getAbsolutePosition().clone(); },
    dispose() { person.dispose(); scene.dispose(); engine.dispose(); } };
}
module.exports = { kidWorld };
