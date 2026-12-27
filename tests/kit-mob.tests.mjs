// Tests the zombies' life together (src/kit/mob.js, through kit/horde.js) on a made-up land, with the board's numbers: the boss leads and the
// others do as he does a moment later; how they see him, look at each other and run; search where he was, and let it go when the boss does.
import fixture from './helpers/fixture.cjs';
import { install as installBabylon } from './helpers/fake-babylon.mjs';

const { run, assert } = fixture;
installBabylon();
const { createHorde } = await import('../src/kit/horde.js');
const { TUNING } = await import('../src/kit/site/tuning.js');
const { ZOMBIES } = await import('../src/core/board.js');

const Z = TUNING.zombies, M = Z.mob, area = { left: -600, right: 600, front: -700, back: 0 }, him = { x: 120, z: -300 };
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const make = (over = {}) => {
  const h = createHorde({ tuning: Z, area, counts: ZOMBIES, ...over }), of = kind => h.zombies.filter(z => z.kind === kind);
  const w = { h, of, boss: of('zombie-boss')[0], t: 0, him: null, buildings: [] };
  w.frame = () => { h.update(25, { target: w.him, buildings: w.buildings }); w.t += 25; };
  w.go = (ms, each = () => {}) => { for (const end = w.t + ms; w.t < end;) { w.frame(); each(w.t); } };
  w.until = (test, most = 90000) => {
    const from = w.t;
    while (!test()) { assert.ok(w.t - from < most, `it never came: ${test}`); w.frame(); }
    return w.t - from;
  };
  return w;
};
const facing = (z, at) => {
  const off = Math.atan2(at.x - z.x, at.z - z.z) - z.heading;
  return Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
};
const up = w => w.h.zombies.every(z => z.state === 'walking');
const awake = over => { const w = make(over); w.until(() => up(w)); return w; };

