// Tests capsules in the station (src/kit/site/capsules.js, src/kit/site/scanner.js, src/kit/controls/hologram.js, S441, S444, S445,
// S447, S453): a finished scan opens the panel saying SUCCESS with EXIT and CAPSULIZE; CAPSULIZE turns a chicken, a loose thing or a
// ship slot's crate into a floating pill capsule; the Force moves a capsule into a ship slot; running over a capsule picks it up into
// a free person slot (S479), and an enemy coming up to one breaks it, and it becomes what it was; while a scan goes on SCANNING shows over a filling bar.
import { run, assert, enter, newSave, home } from './helpers/site-world.mjs';
import { fire } from './helpers/fake-dom.mjs';
import { backpackOf, outOfBackpack, intoBackpack } from '../src/core/backpack.js';

const steps = (place, n) => { for (let i = 0; i < n; i++) place.update(16); };
const find = (node, cls) => node.className?.split?.(' ').includes(cls) ? node : node.children?.map(c => find(c, cls)).find(Boolean);
const capsules = save => home.looseOf(home.homeOf(save)).filter(c => c.item === 'capsule');
// A station with a chicken walking about it, far from him.
function world() {
  const save = newSave(), station = home.homeOf(save);
  save.chickens.push({ id: 'hen', color: 1, xp: 0, at: 'station', roam: { station: station.id, x: -100, z: -380 } });
  const w = enter(save);
  steps(w.place, 2);
  return w;
}
const scanned = (w, node) => w.s.scannerStick && w.s.hologram.open(node, { title: 'CHICKEN', rows: [] },
  { success: true, capsulize: w.s.capsules.offer(node) });

