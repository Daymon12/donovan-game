// Tests the zombies' rules as plain data (kit/horde.js, guardrail G30) and how they are drawn (kit/horde-view.js, kit/zombie.js) on a made-up
// land, with the board's numbers (src/kit/site/tuning.js): wandering and standing, seeing him only when the place shows him, holes and bursts.
import fixture from './helpers/fixture.cjs';
import { install as installBabylon } from './helpers/fake-babylon.mjs';

const { run, assert } = fixture;
const live = installBabylon();
const { createHorde } = await import('../src/kit/horde.js');
const { createHordeView } = await import('../src/kit/horde-view.js');
const { makeZombie, makeHole, makeBurst, reaches, ARMED, LOOKS } = await import('../src/kit/zombie.js');
const { TUNING } = await import('../src/kit/site/tuning.js');
const { membersOf } = await import('../src/core/groups.js');
const { ZOMBIES } = await import('../src/core/board.js');

const Z = TUNING.zombies, area = { left: -600, right: 600, front: -700, back: 0 };
const horde = (over = {}) => createHorde({ tuning: Z, area, counts: ZOMBIES, ...over });
const run$ = (h, ms, opts, each = () => {}) => { for (let t = 0; t < ms; t += 50) { h.update(50, opts); each(t); } };
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const on = z => z.x >= area.left && z.x <= area.right && z.z >= area.front && z.z <= area.back;

run({
  'they stand about, stroll a little and stand about again, never leave the land, and the same ones are there ten minutes on (G30)': () => {
    const h = horde(), ids = h.zombies.map(z => z.id).join(), was = h.zombies.map(z => ({ x: z.x, z: z.z })), most = h.zombies.map(() => 0);
    let stood = 0, walked = 0;
    assert.deepEqual([...new Set(h.zombies.map(z => z.kind))].sort(), membersOf('zombie').sort());
    run$(h, 600000, {}, () => h.zombies.forEach((z, i) => {
      assert.ok(on(z) && !z.chasing);
      most[i] = Math.max(most[i], far(z, was[i]));
      if (z.pace > 0.002) walked++; else stood++;
    }));
    assert.equal(h.zombies.map(z => z.id).join(), ids);
    assert.ok(most.every(d => d > 100), `each gets about: ${most.map(Math.round)}`);
    assert.ok(stood > walked * 0.4 && walked > stood * 0.25, `stood ${stood}, walked ${walked}`);
  },
  'they come for him only while he can be seen, one after the other, crowd round him, and lose him again': () => {
    const h = horde(), him = { x: 100, z: -300 }, saw = new Map();
    run$(h, 8000);
    assert.ok(h.zombies.every(z => !z.chasing));
    run$(h, 40000, { target: him }, t => h.zombies.forEach(z => { if (z.chasing && !saw.has(z.id)) saw.set(z.id, t); }));
    assert.equal(saw.size, h.zombies.length, 'all saw him');
    assert.ok(new Set(saw.values()).size > 3 && Math.max(...saw.values()) <= Z.noticeMs + 50, 'not all in the same moment');
    for (const z of h.zombies) assert.ok(far(z, him) < 260 && far(z, him) > z.r + Z.apart - 4, `${z.kind} ${far(z, him)}`);
    run$(h, 100);
    assert.ok(h.zombies.every(z => !z.chasing), 'gone, they lost him');
    run$(h, 60000);
    assert.ok(h.zombies.filter(z => far(z, him) > 150).length > 3, 'and wander off');
  },
  'nothing they cannot stand on is walked over': () => {
    const pond = (x, z) => Math.hypot(x, z + 350) < 150, h = horde({ free: (x, z) => !pond(x, z) });
    run$(h, 200000, {}, () => h.zombies.forEach(z => assert.ok(!pond(z.x, z.z))));
  },
  'a hit flashes it and takes hp; at none it bursts, and later another digs itself up out of the ground, not near him (S272, S276)': () => {
    const h = horde(), away = [{ x: 0, z: -350 }], medium = h.zombies.find(z => z.kind === 'zombie-medium');
    assert.equal(h.hit(medium), false);
    assert.equal(medium.hp, Z.types['zombie-medium'].hp - 1);
    assert.ok(medium.flash > 0, 'it flashes');
    assert.equal(h.hit(medium, 99), true);
    assert.ok(!h.zombies.includes(medium) && h.events.some(e => e.type === 'burst' && e.id === medium.id), 'gone');
    run$(h, Z.replaceMs - 1000, { away });
    assert.ok(!h.zombies.some(z => z.kind === 'zombie-medium'), 'not straight back');
    run$(h, 1100, { away });
    const back = h.zombies.find(z => z.kind === 'zombie-medium');
    assert.ok(back.state === 'digging' && !h.shown(back) && far(back, away[0]) >= Z.dig.away - 1, 'the hole opens first');
    assert.ok(h.events.some(e => e.type === 'hole' && e.id === back.id));
    run$(h, Z.dig.holeMs, { away });
    assert.ok(back.state === 'rising' && h.shown(back), 'it comes out lying down');
    run$(h, Z.types['zombie-medium'].rise, { away });
    assert.equal(back.state, 'walking');
  },
  'lying there at first, they get up one after the other, and at once when he comes; none goes for him from the ground': () => {
    const h = horde({ lying: true }), quick = horde({ lying: true }), started = new Map(), him = { x: 0, z: -350 };
    assert.ok(h.zombies.every(z => z.state === 'down' && h.shown(z)));
    run$(h, Z.lieMs + 100, {}, t => h.zombies.forEach(z => { if (z.state !== 'down' && !started.has(z.id)) started.set(z.id, t); }));
    assert.equal(started.size, h.zombies.length);
    assert.ok(new Set(started.values()).size > 5, 'not all together');
    run$(h, 5100);
    assert.ok(h.zombies.every(z => z.state === 'walking'));
    run$(quick, Z.noticeMs + 100, { target: him }, () => quick.zombies.forEach(z => assert.ok(!z.chasing || z.state === 'walking')));
    assert.ok(quick.zombies.every(z => z.state !== 'down'), 'they heard him');
    const [one] = horde({ lying: true, counts: { 'zombie-normal': 1 } }).zombies;
    assert.equal(one.state, 'down');
  },
  'a building near one draws it: it walks up and hits it with its hands (S307)': () => {
    let hits = 0;
    const h = horde({ counts: { 'zombie-normal': 1 } }), [z] = h.zombies, barn = { x: z.x + 200, z: z.z, r: 60, hit: () => { hits++; } };
    run$(h, 20000, { buildings: [barn] });
    assert.ok(hits > 3 && far(z, barn) < barn.r + z.r + 20, `${hits} hits`);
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
    assert.ok(live.meshes <= meshes, 'nothing left behind');
    scene.dispose();
  },
});
