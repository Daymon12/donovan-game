// Tests the zombies' rules as plain data (kit/horde.js, guardrail G30) and how they are drawn (kit/horde-view.js, kit/zombie.js, kit/boil.js) on a made-up
// land, with the board's numbers (src/kit/site/tuning.js): where they may go, hits, holes and bursts. What they do
// together is tested in kit-mob.tests.mjs.
import fixture from './helpers/fixture.cjs';
import { install as installBabylon } from './helpers/fake-babylon.mjs';

const { run, assert } = fixture;
const live = installBabylon();
const { createHorde } = await import('../src/kit/horde.js');
const { createHordeView } = await import('../src/kit/horde-view.js');
const { makeZombie, makeHole, makeBurst, makeShieldHit, reaches, ARMED, LOOKS } = await import('../src/kit/zombie.js');
const { TUNING } = await import('../src/kit/site/tuning.js');
const { membersOf } = await import('../src/core/groups.js');
const { ZOMBIES } = await import('../src/core/board.js');

const Z = TUNING.zombies, area = { left: -600, right: 600, front: -700, back: 0 };
const horde = (over = {}) => createHorde({ tuning: Z, area, counts: ZOMBIES, ...over });
const run$ = (h, ms, opts, each = () => {}) => { for (let t = 0; t < ms; t += 50) { h.update(50, opts); each(t); } };
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const on = z => z.x >= area.left && z.x <= area.right && z.z >= area.front && z.z <= area.back;

run({
  'the same ones live there and never leave the land, whatever they do (G30)': () => {
    const h = horde(), ids = h.zombies.map(z => z.id).join();
    assert.deepEqual([...new Set(h.zombies.map(z => z.kind))].sort(), membersOf('zombie').sort());
    run$(h, 300000, {}, () => h.zombies.forEach(z => assert.ok(on(z))));
    assert.equal(h.zombies.map(z => z.id).join(), ids);
  },
  'nothing they cannot stand on is walked over': () => {
    const pond = (x, z) => Math.hypot(x, z + 350) < 150, h = horde({ free: (x, z) => !pond(x, z) });
    run$(h, 200000, {}, () => h.zombies.forEach(z => assert.ok(!pond(z.x, z.z))));
  },
  'a hit flashes it and takes hp; at none it bursts, and later another digs itself up out of the ground, not near him (S272, S276)': () => {
    const h = horde(), away = [{ x: 0, z: -350 }], medium = h.zombies.find(z => z.kind === 'zombie-medium');
    run$(h, 12000);
    assert.equal(h.hit(medium), false);
    assert.equal(medium.hp, Z.types['zombie-medium'].hp - 1);
    assert.ok(medium.flash > 0, 'it flashes');
    assert.equal(h.hit(medium, 99), true);
    assert.ok(!h.zombies.includes(medium) && h.events.some(e => e.type === 'burst' && e.id === medium.id), 'gone');
    run$(h, Z.replaceMs - 1000, { away });
    assert.equal(h.zombies.filter(z => z.kind === 'zombie-medium').length, ZOMBIES['zombie-medium'] - 1, 'not straight back');
    run$(h, 1100, { away });
    const back = h.zombies.find(z => z.kind === 'zombie-medium' && z.state === 'digging');
    assert.ok(back.state === 'digging' && !h.shown(back) && far(back, away[0]) >= Z.dig.away - 1, 'the hole opens first');
    assert.ok(h.events.some(e => e.type === 'hole' && e.id === back.id));
    run$(h, Z.dig.holeMs, { away });
    assert.ok(back.state === 'rising' && h.shown(back), 'it comes out lying down');
    run$(h, Z.types['zombie-medium'].rise, { away });
    assert.equal(back.state, 'walking');
  },
  'kept and brought back, each stands where it was with its hp, and one knocked out still comes back (S272)': () => {
    const h = horde();
    run$(h, 10000);
    h.hit(h.zombies.find(z => z.kind === 'zombie-medium'));
    h.hit(h.zombies.find(z => z.kind === 'zombie-normal'), 99);
    const kept = JSON.parse(JSON.stringify(h.keep())), back = createHorde({ tuning: Z, area, kept });
    assert.deepEqual(back.keep(), kept);
    assert.equal(back.zombies.length, h.zombies.length);
    run$(back, Z.replaceMs + 100);
    assert.equal(back.zombies.length, h.zombies.length + 1);
  },
  'every zombie\'s weapon is its hands: they reach the ground, never the ship in the air (S285)': () => {
    for (const kind of membersOf('zombie')) {
      assert.ok(ARMED[kind]?.length && LOOKS[kind] && Z.types[kind], kind);
      assert.ok(reaches(kind, 'ground') && !reaches(kind, 'air'), kind);
    }
  },
  'each is drawn while it is shown; holes fade away and bursts leave nothing behind (S276, S281)': () => {
    const scene = new BABYLON.Scene({}), meshes = live.meshes, h = horde(), view = createHordeView(scene, h, Z, { groundAt: () => 12 });
    const step = ms => { for (let t = 0; t < ms; t += 50) { h.update(50); view.update(50); } };
    step(1000);
    assert.equal(view.models.size, h.zombies.length);
    const z = h.zombies[0];
    h.hit(z, 99);
    step(100);
    assert.ok(!view.models.has(z));
    step(Z.replaceMs + 200);
    assert.equal(view.holes.length, 1, 'a hole is open');
    assert.ok(view.holes[0].node.position.y >= 12, 'on the ground there');
    step(5000);
    step(Z.dig.holeMs + Z.dig.climbMs + Z.dig.staysMs + Z.dig.fadeMs + 1000);
    assert.equal(view.holes.length, 0);
    assert.equal(view.models.size, h.zombies.length);
    view.dispose();
    makeHole(scene, 0, 0).dispose();
    makeZombie(scene, 'zombie-boss').dispose();
    const burst = makeBurst(scene, 0, 0, 'zombie-fast');
    while (burst.update(50));
    const shield = makeShieldHit(scene, 0, 0, 0, 1.5);
    while (shield.update(50));
    assert.ok(live.meshes <= meshes, 'nothing left behind');
    scene.dispose();
  },
  'the boss pushes smaller zombies out of his way and zombies pound the invisible forcefield round him': () => {
    const h = horde({ kept: [
      { kind: 'zombie-boss', x: 0, z: -300 },
      { kind: 'zombie-normal', x: 10, z: -300 },
    ] });
    const [boss, small] = h.zombies;
    run$(h, 12000);
    [boss.x, boss.z, small.x, small.z] = [0, -300, 10, -300];
    const bx = boss.x, sx = small.x;
    h.update(1);
    assert.ok(Math.abs(small.x - sx) > Math.abs(boss.x - bx) * 3, 'boss shoves smaller zombie aside');
    h.events.length = 0;
    run$(h, 9000, { target: { x: 0, z: -300 } });
    assert.ok(h.events.some(e => e.type === 'shield'), 'forcefield impact emitted when pounding');
  },
});
