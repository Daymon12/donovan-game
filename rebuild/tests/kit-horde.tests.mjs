// Tests the zombies' rules as plain data (kit/horde.js, S272-S292, guardrail G30), how they are drawn (kit/horde-view.js: a model
// only in the open, holes, bursts) and their models and weapons (kit/zombie.js), on a made-up land: a home clearing and a second
// open area across the trees, with chicken planet's zombie numbers (src/modes/farm/tuning.js).
import fixture from './helpers/fixture.cjs';
import { install as installBabylon } from './helpers/fake-babylon.mjs';

const { run, assert } = fixture;
const live = installBabylon();
const { createHorde } = await import('../src/kit/horde.js');
const { createHordeView } = await import('../src/kit/horde-view.js');
const { makeZombie, makeHole, makeBurst, reaches, ARMED, LOOKS } = await import('../src/kit/zombie.js');
const { TUNING } = await import('../src/modes/farm/tuning.js');
const { membersOf } = await import('../src/core/groups.js');

const Z = TUNING.zombies;
const home = { left: 0, right: 1020, front: 0, back: 900, draw: 1 };
const next = { left: 3000, right: 4020, front: 0, back: 900, draw: 0 };
const bounds = { minX: -2000, maxX: 6000, minZ: -2000, maxZ: 3000 };
const inside = (a, z) => z.x > a.left && z.x < a.right && z.z > a.front && z.z < a.back;
const horde = (over = {}) => createHorde({ tuning: Z, areas: [home, next], bounds, ...over });
const run$ = (h, ms, opts) => { for (let t = 0; t < ms; t += 50) h.update(50, typeof opts === 'function' ? opts() : opts); };
const total = Object.values(Z.types).reduce((n, t) => n + t.count, 0);

