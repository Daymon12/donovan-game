// Tests the shared farmyard on the big ship's chicken capsule board (src/kit/site/farmyard.js, src/kit/site/coop.js,
// src/kit/site/fields.js, src/kit/site/jobs.js, src/kit/site/fenced.js, src/core/board.js, src/kit/capsule-model.js):
// the chicken capsule has a chicken emblem, all farm buildings (barn, pen, school, military, storage), grain field, supplies,
// starter hens, tractor and trailer; the board acts like a pen so chickens never walk onto the ship; and closing packs it all back.
import { readFileSync } from 'node:fs';
import { assert, run, lists, brandNewSave, upgrade } from './helpers/site-world.mjs';
import { makeOrbit } from '../src/modes/orbit/index.js';
import { TUNING } from '../src/modes/orbit/tuning.js';
import { capsuleInto, loadCapsule } from '../src/kit/capsule-model.js';
import { chickenCapsule, emblemOf } from '../src/core/board.js';
import { fencedGround } from '../src/kit/site/fenced.js';

const fromDisk = async url => {
  const b = readFileSync(new URL(`../${url}`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
};
await loadCapsule(fromDisk);
const OUT = Math.ceil((TUNING.projector.first + TUNING.projector.ms + TUNING.garage.riseMs + 1500) / 16);

run({
  'the chicken capsule emblem draws a 3D chicken relief on the front face': () => {
    const scene = new BABYLON.Scene({}), node = new BABYLON.TransformNode('cap', scene);
    capsuleInto(scene, node, 'chicken');
    const names = scene.meshes.map(m => m.name);
    assert.ok(names.includes('chicken') && names.includes('chicken-comb') && names.includes('chicken-beak'), 'chicken emblem parts');
    assert.ok(!names.includes('wheel') && !names.includes('globe'), 'no other emblem');
    assert.equal(node.emblem, 'chicken');
  },
  async 'opening the chicken capsule spawns the farm, grain field, training buildings, hens, tractor and trailer, and keeps chickens on the board'() {
    const save = upgrade(brandNewSave()), [station] = save.stations;
    delete station.pod;
    station.floor.loose = [];
    const scene = new BABYLON.Scene({}), place = makeOrbit(fromDisk);
    place.enter({ scene, ui: document.createElement('div'), W: 1200, H: 834, game: { save, lists, keep() {} }, args: {}, cleanup() {} });
    const s = place.parts, frames = n => { for (let i = 0; i < n; i++) place.update(16); };
    assert.equal(await s.loading, true, s.error);
    frames(40);
    const cap = station.floor.loose.find(c => c.emblem === 'chicken');
    assert.ok(cap, 'chicken capsule is placed beside the pod');
    assert.equal(emblemOf(cap), 'chicken', 'emblem stays chicken');
    assert.ok(cap.holds.vehicles.tractor && cap.holds.vehicles.trailer, 'includes tractor and trailer');
    assert.deepEqual(cap.holds.buildings.map(b => b.kind).sort(), ['barn', 'military', 'pen', 'school']);
    assert.equal(cap.holds.storages.length, 1, 'includes storage');
    assert.ok(Object.keys(cap.holds.crops).length >= 4, 'includes starter grain crops');
    // Put the chicken capsule on the pod and open the board.
    station.floor.loose = station.floor.loose.filter(c => c !== cap);
    save.hands = cap;
    assert.equal(s.pod.put(), true, 'placed onto the pod');
    frames(OUT);
    assert.equal(s.projector.out, 1, 'board opened');
    assert.deepEqual(s.site.placed.nodes().map(n => n.entry.kind).sort(), ['barn', 'military', 'pen', 'school']);
    assert.equal(s.site.storages.nodes().length, 1);
    assert.ok(s.farmyard.fields.nodes().length >= 4, 'grain crops drawn on the board');
    assert.ok(s.site.tractor.node.isEnabled() && s.site.trailer.node.isEnabled(), 'tractor and trailer on the board');
    const pen = station.buildings.find(b => b.kind === 'pen');
    const bounded = fencedGround(s.turf, [], s.turf.squareOf({ x: pen.x, z: pen.z - 110 }), 800);
    assert.equal(bounded.enclosed, true, 'the board edges enclose chickens like a pen');
    assert.equal(s.site.stays({ x: pen.x, z: pen.z }, { x: 0, z: 0 }), false, 'chickens cannot walk onto the ship');
    // Lifting off packs buildings, storages, crops, hens, and vehicles back into the chicken capsule.
    assert.equal(s.pod.take(), true, 'lifted back off the pod');
    assert.equal(save.hands.emblem, 'chicken', 'keeps chicken emblem after closing');
    assert.equal(save.hands.holds.buildings.length, 4, 'all 4 buildings packed back');
    assert.equal(save.hands.holds.storages.length, 1, 'storage packed back');
    assert.ok(Object.keys(save.hands.holds.crops).length >= 4, 'grain crops packed back');
    assert.ok(save.hands.holds.vehicles.tractor && save.hands.holds.vehicles.trailer, 'tractor and trailer packed back');
    scene.dispose();
  },
  'chickenCapsule builds a valid board capsule on demand': () => {
    const save = upgrade(brandNewSave());
    const cap = chickenCapsule(save, { x: 0, z: 0 });
    assert.equal(cap.emblem, 'chicken');
    assert.equal(cap.holds.hens.length, 3);
  },
});
