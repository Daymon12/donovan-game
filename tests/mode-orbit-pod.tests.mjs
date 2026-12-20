// Tests the garage capsule on the big ship's pod (src/modes/orbit/pod.js, src/modes/orbit/garage.js, src/kit/capsule-model.js, S697, S705,
// S706): set on the pod with the Force the board opens and its vehicles stand on it at life size; lifted off, they go back into it and the
// board shuts; it goes into his backpack and back on the pod the same vehicles show; and none is lost or doubled, across a reload too.
import { readFileSync } from 'node:fs';
import { assert, run, lists, brandNewSave, upgrade } from './helpers/site-world.mjs';
import { makeOrbit } from '../src/modes/orbit/index.js';
import { TUNING } from '../src/modes/orbit/tuning.js';
import { K } from '../src/modes/orbit/aboard.js';
import { loadCapsule, capsuleInto } from '../src/kit/capsule-model.js';
import { VEHICLES } from '../src/core/board.js';
import { capsulesOf, stowed } from '../src/core/stowed.js';
import { backpackOf } from '../src/core/backpack.js';
import { capsulizeChicken } from '../src/core/capsule.js';

const fromDisk = async url => {
  const b = readFileSync(new URL(`../${url}`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
};
await loadCapsule(fromDisk);
const P = TUNING.projector, OUT = Math.ceil((P.first + P.ms + TUNING.garage.riseMs + 1500) / 16);

// (a new game without its grass capsule, which has tests of its own: mode-orbit-land.tests.mjs)
const fresh = () => { const save = upgrade(brandNewSave()); save.stations[0].floor.loose = []; return save; };
async function aboard(save = fresh()) {
  const scene = new BABYLON.Scene({}), place = makeOrbit(fromDisk), kept = [];
  const game = { save, lists, keep() { kept.push(JSON.stringify(save)); } };
  place.enter({ scene, ui: document.createElement('div'), W: 1200, H: 834, game, args: {}, cleanup() {} });
  const s = place.parts, frames = n => { for (let i = 0; i < n; i++) place.update(16); };
  await s.loading;
  frames(40);
  assert.ok(s.ready, s.error);
  const { site } = s, station = save.stations[0];
  const meshOf = node => scene.meshes.find(m => { for (let n = m; n; n = n.parent) if (n === node) return true; return false; });
  const finger = (type, node, at = node.position) => {
    scene.pickResult = { hit: true, pickedMesh: node && meshOf(node), pickedPoint: at };
    s.gesture({ type, x: 5, y: 5 });
    frames(3);
  };
  const floor = scene.meshes.find(m => m.name === 'ship');
  const slide = (type, at) => {
    scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x: at.x, y: 0, z: at.z } };
    s.gesture({ type, x: 5, y: 5 });
    frames(40);
  };
  // Drags what floats to a spot and lets go there.
  const dragTo = at => {
    finger('hold', site.player.forceTarget);
    slide('holdMove', { x: at.x + 90, z: at.z });
    slide('holdMove', at);
    slide('holdEnd', at);
  };
  const lift = () => finger('hold', s.pod.capsule);
  const shown = () => Object.fromEntries(Object.entries({ jeep: site.jeepKit.jeep, cruiser: site.cruiser.node, tractor: site.tractor.node,
    trailer: site.trailer.node }).map(([k, n]) => [k, n.isEnabled()]));
  const each = () => {
    for (const kind of VEHICLES) {
      const there = [save.ship, station].filter(p => p[kind]).length + capsulesOf(save).filter(c => c.holds?.vehicles?.[kind]).length;
      assert.equal(there, 1, `${kind}: in one place`);
    }
  };
  return { scene, s, site, save, station, frames, finger, slide, dragTo, lift, shown, each, kept };
}
const all = on => ({ jeep: on, cruiser: on, tractor: on, trailer: on });
const spots = w => Object.fromEntries(Object.entries(w.s.garage.standing()).map(([k, p]) => [k, [p.x, p.z, p.turn].map(v => Math.round(v * 100) / 100)]));