run({
  'the four zombie types live on the land from the start, about 12 of them in the zombie area (S273, S283)': () => {
    const h = horde();
    assert.equal(h.zombies.length, total);
    assert.deepEqual([...new Set(h.zombies.map(z => z.kind))].sort(), membersOf('zombie').sort());
    run$(h, 20000);
    const open = h.zombies.filter(z => z.state === 'walking' && inside(home, z)).length;
    assert.ok(open >= 8 && open <= 15, `${open} in the open`);
    const boss = h.zombies.find(z => z.kind === 'zombie-boss');
    assert.ok(!inside(home, boss), 'the big boss rests in the trees');
  },
  'they are never made at random: with nothing knocked out, the same zombies are there ten minutes on (G30)': () => {
    const h = horde(), ids = h.zombies.map(z => z.id).join();
    run$(h, 600000);
    assert.equal(h.zombies.map(z => z.id).join(), ids);
  },
  'the same zombie that leaves one open area walks through the trees and comes out in the next (S292, G30)': () => {
    const h = horde({ areas: [{ ...home, draw: 1 }, { ...next, draw: 1 }] }), seen = new Map();
    for (let t = 0; t < 1200000; t += 50) {
      h.update(50);
      for (const z of h.zombies) {
        const where = inside(home, z) ? 'home' : inside(next, z) ? 'next' : 'trees';
        const trail = seen.get(z.id) ?? [];
        if (trail.at(-1) !== where) trail.push(where);
        seen.set(z.id, trail);
        if (where === 'trees') assert.ok(!h.shown(z) || z.state === 'digging', 'in the trees it is not drawn');
      }
    }
    const crossed = [...seen.values()].some(trail => trail.join().includes('home,trees,next'));
    assert.ok(crossed, 'one walked from the zombie area through the trees into the next');
  },
  'new ones come up out of the ground: a hole opens, it climbs out, then it walks (S276)': () => {
    const h = horde(), digger = h.zombies.find(z => z.state === 'under');
    assert.ok(digger, 'some start under the ground');
    run$(h, 200);
    assert.equal(digger.state, 'digging');
    assert.ok(h.events.some(e => e.type === 'hole' && e.id === digger.id));
    assert.ok(!h.shown(digger), 'the hole opens first');
    run$(h, Z.dig.holeMs);
    assert.ok(h.shown(digger), 'it climbs out');
    run$(h, Z.dig.climbMs);
    assert.equal(digger.state, 'walking');
  },
  'a hole never opens near him or the ship (S276)': () => {
    const h = horde(), away = [{ x: 500, z: 450 }];
    const holes = [];
    for (let t = 0; t < 600000; t += 50) {
      h.update(50, { away });
      holes.push(...h.events.splice(0).filter(e => e.type === 'hole'));
      if (t % 30000 === 0) h.zombies.filter(z => z.state === 'walking').slice(0, 1).forEach(z => h.hit(z, 99));
    }
    assert.ok(holes.length > 3, `${holes.length} holes`);
    for (const e of holes) assert.ok(Math.hypot(e.x - 500, e.z - 450) >= Z.dig.away * Z.scale - 30, `a hole at ${e.x}, ${e.z}`);
  },
  'a hit flashes it and takes hp; at none it bursts and is gone, and later another comes from the ground or the trees (S272, S273)': () => {
    const h = horde();
    run$(h, 10000);
    const medium = h.zombies.find(z => z.kind === 'zombie-medium' && z.state === 'walking');
    assert.equal(h.hit(medium), false);
    assert.equal(medium.hp, Z.types['zombie-medium'].hp - 1);
    assert.ok(medium.flash > 0, 'it flashes');
    assert.equal(h.hit(medium, 99), true);
    assert.ok(!h.zombies.includes(medium), 'gone');
    assert.ok(h.events.some(e => e.type === 'burst' && e.id === medium.id));
    run$(h, Z.replaceMs - 1000);
    assert.equal(h.zombies.filter(z => z.kind === 'zombie-medium').length, 0, 'not straight back');
    run$(h, 1100);
    const back = h.zombies.find(z => z.kind === 'zombie-medium');
    assert.ok(back && (back.state === 'digging' || !back.open), 'it comes up out of the ground or out of the trees');
    const ways = new Set();
    for (let n = 0; n < 6; n++) {
      h.hit(h.zombies.find(z => z.kind === 'zombie-normal' && z.state === 'walking'), 99);
      run$(h, Z.replaceMs + 100);
      const fresh = h.zombies.at(-1);
      ways.add(fresh.state === 'digging' ? 'ground' : 'trees');
    }
    assert.deepEqual([...ways].sort(), ['ground', 'trees']);
  },
  'with the ship flying, those the camera sees follow it and crowd under it; out of view they lose it and wander (S286)': () => {
    const h = horde();
    run$(h, 15000);
    const ship = { x: 500, z: 450 }, sees = (x, z) => Math.hypot(x - ship.x, z - ship.z) < 700;
    const inView = h.zombies.filter(z => z.state === 'walking' && sees(z.x, z.z));
    assert.ok(inView.length >= 5, `${inView.length} in view`);
    run$(h, 20000, { ship, sees });
    for (const z of inView) assert.ok(Math.hypot(z.x - ship.x, z.z - ship.z) < Z.crowd + 120, `${z.kind} crowds under the ship`);
    const far = { x: 5500, z: 2500 }; // (it flies off much faster than they walk)
    run$(h, 3000, { ship: far, sees: (x, z) => Math.hypot(x - far.x, z - far.z) < 700 });
    assert.ok(h.zombies.every(z => !z.chasing), 'they lost it');
  },
  'zombies in the trees follow the ship too, unseen, and walk out to it (S288)': () => {
    const h = horde();
    const hidden = h.zombies.find(z => !z.open && z.kind !== 'zombie-boss');
    const ship = { x: hidden.x + 300, z: hidden.z }, sees = () => true;
    const before = Math.hypot(ship.x - hidden.x, ship.z - hidden.z);
    run$(h, 3000, { ship, sees });
    assert.ok(hidden.chasing && Math.hypot(ship.x - hidden.x, ship.z - hidden.z) < before);
  },
  'the big boss rests deep in the trees and comes out every few minutes (S273)': () => {
    const h = horde(), boss = h.zombies.find(z => z.kind === 'zombie-boss');
    run$(h, Z.boss.firstMs - 1000);
    assert.ok(boss.resting && !inside(home, boss));
    run$(h, Z.boss.outMs - 1000);
    assert.ok(!boss.resting, 'out');
    assert.ok(Math.hypot(boss.x - 510, boss.z - 450) < Math.hypot(510 - bounds.maxX, 0) / 2, 'on its way into the zombie area');
  },
  'kept and brought back, each stands where it was, with its hp (S272)': () => {
    const h = horde();
    run$(h, 10000);
    h.hit(h.zombies.find(z => z.kind === 'zombie-medium'));
    const kept = h.keep(), back = createHorde({ tuning: Z, areas: [home, next], bounds, kept });
    assert.deepEqual(back.keep().map(k => [k.kind, k.x, k.z, k.hp]), kept.map(k => [k.kind, k.x, k.z, k.hp]));
  },
  'every zombie\'s weapon is its hands: they reach the ground, never the ship in the air (S285)': () => {
    for (const kind of membersOf('zombie')) {
      assert.ok(ARMED[kind]?.length, `${kind} has weapons`);
      assert.ok(reaches(kind, 'ground') && !reaches(kind, 'air'), kind);
    }
  },
  'every type has a model; the medium boss is 1.25 and the big boss 2.2 times as big; all of it is disposed': () => {
    const scene = new BABYLON.Scene({}), meshes = live.meshes;
    for (const kind of membersOf('zombie')) {
      const model = makeZombie(scene, kind);
      assert.equal(model.kind, kind);
      model.dispose();
    }
    assert.equal(LOOKS['zombie-medium'].size, 1.25);
    assert.equal(LOOKS['zombie-boss'].size, 2.2);
    makeHole(scene, 0, 0).dispose();
    const burst = makeBurst(scene, 0, 0, 'zombie-fast');
    while (burst.update(50));
    assert.equal(live.meshes, meshes, 'nothing left behind');
    scene.dispose();
  },
  'a zombie gets a model only while it is out in the open; in the trees it is only a position (S288, S292)': () => {
    const scene = new BABYLON.Scene({}), h = horde(), view = createHordeView(scene, h, Z);
    for (let t = 0; t < 120000; t += 50) {
      h.update(50);
      view.update(50);
      for (const z of h.zombies) assert.equal(view.models.has(z), h.shown(z), `${z.kind} ${z.state} open ${z.open}`);
    }
    assert.ok(view.models.size >= 6 && view.models.size < h.zombies.length, `${view.models.size} drawn of ${h.zombies.length}`);
    view.dispose();
    scene.dispose();
  },
  'holes fill in and fade away; a burst leaves nothing behind (S276, S281)': () => {
    const scene = new BABYLON.Scene({}), h = horde(), view = createHordeView(scene, h, Z), meshes = live.meshes;
    const step = ms => { for (let t = 0; t < ms; t += 50) { h.update(50); view.update(50); } };
    step(3000);
    const first = [...view.holes];
    assert.ok(first.length > 0, 'a hole is open');
    step(Z.dig.holeMs + Z.dig.climbMs + Z.dig.staysMs + Z.dig.fadeMs + 8000);
    assert.ok(first.every(hole => !view.holes.includes(hole) && hole.node.disposed), 'filled in and faded');
    const z = h.zombies.find(z => view.models.has(z));
    h.hit(z, 99);
    step(Z.burstMs + 100);
    assert.ok(!view.models.has(z));
    view.dispose();
    assert.ok(live.meshes <= meshes, 'nothing left behind');
    scene.dispose();
  },
});
