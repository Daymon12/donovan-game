// Tests the pen's size (src/kit/farm-buildings.js SHAPES.pen) and what becomes of a pen saved when pens were smaller (src/kit/site/pen-room.js,
// src/kit/site/coop.js): each of a full pen's chickens has room, and an old pen moves just far enough to stand clear, its
// chickens with it, on the farm and on the big ship's board; one that has room stays exactly where it is.
import { readFileSync } from 'node:fs';
import { run, assert, visit, steps, newSave, rigAboard } from './helpers/farm-world.mjs';
import { lists, brandNewSave, upgrade } from './helpers/site-world.mjs';
import { makeOrbit } from '../src/modes/orbit/index.js';
import { TUNING as ORBIT } from '../src/modes/orbit/tuning.js';
import { loadCapsule } from '../src/kit/capsule-model.js';

const { SHAPES } = await import('../src/kit/farm-buildings.js');
const { TUNING } = await import('../src/kit/site/tuning.js');
const { TUNING: FARM } = await import('../src/modes/farm/tuning.js');
const { PARKING_IDS } = await import('../src/kit/site/layout.js');
const { METRE } = await import('../src/kit/hen.js');
const { placedOf, storagesOf } = await import('../src/core/storage.js');
const { insidePen, pennedIn, wanderSpot } = await import('../src/kit/site/coop.js');
const { hasRoom } = await import('../src/kit/site/pen-room.js');
const P = SHAPES.pen, OLD = { w: 240, d: 180 };

const box = (at, w, d) => ({ x: at.x, z: at.z, w, d });
const penBox = pen => (Math.abs(Math.sin(pen.turn ?? 0)) > 0.5 ? box(pen, P.d, P.w) : box(pen, P.w, P.d));
const clear = (a, b) => Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.z - b.z) >= (a.d + b.d) / 2;
const hen = (id, pen, station, dx) => ({ id, color: 1, xp: 0, age: 1, soldier: false, farmer: false, home: pen.id, at: 'station',
  roam: { station: station.id, x: pen.x + dx, z: pen.z, pen: pen.id } });

// A farm as saved before: its pen in the middle it had, the storage close behind it.
function oldFarm(at = { x: 40, z: 110 }) {
  const world = visit(rigAboard(newSave())), { s } = world, pen = { id: 'pen-2', kind: 'pen', turn: 0, food: 3, water: 3, eggs: [], ...at };
  storagesOf(s.station).push({ x: 90, z: 250, turn: 0, slots: [{ item: 'log', count: 1 }] });
  s.storages.refresh();
  s.save.chickens.push(hen('one', pen, s.station, 10), hen('two', pen, s.station, -30));
  s.followers.add('one', { x: pen.x + 10, z: pen.z });
  placedOf(s.station).push(pen);
  s.placed.refresh();
  return { ...world, pen };
}