run({
  'they lie there till the boss gets up, and all get up after him, not in one moment': () => {
    const w = make(), rose = new Map();
    assert.ok(w.h.zombies.every(z => z.state === 'down' && w.h.shown(z)));
    w.go(12000, t => w.h.zombies.forEach(z => { if (z.state !== 'down' && !rose.has(z)) rose.set(z, t); }));
    assert.equal(rose.size, 10);
    assert.ok([...rose].every(([z, t]) => z === w.boss || t >= rose.get(w.boss)) && new Set(rose.values()).size > 4);
  },
  'their life goes round: with the boss from place to place, they hang about where he stops, and sleep when he lies down, always so': () => {
    const life = seed => {
      const w = make({ seed }), modes = [];
      w.go(240000, () => { if (modes.at(-1) !== w.h.mob.mode) modes.push(w.h.mob.mode); });
      return modes;
    };
    const one = life(1), two = life(2);
    assert.deepEqual(one.slice(0, 8), ['sleep', 'roam', 'hang', 'roam', 'hang', 'roam', 'hang', 'roam']);
    assert.ok(one.filter(m => m === 'sleep').length >= 2);
    assert.deepEqual(two.slice(0, 9), one.slice(0, 9));
  },
  'on the way they keep him company, and where he lies down they all do; he gets up first': () => {
    const w = awake(), start = { ...w.boss };
    let off = 0, n = 0;
    w.until(() => w.h.mob.mode === 'hang' && far(w.boss, start) > 100);
    w.go(6000, () => { off += Math.max(...w.h.zombies.map(z => far(z, w.boss))); n++; });
    assert.ok(off / n < 420, `the farthest is ${off / n} off`);
    w.until(() => w.h.mob.mode === 'sleep', 240000);
    w.until(() => w.h.zombies.every(z => z.state === 'down'), 13000);
    w.until(() => w.boss.state === 'rising', 25000);
    assert.ok(w.h.zombies.every(z => z === w.boss || z.state === 'down'), 'he is the first up');
    w.until(() => up(w), 12000);
  },
  'one sees him first and turns to another, who looks back; heads turn one by one, the boss roars, and then they all run at him': () => {
    const w = awake();
    w.go(4000);
    w.him = him;
    const looked = new Set(), ran = new Map(), roared = [];
    let sawEachOther = false;
    w.go(5000, t => {
      for (const z of w.h.zombies) {
        if (z.act === 'Roar') roared.push([z, t]);
        if (z.hurry && !ran.has(z)) ran.set(z, t);
        const mate = w.h.zombies.find(o => o !== z && facing(z, o) < 0.25 && facing(o, z) < 0.25);
        if (w.h.mob.mode === 'look' && mate) sawEachOther = true;
      }
      if (w.h.mob.mode === 'look') w.h.zombies.filter(z => facing(z, him) < 0.2).forEach(z => looked.add(z));
    });
    assert.ok(sawEachOther, 'two looked at each other');
    assert.ok(looked.size > 6, `${looked.size} looked at him`);
    assert.ok(roared.length && roared.every(([z]) => z === w.boss));
    assert.equal(ran.size, 10, 'all ran');
    assert.ok(Math.min(...ran.values()) > roared[0][1], 'not before he roared');
    w.go(9000);
    for (const z of w.h.zombies) assert.ok(far(z, him) < 260 && far(z, him) > z.r + Z.apart - 4 && facing(z, him) < 0.6, `${z.kind} ${far(z, him)}`);
  },
  'round him they stand still and stare, no shuffling to and fro, and come after him when he goes on': () => {
    const w = awake(), went = new Map();
    let starts = 0;
    w.him = { ...him };
    w.go(14000);
    w.go(6000, () => w.h.zombies.forEach(z => { if (z.hurry && !went.get(z)) starts++; went.set(z, z.hurry); }));
    assert.ok(starts <= 4, `${starts} times one set off again`);
    w.him = { x: -350, z: -450 };
    w.go(9000);
    assert.ok(w.h.zombies.every(z => far(z, w.him) < 260));
  },
  'asleep, they start up at once when he comes, and none goes for him from the ground': () => {
    const w = make();
    w.go(500);
    w.him = him;
    w.go(9000, () => w.h.zombies.forEach(z => assert.ok(z.state === 'walking' || !z.pace)));
    assert.ok(up(w) && w.h.mob.mode === 'charge');
  },
  'gone, they run to where he was, sniff, look about and pace there; seen again they go straight for him': () => {
    const w = awake(), acts = new Set();
    w.him = { ...him };
    w.go(1500);
    w.him = null;
    w.go(9000, () => w.h.zombies.forEach(z => { if (w.h.mob.mode === 'search') acts.add(z.act); }));
    assert.equal(w.h.mob.mode, 'search');
    assert.ok(acts.has('Sniff') && acts.has('Look'));
    assert.ok(w.h.zombies.every(z => far(z, him) < 330), 'round the spot');
    w.him = { x: -200, z: -500 };
    w.frame();
    assert.equal(w.h.mob.mode, 'charge', 'no looking at each other this time');
  },
  'the boss calls it off: he turns away and goes, and they all follow as if nothing had been there': () => {
    const w = awake();
    w.him = { ...him };
    w.go(8000);
    w.him = null;
    const ms = w.until(() => w.h.mob.mode === 'roam', M.searchMs[1] + 500);
    assert.ok(ms >= M.searchMs[0]);
    w.until(() => far(w.boss, him) > 200, 20000);
    assert.ok(facing(w.boss, him) > 1.5, 'his back to it');
    w.go(9000);
    assert.ok(w.h.zombies.filter(z => far(z, w.boss) < 330).length >= 8, 'they went with him');
  },
  'without the boss they stand lost, then the second boss leads; with neither, each strolls by itself, and still comes for him': () => {
    const w = awake();
    w.h.hit(w.boss, 99);
    w.frame();
    assert.equal(w.h.mob.mode, 'lost');
    assert.equal(w.h.mob.leader.kind, 'zombie-medium');
    w.until(() => w.h.mob.mode === 'roam', M.lostMs + 500);
    w.h.hit(w.of('zombie-medium')[0], 99);
    w.go(M.lostMs + 1000);
    assert.equal(w.h.mob.leader, null);
    w.him = him;
    w.until(() => w.h.mob.mode === 'charge', 4000);
    w.him = null;
    w.until(() => w.h.mob.leader?.kind === 'zombie-boss', Z.replaceMs * 2);
  },
  'the second boss gives one that hangs behind a shove, and it runs': () => {
    const w = make({ kept: [{ kind: 'zombie-boss', x: 300, z: -300 }, { kind: 'zombie-medium', x: 250, z: -330 },
      { kind: 'zombie-farmer', x: -350, z: -350 }] });
    const [farmer] = w.of('zombie-farmer');
    w.until(() => w.h.zombies.some(z => z.act === 'Shove'));
    w.until(() => farmer.hurry, 3000);
  },
  'they look for something to smash: near a building the boss goes for it and they all help, but he comes first (S307)': () => {
    const w = awake();
    let hits = 0;
    w.buildings = [{ x: w.boss.x + (w.boss.x > 0 ? -220 : 220), z: w.boss.z, r: 60, hit: () => { hits++; } }];
    w.go(12000);
    assert.equal(w.h.mob.mode, 'smash');
    assert.ok(hits > 5, `${hits} hits`);
    w.him = him;
    w.frame();
    assert.equal(w.h.mob.mode, 'look');
    [w.him, w.buildings] = [null, []];
    w.until(() => w.h.mob.mode === 'roam');
  },
});
