// Tests the nest (src/kit/site/nest.js, its look: src/kit/nest-model.js) and the farmer of the big ship's board (src/kit/site/jobs.js): a hen
// sits in the nest and lays, the egg rocks, cracks and opens and a chick stands in it; a full pen's eggs wait; a pen gives a farmer by
// itself, who fills the trough and the pail from the barn and looks after the eggs.
import { readFileSync } from 'node:fs';
import { assert, run, lists, brandNewSave, upgrade } from './helpers/site-world.mjs';
import { makeOrbit } from '../src/modes/orbit/index.js';
import { TUNING as ORBIT } from '../src/modes/orbit/tuning.js';
import { TUNING } from '../src/kit/site/tuning.js';
import { loadCapsule } from '../src/kit/capsule-model.js';
import { makeNest, stageOf, STAGES } from '../src/kit/nest-model.js';
import { SHAPES } from '../src/kit/farm-buildings.js';
import { outOfFrame } from '../src/kit/site/placed.js';
import { insidePen } from '../src/kit/site/coop.js';

const fromDisk = async url => {
  const b = readFileSync(new URL(`../${url}`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
};
await loadCapsule(fromDisk);
const OUT = Math.ceil((ORBIT.projector.first + ORBIT.projector.ms + ORBIT.garage.riseMs + 1500) / 16);
const L = TUNING.life, far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const chance = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// The chicken farm's board open, with this many hens in its pen and this on the pen.
async function farm(hens, more = {}) {
  const save = upgrade(brandNewSave()), [station] = save.stations;
  delete station.pod;
  station.floor.loose = [];
  const scene = new BABYLON.Scene({}), place = makeOrbit(fromDisk);
  place.enter({ scene, ui: document.createElement('div'), W: 1200, H: 834, game: { save, lists, keep() {} }, args: {}, cleanup() {} });
  const parts = place.parts, frames = (n, each = null) => { for (let i = 0; i < n; i++) { place.update(16); each?.(); } };
  assert.equal(await parts.loading, true, parts.error);
  frames(40);
  const cap = station.floor.loose.find(c => c.emblem === 'chicken');
  station.floor.loose = station.floor.loose.filter(c => c !== cap);
  for (let i = cap.holds.hens.length; i < hens; i++) {
    save.chickens.push({ id: `more-${i}`, color: 0, xp: 0, age: 1, soldier: false, farmer: false, home: 'board-pen', at: 'capsule' });
    cap.holds.hens.push({ ...cap.holds.hens[0], who: `more-${i}` });
  }
  Object.assign(cap.holds.buildings.find(b => b.kind === 'pen'), more);
  Math.random = chance(5);
  save.hands = cap;
  assert.equal(parts.pod.put(), true);
  frames(OUT);
  const s = parts.site, pen = station.buildings.find(b => b.kind === 'pen'), model = () => s.placed.nodes().find(n => n.entry === pen);
  return { save, station, s, frames, pen, nest: () => model().nest, middle: () => outOfFrame(pen, SHAPES.pen.nest.x, SHAPES.pen.nest.z) };
}

run({
  'an egg lies still, rocks, cracks and opens, and its shell is gone after a while; the others stay where they lie': () => {
    assert.deepEqual([undefined, STAGES.rocks + 1, STAGES.rocks, STAGES.cracks].map(stageOf), [null, 'still', 'rocks', 'cracks']);
    const scene = new BABYLON.Scene({}), nest = makeNest(scene), eggs = scene.meshes.filter(m => m.name === 'egg-low').map(m => m.parent);
    nest.setEggs([20000, 30000]);
    nest.update(16);
    assert.deepEqual(eggs.map(e => e.isEnabled()), [true, true, false]);
    assert.ok(eggs[0].rotation.z === 0 && !eggs[0].crack.isEnabled());
    let rocked = 0;
    for (let left = STAGES.rocks; left > STAGES.cracks; left -= 16) {
      nest.setEggs([left, 30000]);
      nest.update(16);
      rocked = Math.max(rocked, eggs[0].rotation.z);
    }
    assert.ok(rocked > 0.05 && !eggs[0].crack.isEnabled() && eggs[1].rotation.z === 0, 'only the oldest');
    nest.setEggs([1000, 30000]);
    assert.ok(eggs[0].crack.isEnabled());
    const { x, z } = nest.hatch();
    assert.ok(Math.hypot(x, z) < 8);
    nest.setEggs([30000]);
    for (let i = 0; i < 40; i++) nest.update(16);
    assert.ok(eggs[0].isEnabled() && eggs[0].top.position.y > 5 && eggs[0].top.rotation.z < -2, 'its top beside it');
    assert.ok(eggs[1].isEnabled() && nest.stage(0) === 'still');
    for (let i = 0; i < 300; i++) nest.update(16);
    assert.deepEqual(eggs.map(e => e.isEnabled()), [false, true, false]);
  },
  async 'a hen sits down in the nest and lays; a chick comes out of the egg right there, stands a moment and goes'() {
    const { save, s, frames, pen, nest, middle } = await farm(3, { food: 12, water: 12 }), stages = new Set();
    save.chickens.filter(c => c.roam?.pen).forEach(c => Object.assign(c, { eggy: 0.79, hunger: 0, thirst: 0 }));
    let layer = null, chick = null, sat = 0;
    frames(4000, () => {
      layer ??= save.chickens.find(c => s.followers.node(c.id)?.sitting) ?? null;
      if (layer && s.followers.node(layer.id)?.sitting) {
        sat++;
        assert.ok(far(s.followers.node(layer.id).position, middle()) < 6, 'in the nest');
        assert.equal(nest().stage(pen.eggs.length - 1), null, 'the egg is under her');
      }
      if (!chick) stages.add(nest().stage(0));
      const born = save.chickens.find(c => c.age < 1);
      if (born && !chick) {
        chick = born;
        assert.ok(far(s.followers.node(born.id).position, middle()) < 8, 'where its egg was');
        assert.ok(s.followers.node(born.id).scaling.x < 0.6, 'small in its shell');
      }
    });
    assert.ok(layer && sat > 100 && chick, `${layer?.id} ${sat} ${chick?.id}`);
    assert.deepEqual([...stages].filter(Boolean), ['still', 'rocks', 'cracks']);
    const node = s.followers.node(chick.id);
    assert.ok(node.scaling.x === 1 && far(node.position, middle()) > 20 && insidePen(pen, node.position), 'out, and still in its pen');
  },
  async 'while the pen is full the eggs wait, and go on when there is room; soldiers on patrol take none'() {
    const { save, s, frames, pen } = await farm(L.perPen + 4, { eggs: [1000] });
    frames(300);
    assert.equal(save.chickens.filter(c => c.crew).length, 4);
    assert.ok(pen.eggs.length === 1 && pen.eggs[0] > STAGES.cracks, `${pen.eggs}`);
    const gone = save.chickens.find(c => c.roam?.pen && !c.crew && !c.farmer);
    s.followers.remove(gone.id);
    Object.assign(gone, { at: 'ship' });
    delete gone.roam;
    frames(Math.ceil(STAGES.rocks / 16) + 20);
    assert.ok(!pen.eggs.length && save.chickens.some(c => c.age < 1));
  },
  async 'a pen on the board gives one farmer by itself, who fills the empty trough and pail from the barn and goes to the eggs'() {
    const { save, station, s, frames, pen, middle } = await farm(5, { food: 0, water: 0 });
    station.crops = {};
    frames(200);
    const farmers = save.chickens.filter(c => c.farmer);
    assert.ok(farmers.length === 1 && !farmers[0].soldier && !farmers[0].crew);
    frames(6000);
    assert.ok(pen.food > 0 && pen.water > 0, `food ${pen.food} water ${pen.water}`);
    assert.ok(save.chickens.every(c => !c.roam?.inside) && save.chickens.filter(c => c.farmer).length === 1, 'nobody is taken to school');
    Object.assign(pen, { food: 12, water: 12, eggs: [60000] });
    let by = 0;
    frames(1500, () => { if (far(s.followers.node(farmers[0].id).position, middle()) < TUNING.jobs.beside + 4) by++; });
    assert.ok(by > 60, `by the nest ${by}`);
  },
});