const fromDisk = async url => {
  const b = readFileSync(new URL(`../${url}`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
};
await loadCapsule(fromDisk);
// The chicken farm's board open, its pen near the front edge as it was left when pens were smaller.
async function oldBoard(old = true) {
  const save = upgrade(brandNewSave()), [station] = save.stations, scene = new BABYLON.Scene({}), place = makeOrbit(fromDisk);
  delete station.pod;
  station.floor.loose = [];
  place.enter({ scene, ui: document.createElement('div'), W: 1200, H: 834, game: { save, lists, keep() {} }, args: {}, cleanup() {} });
  await place.parts.loading;
  const s = place.parts.site, frames = n => { for (let i = 0; i < n; i++) place.update(16); };
  frames(40);
  const cap = station.floor.loose.find(c => c.emblem === 'chicken'), pen = cap.holds.buildings.find(b => b.kind === 'pen');
  station.floor.loose = station.floor.loose.filter(c => c !== cap);
  const made = { x: pen.x, z: pen.z };
  if (old) {
    Object.assign(pen, { x: 550, z: -960 });
    cap.holds.hens.forEach((h, i) => Object.assign(h, { x: 550 + i * 20, z: -960 }));
  }
  save.hands = cap;
  place.parts.pod.put();
  frames(Math.ceil((ORBIT.projector.first + ORBIT.projector.ms + ORBIT.garage.riseMs + 1500) / 16));
  return { s, station, save, made, pods: place.parts.pod, frames, pen: placedOf(station).find(b => b.kind === 'pen') };
}
const board = await oldBoard(), fresh = await oldBoard(false);

run({
  'a full pen has room: more than twice as big as it was first, wider and deeper, and more than two chickens’ width each way for each to walk in': () => {
    assert.ok(P.w * P.d >= 2 * OLD.w * OLD.d && P.w >= 1.25 * OLD.w && P.d >= 1.25 * OLD.d);
    const m = 22, coop = (P.coop.w + 24) * (P.coop.d + 24), each = ((P.w - m * 2) * (P.d - m * 2) - coop) / TUNING.life.perPen;
    assert.ok(Math.sqrt(each) > 2 * 0.65 * METRE, `${Math.sqrt(each)} each way`);
  },
  'its coop, pail and trough stand inside the fence, clear of each other and the gate': () => {
    const parts = [box(P.coop, P.coop.w, P.coop.d), box(P.pail, 22, 22), box(P.trough, 56, 26), box({ x: 0, z: -P.d / 2 }, P.gate, 60)];
    parts.slice(0, 3).forEach((p, i) => {
      assert.ok(Math.abs(p.x) + p.w / 2 < P.w / 2 && Math.abs(p.z) + p.d / 2 < P.d / 2);
      parts.slice(i + 1).forEach(o => assert.ok(clear(p, o)));
    });
  },
  'a chicken strolls to no spot in the coop, the trough or the pail': () => {
    let n = 7;
    const rand = () => (n = (n * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 3000; i++) {
      const p = wanderSpot(rand), at = box(p, 12, 12);
      for (const part of [box(P.coop, P.coop.w, P.coop.d), box(P.trough, 56, 26), box(P.pail, 22, 22)]) assert.ok(clear(at, part), `${p.x}, ${p.z}`);
      assert.ok(Math.abs(p.x) < P.w / 2 - 15 && Math.abs(p.z) < P.d / 2 - 15, 'inside the fence');
    }
  },
  'an old pen on the farm moves only as far as it must to stand clear of the storage behind it, its chickens with it': () => {
    const { s, place, pen } = oldFarm(), was = { ...pen };
    steps(place, 3);
    assert.ok(clear(penBox(pen), box(storagesOf(s.station)[0], 60, 42)), `at ${pen.x}, ${pen.z}`);
    assert.ok(Math.hypot(pen.x - was.x, pen.z - was.z) < 250, 'not far');
    assert.ok(s.ground.dirt(penBox(pen)), 'on dirt');
    const node = s.placed.nodes().find(n => n.entry === pen);
    assert.deepEqual([node.position.x, node.position.z], [pen.x, pen.z], 'drawn there');
    for (const c of pennedIn(s.save, pen)) assert.ok(insidePen(pen, s.followers.node(c.id).position), `${c.id} is in it`);
    assert.deepEqual([pen.food, pen.water, pennedIn(s.save, pen).length], [3, 3, 2], 'nothing lost');
    const now = { x: pen.x, z: pen.z };
    s.station.floor.loose.push({ item: 'log', count: 1, single: true, x: pen.x, z: pen.z });
    s.cargo.refresh();
    steps(place, 3);
    assert.deepEqual({ x: pen.x, z: pen.z }, now, 'and it is done once, never again');
  },
  'chickens in their pen stroll, or trot to what they want: none goes faster, and a run-off is a run, not a leap': () => {
    const { s, place, pen } = oldFarm(), at = new Map();
    let fastest = 0;
    for (let i = 0; i < 75; i++) {
      steps(place, 20);
      for (const c of pennedIn(s.save, pen).map(one => s.followers.node(one.id)).filter(Boolean)) {
        const was = at.get(c.who), now = { x: c.position.x, z: c.position.z };
        if (was) fastest = Math.max(fastest, Math.hypot(now.x - was.x, now.z - was.z) / 320);
        at.set(c.who, now);
      }
    }
    assert.ok(fastest > 0.012 && fastest < 0.08, `${fastest} a ms`);
    assert.ok(TUNING.life.runPace > TUNING.life.trotPace && TUNING.life.trotPace > TUNING.life.walkPace && TUNING.life.runPace <= TUNING.follow.run);
  },
  'a pen saved with room for the smaller size is looked at again': () => {
    const { s, place, pen } = oldFarm();
    pen.roomy = true;
    steps(place, 3);
    assert.ok(hasRoom(pen) && clear(penBox(pen), box(storagesOf(s.station)[0], 60, 42)));
  },
  'a farm from when pens were smaller gives its pen room: the parking squares he never moved make way, one he moved stays': () => {
    const real = save => visit(save, { raised: false }), save = rigAboard(newSave()), first = real(save), OLD = FARM.dockBefore, [jeep, trailer] = PARKING_IDS;
    first.place.exit();
    const site = save.sites[FARM.dockId];
    Object.assign(site.layout, { [jeep]: { ...OLD.jeep, turn: 0 }, [trailer]: { x: 100, z: -340, turn: 0 } });
    Object.assign(placedOf(site).find(b => b.kind === 'pen'), { x: 40, z: 70, roomy: undefined });
    const { s, place } = real(save), pen = placedOf(s.station).find(b => b.kind === 'pen');
    steps(place, 3);
    const apart = (o, w, d) => Math.abs(pen.x - o.x) >= (P.w + w) / 2 || Math.abs(pen.z - o.z) >= (P.d + d) / 2;
    assert.deepEqual([s.layout.parkingSpot(jeep).x, s.layout.parkingSpot(trailer).x], [FARM.dock.jeep.x, 100]);
    const spot = s.layout.parkingSpot(jeep), ship = s.layout.box('ship');
    assert.ok(apart(storagesOf(s.station)[0], 60, 42) && apart(spot, spot.w, spot.d) && apart(ship, ship.w, ship.d), `${pen.x}, ${pen.z}`);
  },
  'a pen that has room stays exactly where it is': () => {
    const { place, pen } = oldFarm({ x: 5, z: -80 });
    steps(place, 3);
    assert.deepEqual([pen.x, pen.z], [5, -80]);
  },
  'an old pen by the board’s edge comes in, all of it on the board and clear of the rest, its chickens in it': () => {
    const { s, station, save, pen } = board, b = penBox(pen);
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      assert.ok(s.hasFloor({ x: pen.x + i * b.w / 2, z: pen.z + j * b.d / 2 }) && s.onBoard(pen.x + i * b.w / 2, pen.z + j * b.d / 2), `corner ${i}, ${j}`);
      const corner = { x: pen.x + i * (b.w / 2 - 1), z: pen.z + j * (b.d / 2 - 1) };
      assert.ok(s.ground.colourAt(corner) !== null, `corner ${i}, ${j} stands on the land, not on the rim`);
    }
    for (const o of placedOf(station).filter(one => one !== pen)) assert.ok(clear(b, box(o, SHAPES[o.kind].w, SHAPES[o.kind].d)), o.kind);
    assert.equal(pennedIn(save, pen).length, 3);
    for (const c of pennedIn(save, pen)) assert.ok(insidePen(pen, s.followers.node(c.id).position), `${c.id} is in it`);
  },
  'the chickens on the board stand on its ground, those that have walked and those that have not, never left hanging above it': () => {
    for (const { s, frames } of [board, fresh]) {
      const air = new Map(); // (frames in the air on end: a step down from the grass is a short drop)
      for (let i = 0; i < 1500; i++) {
        frames(1);
        for (const n of s.followers.nodes()) {
          const off = n.position.y - s.ground.heightAt(n.position.x, n.position.z);
          air.set(n.who, Math.abs(off) < 1 ? 0 : (air.get(n.who) ?? 0) + 1);
          assert.ok(air.get(n.who) < 30, `${n.who} hangs ${off} above it`);
        }
      }
    }
  },
  'a new chicken capsule’s own pen stands clear as it comes, and packed up and opened again it is where it was, with its chickens': () => {
    const { s, save, station, made, pods, frames, pen } = fresh, was = { x: pen.x, z: pen.z }, at = s.pod.node.position;
    assert.ok(Math.abs(pen.x - made.x) < 200 && hasRoom(pen));
    for (const o of placedOf(station).filter(one => one !== pen)) assert.ok(clear(penBox(pen), box(o, SHAPES[o.kind].w, SHAPES[o.kind].d)), o.kind);
    for (const o of storagesOf(station)) assert.ok(clear(penBox(pen), box(o, 60, 42)), 'storage');
    for (const o of station.floor.loose.filter(one => one.item !== 'capsule')) assert.ok(!insidePen(pen, o), o.item);
    const count = pennedIn(save, pen).length;
    assert.ok(count >= 3, `at least 3 chickens (${count})`);
    s.player.position.set(at.x + 200, 0, at.z);
    assert.equal(pods.take(), true);
    assert.equal(pods.put(), true);
    frames(200);
    const again = placedOf(station).find(b => b.kind === 'pen');
    assert.deepEqual([again.x, again.z, hasRoom(again)], [was.x, was.z, true]);
    for (const c of pennedIn(save, again)) assert.ok(insidePen(again, s.followers.node(c.id).position), `${c.id} is in it`);
    assert.ok(pennedIn(save, again).length >= count, 'all chickens came back');
    const farmers = pennedIn(save, again).filter(c => c.farmer);
    assert.ok(farmers.length === 1 && !farmers[0].roam.inside, 'one farmer, and the folding land sends it to no school');
  },
});