run({
  'a finished scan says SUCCESS and offers EXIT and CAPSULIZE; EXIT closes it (S444, S453)': () => {
    const w = world(), node = w.s.followers.node('hen');
    scanned(w, node);
    const panel = find(w.ui, 'holo');
    assert.ok(find(panel, 'holo-success'), 'SUCCESS');
    assert.ok(find(panel, 'holo-capsulize') && find(panel, 'holo-exit'));
    fire(find(panel, 'holo-exit'), 'click', { stopPropagation() {} });
    assert.equal(w.s.hologram.isOpen, false);
    assert.equal(capsules(w.save).length, 0, 'EXIT makes nothing');
  },
  'CAPSULIZE turns the chicken into a floating pill where it stood; the Force puts it in a ship slot (S441, S444)': () => {
    const w = world(), { s, save, gesture, byKind, scene, place } = w;
    const at = { x: s.followers.node('hen').position.x, z: s.followers.node('hen').position.z };
    scanned(w, s.followers.node('hen'));
    fire(find(w.ui, 'holo-capsulize'), 'click', { stopPropagation() {} });
    assert.equal(s.hologram.isOpen, false);
    assert.equal(save.chickens.find(c => c.id === 'hen').at, 'capsule');
    assert.equal(s.followers.has('hen'), false);
    const [cap] = capsules(save);
    assert.ok(cap && Math.hypot(cap.x - at.x, cap.z - at.z) < 1, 'lying where it stood');
    const pill = byKind('loose-item').find(n => n.item === 'capsule');
    assert.ok(pill, 'drawn as a capsule');
    save.ship.slots[5] = null;
    gesture('hold', pill);
    assert.ok(s.force.active && save.hands?.item === 'capsule', 'the Force lifts a capsule with no scan');
    const free = byKind('slot').find(n => n.slot === 5);
    scene.pickResult = { hit: true, pickedMesh: scene.meshes.find(m => { for (let p = m; p; p = p.parent) if (p === free) return true; return false; }),
      pickedPoint: free.position };
    s.actions.handle({ type: 'tap', x: 5, y: 5 });
    steps(place, 20);
    assert.equal(save.ship.slots[5]?.item, 'capsule');
    assert.deepEqual(save.ship.slots[5].holds, { kind: 'chicken', who: 'hen' });
  },
  'running over a capsule picks it up into a free person slot; with none free it stays; the Force takes it out again (S479)': () => {
    const w = world(), { s, save, place } = w;
    scanned(w, s.followers.node('hen'));
    fire(find(w.ui, 'holo-capsulize'), 'click', { stopPropagation() {} });
    const [cap] = capsules(save);
    steps(place, 5);
    assert.equal(capsules(save).length, 1, 'nothing near it: it stays');
    s.jeepKit.jeep.position.set(cap.x + 5, 0, cap.z); // (the jeep comes up to it: nothing happens)
    steps(place, 3);
    assert.equal(capsules(save).length, 1, 'the jeep leaves it be');
    s.jeepKit.jeep.position.set(cap.x + 900, 0, cap.z);
    const pack = backpackOf(save), full = pack.slice();
    pack.fill({ item: 'capsule', count: 1, single: true, holds: { kind: 'item', item: 'log', count: 1 } });
    s.player.position.set(cap.x + 5, 0, cap.z); // (he runs over it with no free slot)
    steps(place, 3);
    assert.equal(capsules(save).length, 1, 'no free slot: it stays on the ground');
    pack.splice(0, pack.length, ...full);
    s.player.position.set(cap.x + 600, 0, cap.z); steps(place, 2);
    s.player.position.set(cap.x + 5, 0, cap.z); // (he runs over it)
    steps(place, 3);
    assert.equal(capsules(save).length, 0, 'picked up');
    const ring = backpackOf(save).findIndex(x => x?.item === 'capsule');
    assert.ok(ring >= 0, 'in one of his person slots');
    assert.deepEqual(backpackOf(save)[ring].holds, { kind: 'chicken', who: 'hen' });
    assert.equal(save.chickens.find(c => c.id === 'hen').at, 'capsule', 'still in its capsule');
    assert.equal(s.followers.has('hen'), false);
    assert.ok(outOfBackpack(save, ring) && save.hands?.item === 'capsule', 'out of the ring, held by the Force');
    assert.ok(intoBackpack(save, ring) && backpackOf(save)[ring]?.item === 'capsule' && !save.hands, 'and back in');
  },
  'a zombie coming up to a capsule breaks it, and the chicken walks out where it lay (S445, S447, S479)': () => {
    const w = world(), { s, save, place } = w;
    scanned(w, s.followers.node('hen'));
    fire(find(w.ui, 'holo-capsulize'), 'click', { stopPropagation() {} });
    const [cap] = capsules(save);
    steps(place, 5);
    s.enemies = () => [{ x: cap.x + 5, z: cap.z }];
    steps(place, 3);
    assert.equal(capsules(save).length, 0, 'touched: it broke');
    assert.equal(save.chickens.find(c => c.id === 'hen').at, 'station');
    assert.ok(s.followers.has('hen'), 'the chicken is out again');
  },
  'a loose log and a ship slot’s crate capsulize in place; a zombie or the jeep is offered no CAPSULIZE yet': () => {
    const save = newSave(), station = home.homeOf(save);
    home.looseOf(station).push({ item: 'log', count: 1, single: true, x: 300, z: -420 });
    const w = enter(save), { s, byKind } = w;
    const log = byKind('loose-item').find(n => n.item === 'log');
    s.capsules.offer(log)();
    assert.deepEqual(capsules(save)[0].holds, { kind: 'item', item: 'log', count: 1, single: true });
    const i = save.ship.slots.findIndex(x => x && !x.who);
    s.capsules.offer(byKind('slot').find(n => n.slot === i))();
    assert.equal(save.ship.slots[i].item, 'capsule');
    assert.equal(s.capsules.offer(s.jeepKit.jeep), null);
  },
  'while a scan goes on, SCANNING shows over a bar that fills; it goes when the scan stops (S453)': () => {
    const w = world(), { s, place } = w;
    s.player.scanning = true; s.player.scanProgress = 0.4;
    steps(place, 1);
    const bar = find(w.ui, 'scan-bar');
    assert.ok(bar, 'shown');
    assert.ok(JSON.stringify(bar.children.map(c => c.textContent)).includes('SCANNING'));
    assert.equal(find(bar, 'scan-fill').style.width, '40%');
    s.player.scanning = false;
    steps(place, 1);
    assert.equal(find(w.ui, 'scan-bar'), undefined);
  },
});