run({
  async 'a new game: the garage capsule is on the pod, upright, and its four vehicles stand on the board once it is out, at life size'() {
    const w = await aboard(), { s, site } = w, { floor } = s.projector.parts;
    assert.ok(s.pod.capsule && s.pod.capsule.emblem === 'wheel');
    assert.deepEqual(w.shown(), all(false), 'nothing floats in space before the board is there');
    let early = false;
    for (let i = 0; i < OUT; i++) { w.frames(1); early ||= s.projector.out < 1 && Object.values(w.shown()).some(Boolean); }
    assert.ok(!early && floor.isEnabled() && s.projector.out === 1);
    assert.deepEqual(w.shown(), all(true));
    assert.equal(site.jeepKit.jeep.scaling.x, site.jeepKit.jeep.scaling.z);
    assert.ok(Math.abs(site.cruiser.node.scaling.x - 1) < 1e-9, 'life size');
    const board = s.toMetres(site.jeepKit.jeep.position);
    assert.ok(Math.abs(board.y - s.projector.edge()[1]) < 0.6, `on the board's floor (${board.y})`);
    assert.equal(Object.keys(s.garage.standing()).length, 4);
    assert.equal(s.farm.isEnabled(), false, 'the farm is put away');
    w.each();
  },
  async 'lifted off with the Force the vehicles go into it and the board shuts; let go over the pod it goes on by itself and the same ones show'() {
    const w = await aboard(), { s, site, save, station } = w;
    w.frames(OUT);
    const stood = spots(w), pod = s.pod.node.position;
    w.lift();
    assert.ok(site.force.active && save.hands?.item === 'capsule' && !station.pod);
    assert.ok(VEHICLES.every(kind => stowed(save, kind)));
    w.each();
    w.frames(OUT);
    assert.equal(s.projector.out, 0, 'the board is off');
    assert.deepEqual(w.shown(), all(false));
    w.dragTo({ x: pod.x + 200, z: pod.z });
    assert.ok(site.force.active, 'let go anywhere else, it floats there');
    assert.equal(s.projector.out, 0);
    w.dragTo({ x: pod.x + 20, z: pod.z });
    assert.ok(!site.force.active && station.pod && !save.hands, 'let go over the pod: it is on it, with no check');
    w.each();
    w.frames(OUT);
    assert.equal(s.projector.out, 1);
    assert.deepEqual(w.shown(), all(true));
    assert.deepEqual(spots(w), stood, 'where they stood');
  },
  async 'switched on: the capsule comes down on the pod, both light up and it turns once, then the board opens'() {
    const w = await aboard(), { s } = w, pod = s.pod.node.position, seen = [];
    w.frames(OUT);
    w.lift();
    w.frames(OUT);
    const { light } = s.pod.node;
    s.pod.node.light = k => { seen.push(k); light(k); };
    w.finger('hold', w.site.player.forceTarget);
    w.slide('holdMove', { x: pod.x + 100, z: pod.z });
    w.slide('holdMove', { x: pod.x, z: pod.z });
    assert.ok(seen.at(-1) > TUNING.pod.idle + 0.2, 'the pod wakes a little with a capsule over it');
    s.gesture({ type: 'holdEnd', x: 5, y: 5 });
    w.frames(1);
    const high = s.pod.capsule.position.y;
    assert.equal(s.projector.out, 0);
    w.frames(Math.ceil((TUNING.pod.dropMs + TUNING.pod.onMs) / 16));
    assert.ok(s.pod.capsule.position.y < high - 20, 'down onto it');
    assert.ok(Math.max(...seen) > 1.5 && s.projector.out > 0, 'a flash, and the board is on its way');
    w.frames(200);
    const { x, y, z } = s.pod.capsule.rotation;
    assert.ok(Math.abs(Math.sin(y)) < 1e-6 && !x && !z, 'upright, its front to the front');
  },
  async 'into the backpack, with a reload at each step, and back on the pod: the same vehicles, never lost or doubled'() {
    let w = await aboard();
    w.frames(OUT);
    const stood = spots(w), again = async () => { w = await aboard(upgrade(JSON.parse(w.kept.at(-1)))); w.each(); w.frames(5); };
    w.lift();
    w.dragTo({ x: -100, z: w.site.player.position.z });
    w.site.force.setDown();
    assert.equal(w.save.hands, null);
    await again();
    assert.deepEqual(w.shown(), all(false));
    const [cap] = w.station.floor.loose.filter(c => c.item === 'capsule');
    w.frames(5);
    w.site.player.position.x = cap.x; w.site.player.position.z = cap.z;
    w.frames(3);
    const ring = backpackOf(w.save).findIndex(Boolean);
    assert.ok(ring >= 0 && backpackOf(w.save)[ring].emblem === 'wheel', 'in his backpack');
    await again();
    w.frames(OUT);
    assert.equal(w.s.projector.out, 0, 'no capsule on the pod: no board');
    w.site.backpack.toggle();
    w.frames(2);
    assert.ok(Math.abs(w.site.backpack.nodes()[ring].position.y - w.site.player.position.y) < 1, 'its rings round his feet, not under the floor');
    w.finger('hold', w.site.backpack.nodes()[ring]);
    assert.equal(w.save.hands?.item, 'capsule');
    w.dragTo(w.s.pod.node.position);
    assert.ok(w.station.pod);
    await again();
    w.frames(OUT);
    assert.deepEqual(spots(w), stood);
    assert.deepEqual(w.shown(), all(true));
  },
  async 'nothing is set down past the ship\'s floor with no board there: it floats on; just inside the edge it stands, and shows'() {
    const w = await aboard(), { s, site, save, station } = w;
    w.frames(OUT);
    w.lift();
    w.frames(OUT);
    w.dragTo({ x: -183, z: -217 });
    assert.equal(site.force.setDown(), false, 'only space there');
    assert.ok(site.force.active && save.hands?.item === 'capsule');
    w.dragTo({ x: -183, z: -200 });
    assert.equal(site.force.setDown(), true);
    w.frames(10);
    const lying = site.cargo.nodes().find(n => n.item === 'capsule');
    assert.ok(lying.isEnabled(), 'he can see it with the board shut');
    assert.ok(Math.abs(s.toMetres(lying.position).y - s.toMetres(s.pod.node.position).y) < 0.2, 'standing on the floor');
    assert.ok(!save.hands && station.floor.loose.length === 1);
  },
  async 'a thing found lying out in space with no board is brought back aboard when the ship loads'() {
    const save = fresh(), station = save.stations[0], { pod } = station;
    delete station.pod;
    station.floor.loose.push({ ...pod, x: -183, z: -217 });
    const w = await aboard(save), [cap] = station.floor.loose;
    assert.ok(!w.s.garage.inside(cap.x, cap.z) && w.site.cargo.nodes().find(n => n.item === 'capsule').isEnabled());
    w.each();
  },
  async 'he cannot lift it off while he sits in a vehicle; one parked aboard the ship stays out of it'() {
    const w = await aboard(), { s, site, save, station } = w;
    w.frames(OUT);
    site.cruiser.board();
    w.frames(5);
    w.lift();
    assert.ok(!site.force.active && station.pod, 'it only shakes');
    w.frames(200);
    site.cruiser.leave();
    w.frames(120);
    const room = TUNING.parking['station-jeep-parking'];
    site.jeepKit.drive.place(room.x, room.z, 0);
    site.jeepKit.park.put(room);
    w.lift();
    w.frames(OUT);
    assert.ok(!stowed(save, 'jeep') && station.jeep, 'the UTV is in the right room');
    assert.deepEqual(w.shown(), { ...all(false), jeep: true });
    w.each();
  },
  async 'a vehicle stays on the board: it drives about on it and never off its edge into space'() {
    const w = await aboard(), { s, site } = w, { jeep, drive } = site.jeepKit;
    w.frames(OUT);
    site.jeepKit.board();
    const from = jeep.position.z;
    drive.goTo({ x: jeep.position.x, z: from - 3000 });
    w.frames(900);
    const edge = (s.projector.edge()[2] - s.grid.size.deep * s.grid.cell - s.grid.border * 2) / K;
    assert.ok(jeep.position.z < from - 100 && jeep.position.z > edge, `${jeep.position.z} of ${edge}`);
  },
  async 'the board never gets smaller than what stands on it, and the capsule remembers its size'() {
    const w = await aboard(), { s, station } = w;
    w.frames(OUT);
    s.grid.set(18, 10);
    s.pod.sized();
    const next = await aboard(upgrade(JSON.parse(w.kept.at(-1))));
    assert.deepEqual({ ...next.s.grid.size }, { across: 18, deep: 10 });
    assert.deepEqual(station.pod.size, { across: 18, deep: 10 });
    const { jeep, drive } = { jeep: w.site.jeepKit.jeep, drive: w.site.jeepKit.drive };
    drive.place(jeep.position.x - 400, jeep.position.z - 400, 0);
    s.grid.set(0, 0);
    const half = s.grid.size.across * s.grid.cell / 2 / K, mid = s.projector.edge()[0] / K;
    assert.ok(jeep.position.x > mid - half, 'still on it');
  },
  async 'a chicken\'s capsule opens the board too: the chicken walks out on it, and goes back in when it is lifted off'() {
    const save = fresh(), station = save.stations[0], garage = station.pod;
    save.chickens.push({ id: 'hen', color: 1, xp: 0, age: 1, at: 'station', roam: { station: station.id, x: 0, z: 0 } });
    capsulizeChicken(save, station, 'hen', { x: 0, z: 0 });
    const { x, z, ...cap } = station.floor.loose.pop();
    backpackOf(save)[0] = garage;
    station.pod = cap;
    const w = await aboard(save);
    w.frames(OUT);
    assert.ok(w.site.followers.has('hen') && w.s.projector.out === 1);
    w.frames(1500);
    assert.ok(w.s.garage.inside(w.site.followers.node('hen').position.x, w.site.followers.node('hen').position.z), 'it stays on the board');
    w.lift();
    assert.ok(!w.site.followers.has('hen'));
    assert.deepEqual([save.hands.holds.kind, save.hands.holds.who, save.hands.emblem], ['chicken', 'hen', 'globe']);
  },
  'the model: one emblem at a time, its touch box found by a finger, and no file leaves it empty but there'() {
    const scene = new BABYLON.Scene({}), node = new BABYLON.TransformNode('x', scene);
    capsuleInto(scene, node, 'wheel');
    const names = scene.meshes.map(m => m.name);
    assert.ok(names.includes('wheel') && !names.includes('globe') && names.includes('shell') && names.includes('capsule-touch'));
  },
});
