// Tests the zombies' capsule on the big ship's board (src/kit/site/zombies.js, src/kit/site/infestation.js, src/kit/site/army-throw.js,
// src/kit/controls/chicken-lineup.js, src/core/board.js, src/modes/orbit/pod.js): boils infest clean grass and army chickens fight zombies.
import { readFileSync } from 'node:fs';
import { assert, run, lists, brandNewSave, upgrade } from './helpers/site-world.mjs';
import { makeOrbit } from '../src/modes/orbit/index.js';
import { TUNING as ORBIT } from '../src/modes/orbit/tuning.js';
import { loadCapsule } from '../src/kit/capsule-model.js';
import { ZOMBIES, emblemOf } from '../src/core/board.js';
import { capsulesOf } from '../src/core/stowed.js';
import { emblemKeyOf } from '../src/modes/orbit/tv-menu.js';

const fromDisk = async url => {
  const b = readFileSync(new URL(`../${url}`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
};
await loadCapsule(fromDisk);
const OUT = Math.ceil((ORBIT.projector.first + ORBIT.projector.ms + ORBIT.garage.riseMs + 1500) / 16);
const total = Object.values(ZOMBIES).reduce((n, k) => n + k, 0), far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

async function ship(save = upgrade(brandNewSave())) {
  const [station] = save.stations, scene = new BABYLON.Scene({}), place = makeOrbit(fromDisk);
  place.enter({ scene, ui: document.createElement('div'), W: 1200, H: 834, game: { save, lists, keep() {} }, args: {}, cleanup() {} });
  const parts = place.parts, frames = (n, each = null) => { for (let i = 0; i < n; i++) { place.update(16); each?.(); } };
  assert.equal(await parts.loading, true, parts.error);
  frames(40);
  return { save, station, parts, s: parts.site, frames, scene };
}
// The zombies' board open.
async function open() {
  const save = upgrade(brandNewSave());
  delete save.stations[0].pod;
  save.sites = { ...save.sites, there: { id: 'there', zombies: [{ kind: 'zombie-normal', x: 0, z: 0 }] } };
  const w = await ship(save), { station, parts, frames } = w, cap = station.floor.loose.find(c => c.emblem === 'zombie');
  assert.ok(cap, 'it lies by the pod');
  station.floor.loose = station.floor.loose.filter(c => c !== cap);
  save.hands = cap;
  assert.equal(parts.pod.put(), true);
  frames(OUT);
  return { ...w, cap, horde: () => w.s.zombies.horde };
}

const SAW = ['look', 'charge', 'search']; // (what they do when they have seen him)

run({
  async 'the capsule holds chicken planet\'s zombies, none are left there, and there is only ever one such capsule'() {
    const { save, cap, station, horde } = await open();
    assert.equal(save.sites.there.zombies, undefined, 'they moved');
    assert.equal(horde().keep().length, total);
    assert.equal(emblemKeyOf(cap), 'zombie');
    assert.equal(capsulesOf(save).filter(c => c.emblem === 'zombie').length, 1);
    assert.equal(station.zombies.length, total);
  },
  async 'they wander on the land and see him neither on the ship nor in build mode; on their land they come to him, and off it they lose him'() {
    const { s, frames, horde } = await open(), box = s.edge(), was = new Map(horde().zombies.map(z => [z.id, { x: z.x, z: z.z }]));
    assert.ok(horde().zombies.some(z => z.state !== 'walking'), 'they get up first');
    frames(4800, () => horde().zombies.forEach(z => {
      assert.ok(!SAW.includes(horde().mob.mode), 'he is on the ship');
      assert.ok(z.x > box.x0 && z.x < box.x1 && z.z > box.z0 && z.z < box.z1);
    }));
    assert.ok(horde().zombies.filter(z => !was.has(z.id) || far(z, was.get(z.id)) > 60).length >= total / 2, 'they walked about');
    assert.equal(s.station.land.infestDone, true, 'infestation sequence finished through the boss boil');
    assert.ok(Object.values(s.station.land.cuts).includes(1), 'boils withered grass into brown dirt');
    const model = s.zombies.view.models.get(horde().zombies[0]);
    assert.ok(Math.abs(model.position.y - s.turf.top(model.position.x, model.position.z)) < 1, 'on the ground there');
    const him = { x: (box.x0 + box.x1) / 2, z: (box.z0 + box.z1) / 2 }, home = { ...s.player.position };
    const stand = at => { s.player.position.x = at.x; s.player.position.z = at.z; }, { building } = s;
    s.building = () => true;
    frames(100, () => stand(him));
    assert.ok(!SAW.includes(horde().mob.mode), 'he is building');
    s.building = () => false;
    frames(1500, () => stand(him));
    assert.ok(horde().mob.mode === 'charge' && horde().zombies.filter(z => z.state === 'walking').every(z => far(z, him) < 400), 'they came');
    s.building = building;
    frames(5, () => stand(home));
    assert.ok(horde().mob.mode === 'search', 'they lost him');
  },
  async 'a gun can hit them, the scanner says what they are, and closed and opened again each is where it was'() {
    const { s, save, station, parts, frames, horde } = await open();
    for (let i = 0; i < 3000 && !s.enemies().some(t => t.kind === 'zombie-medium'); i++) frames(1); // (wait for stage-2 secondary boss boil)
    const [target] = s.enemies().filter(t => t.kind === 'zombie-medium');
    target.hit();
    assert.equal(s.zombies.facts(target.node).title, 'BIG ZOMBIE');
    const before = horde().keep();
    assert.equal(parts.pod.take(), true);
    assert.equal(station.zombies, undefined);
    assert.equal(emblemOf(save.hands), 'zombie');
    assert.equal(save.hands.holds.zombies.length, total);
    const held = save.hands;
    save.hands = null; // (else, with no Force on it, it is set down)
    frames(5);
    assert.equal(horde(), null, 'none out');
    assert.deepEqual(s.enemies(), []);
    save.hands = held;
    assert.equal(parts.pod.put(), true);
    assert.deepEqual(station.zombies.map(z => [z.kind, Math.round(z.x), Math.round(z.z), z.hp]), before.map(z => [z.kind, z.x, z.z, z.hp]));
    frames(OUT);
    assert.equal(horde().keep().length, total);
  },
  async 'capture circle sucks up chickens, lineup reorders them, charge-throw scales distance, and army chickens lay mines & poof'() {
    const { s, save, frames, horde } = await open(), box = s.edge();
    frames(1800); // (let stage-1 zombies emerge from boils)
    const px = (box.x0 + box.x1) / 2, pz = box.z1 + 50;
    s.player.position.set(px, 0, pz);
    s.player.rotation.y = Math.PI; // (facing onto the zombie board: -z)
    // Put a regular hen and an army chicken inside the capture circle directly ahead of the player (-z by 62).
    save.chickens.push(
      { id: 'hen-test-1', color: 1, age: 1, at: 'station', roam: { station: s.station.id, x: px, z: pz - 58 } },
      { id: 'army-test-1', color: 0, age: 1, soldier: true, at: 'station', roam: { station: s.station.id, x: px + 10, z: pz - 62 } },
    );
    s.followers.add('hen-test-1', { x: px, z: pz - 58 });
    s.followers.add('army-test-1', { x: px + 10, z: pz - 62 });
    assert.equal(s.armyThrow.startCapture(), true, 'holding capture button shows capture circle');
    assert.equal(s.armyThrow.capturing, true);
    frames(2);
    assert.equal(s.armyThrow.count, 2, 'capture circle sucked up both chickens');
    assert.equal(s.armyThrow.stopCapture(), true, 'releasing capture button hides circle');
    assert.equal(s.armyThrow.capturing, false);
    // Reorder the lineup so the Army Chicken (index 1) is thrown first!
    s.lineup.open();
    assert.equal(s.lineup.isOpen, true);
    assert.equal(s.lineup.move(1, 0), true, 'dragged army chicken to top of lineup');
    assert.equal(s.armyThrow.pocket()[0].soldier, true);
    s.lineup.close();
    // Hold throw button to charge distance out to max onto the zombie board, then release!
    assert.equal(s.armyThrow.startCharge(), true, 'holding throw button charges distance');
    frames(55); // (~880ms charge -> deep throw onto the board)
    assert.ok(s.armyThrow.charge > 0.7, 'charge ramps up toward max throw distance');
    assert.equal(s.armyThrow.releaseCharge(), true, 'releasing throws top chicken in lineup');
    assert.equal(s.armyThrow.count, 1, 'spent 1 chicken from lineup');
    assert.equal(s.armyThrow.capsules.length, 1, 'mini-capsule in flight');
    frames(120); // (~1.9s: flight + ~1s roll -> pops open into the Army Chicken)
    assert.equal(s.armyThrow.capsules.length, 0, 'capsule popped');
    assert.equal(s.armyThrow.chickens.length, 1, 'army chicken spawned on board');
    assert.equal(s.armyThrow.chickens[0].hp, 1, 'chicken dies in 1 hit (poof)');
    assert.ok(s.armyThrow.prey({ left: box.x0, right: box.x1, front: box.z0, back: box.z1 }), 'zombies can target the army chicken');
    // Place a zombie nearby so the army chicken is scared and squats 0.5s to lay a mine-egg.
    const scout = horde().zombies.find(one => horde().shown(one) && one.state === 'walking');
    if (scout) { scout.x = s.armyThrow.chickens[0].x + 120; scout.z = s.armyThrow.chickens[0].z; }
    frames(180); // (~2.9s: scared chicken runs, squats 0.5s to lay mine-egg, zombies chase)
    assert.ok(s.armyThrow.mines.length >= 1, 'army chicken laid a land-mine egg');
    assert.ok(SAW.includes(horde().mob.mode), 'zombies spotted and chased the army chicken');
    // Put a walking zombie directly over an armed mine-egg -> explodes into a goopy mess!
    const mine = s.armyThrow.mines[0], z = horde().zombies.find(one => horde().shown(one) && one.state === 'walking');
    assert.ok(z, 'a walking zombie is on the board');
    mine.age = 1000;
    z.x = mine.x; z.z = mine.z;
    const before = horde().zombies.length;
    frames(3);
    assert.ok(horde().zombies.length < before || !horde().zombies.includes(z), 'zombie exploded on the land-mine egg');
    s.armyThrow.dispose();
  },
});
