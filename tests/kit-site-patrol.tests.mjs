// Tests the soldiers' squad (src/kit/site/patrol.js, its marching: src/kit/site/march.js, its way round: src/kit/site/rounds.js) on the big
// ship's chicken farm board: a leader and three followers, all soldiers, march in single file round the edge of the land that came out of
// the capsule, not a fence: evenly apart, in step, with no jerks, halting together at the corners.
import { readFileSync } from 'node:fs';
import { assert, run, lists, brandNewSave, upgrade } from './helpers/site-world.mjs';
import { makeOrbit } from '../src/modes/orbit/index.js';
import { TUNING as ORBIT } from '../src/modes/orbit/tuning.js';
import { TUNING } from '../src/kit/site/tuning.js';
import { loadCapsule } from '../src/kit/capsule-model.js';
import { chickenFacts } from '../src/kit/site/inspect.js';
import { insidePen } from '../src/kit/site/coop.js';
import { CREW } from '../src/kit/site/patrol.js';
import { backAlong, createColumn, LAST } from '../src/kit/site/march.js';
import { createRounds } from '../src/kit/site/rounds.js';

const fromDisk = async url => {
  const b = readFileSync(new URL(`../${url}`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
};
await loadCapsule(fromDisk);
const OUT = Math.ceil((ORBIT.projector.first + ORBIT.projector.ms + ORBIT.garage.riseMs + 1500) / 16);
const T = TUNING.patrol, far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const chance = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// The chicken farm's board open, with this many hens in its pen.
async function farm(hens) {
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
  Math.random = chance(5);
  save.hands = cap;
  assert.equal(parts.pod.put(), true);
  frames(OUT);
  const s = parts.site, crew = save.chickens.filter(c => c.crew), lead = crew.find(c => c.crew === c.id);
  return { save, s, frames, crew, lead, node: c => s.followers.node(c.id) };
}

run({
  'the way round goes along the edge, steps in where something stands, and has nothing where there is no room': () => {
    const edge = { x0: 0, x1: 600, z0: 0, z1: 400 }, rounds = createRounds(edge, T), rim = p => Math.min(p.x, 600 - p.x, p.z, 400 - p.z);
    const looked = free => { for (let i = 0; i < 100; i++) if (rounds.look(20, free)) return rounds.ring(); return null; };
    const all = looked(() => true);
    assert.equal(all.filter(p => p.corner).length, 4);
    assert.ok(all.every(p => rim(p) <= T.inset + 0.01), 'close to the edge all the way');
    assert.equal(looked(() => true), null, 'nothing new');
    const barn = p => p.x > 200 && p.x < 330 && p.z < 180, round = looked(p => !barn(p));
    assert.ok(round.every(p => !barn(p)) && round.some(p => p.x > 200 && p.x < 330 && p.z >= 180 && p.z < 260), 'round what stands there');
    assert.ok(round.every((p, i) => far(p, round.at(i - 1)) < T.size * 1.6), 'step by step');
    const spur = p => p.x < 380 || p.z > 340, there = looked(spur), twice = there.filter(p => p.at);
    assert.ok(twice.length > 6 && twice.every(p => Math.abs(far(p, p.at) - T.lane) < 0.01), 'a dead end is two lanes');
    twice.forEach(p => assert.ok(twice.some(q => q !== p && far(q.at, p.at) < 0.01 && far(p, q) > T.lane), 'side by side'));
    looked(p => !barn(p));
    const way = rounds.way({ x: 150, z: 40 }, { x: 380, z: 40 });
    assert.ok(way.length > 8 && way.every(p => !barn(p)) && far(way.at(-1), { x: 380, z: 40 }) < T.size);
    assert.deepEqual(looked(() => false), []);
    assert.deepEqual(backAlong([{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 10, z: 10 }], 15), { x: 5, z: 0 });
  },
  async 'a pen with few chickens keeps them all; with enough, four become a squad of soldiers with a bigger leader'() {
    assert.equal((await farm(3)).crew.length, 0);
    const { save, s, frames, crew, lead, node } = await farm(9);
    assert.ok(crew.length === CREW && lead && crew.every(c => c.soldier && c.crew === lead.id), `${crew.length}`);
    frames(300);
    assert.equal(save.chickens.filter(c => c.crew).length, CREW, 'one squad a pen');
    const other = crew.find(c => c !== lead);
    assert.notEqual(node(other), node(lead));
    assert.equal(s.patrol.leaderOf(node(other)), node(lead), 'any of the four is the leader');
    assert.deepEqual(chickenFacts(lead).rows.at(-1), ['SQUAD', 'LEADER']);
  },
  'a line turns about where it stands when it is shut in, the last going first, and goes the other way round': () => {
    const ring = Array.from({ length: 40 }, (_, i) => ({ x: Math.min(i, 20) * 24, z: Math.max(0, i - 20) * 24 })), find = (a, b) => [a, b];
    const line = createColumn({ x: 100, z: 0 }, Math.PI / 2, [1, 2, 3].map(n => ({ x: 100 - n * T.gap, z: 0 })));
    const places = () => Array.from({ length: LAST + 1 }, (_, n) => line.place(n));
    assert.ok(places().every((p, n) => far(p, { x: 100 - n * T.gap, z: 0 }) < 0.01), 'in line already, each has its place at once');
    const free = p => p.x < 300, said = [];
    let was = places(), jump = 0;
    for (let i = 0; i < 1500; i++) {
      const what = line.march(16, { ring, find, free, hold: false });
      if (what === 'about') { said.push(line.head.x); was.reverse(); }
      jump = Math.max(jump, ...places().map((p, n) => far(p, was[n])));
      was = places();
    }
    assert.ok(said.length >= 1 && said[0] > 180 && said[0] < 300 - LAST * T.gap + 10, `${said}`);
    assert.ok(jump < T.march * 16 + 0.1, `nobody jumps: ${jump}`);
  },
  async 'they march all round the edge in single file, evenly apart and in step, halt together at the corners, and none jerks'() {
    const { s, frames, crew, lead, node } = await farm(9), edge = s.edge(), corners = new Set(), followers = crew.filter(c => c !== lead);
    const seen = crew.map(() => ({ flips: 0, turn: 0, step: 0, was: null }));
    let n = 0, near = 0, wet = 0, out = 0, even = 0, together = 0, halts = 0;
    frames(16000, () => {
      if (n++ < 3500) return; // (out of the pen and into line first)
      const at = node(lead).position, moves = [];
      if (Math.min(at.x - edge.x0, edge.x1 - at.x, at.z - edge.z0, edge.z1 - at.z) < T.inset + 60) near++;
      [[edge.x0, edge.z0], [edge.x1, edge.z0], [edge.x1, edge.z1], [edge.x0, edge.z1]].forEach(([x, z], i) => far(at, { x, z }) < 160 && corners.add(i));
      if (s.turf.top(at.x, at.z) === null) wet++;
      const line = [lead, ...followers].map(c => node(c).position);
      if (line.every((p, i) => !i || Math.abs(far(p, line[i - 1]) - T.gap) < T.gap * 0.3)) even++;
      crew.forEach((c, i) => {
        const { position: p, rotation } = node(c), q = seen[i], now = { x: p.x, z: p.z, y: rotation.y };
        if (p.x < edge.x0 || p.x > edge.x1 || p.z < edge.z0 || p.z > edge.z1 || s.farmyard.coop.pens().some(pen => insidePen(pen, p))) out++;
        if (q.was) {
          const d = far(now, q.was), going = d > 0.01;
          if (going !== q.going) q.flips++;
          Object.assign(q, { going, step: Math.max(q.step, d), turn: Math.max(q.turn, Math.abs(Math.sin((now.y - q.was.y) / 2) * 2)) });
          moves.push(going);
        }
        q.was = now;
      });
      if (moves.every(m => m === moves[0])) together++;
      if (moves[0] === false) halts++;
    });
    const all = n - 3500;
    assert.ok(corners.size >= 3 && near > all * 0.4, `corners ${corners.size}, by the edge ${near} of ${all}`);
    assert.ok(wet < all * 0.02 && !out, `off the land ${wet}, out of bounds or in a pen ${out}`);
    assert.ok(even > all * 0.95, `evenly apart ${even} of ${all}`);
    assert.ok(together > all * 0.99 && halts > 200, `go and halt as one ${together} of ${all}, halted ${halts}`);
    for (const q of seen) assert.ok(q.flips < 24 && q.step < T.march * 16 * 1.3 && q.turn < 0.35, JSON.stringify(q));
  },
  async 'they go round a planted square, never through it'() {
    const { s, frames, lead, node } = await farm(9), { turf } = s, edge = s.edge();
    const mid = turf.squareOf({ x: (edge.x0 + edge.x1) / 2, z: edge.z0 + T.inset });
    const plant = q => (s.station.crops[`${q.i},${q.j}`] = { kind: 'chicken-hay', wet: true, ms: 0 });
    s.station.crops = {};
    [0, 1].forEach(k => plant({ i: mid.i + k, j: mid.j }));
    let through = 0, by = 0;
    frames(7000, () => {
      const p = node(lead).position, q = turf.squareOf(p);
      if (s.station.crops[`${q.i},${q.j}`]) through++;
      if (Math.abs(q.i - mid.i) < 3 && p.z < edge.z0 + 200) by++;
    });
    assert.ok(!through && by > 100, `through ${through}, by ${by}`);
  },
  async 'one set down ahead of them, or far behind, gets into its place and marches there with the rest'() {
    const { s, frames, crew, lead, node } = await farm(9), other = crew.filter(c => c !== lead)[1];
    frames(3500);
    const { x, z } = node(lead).position, yaw = node(lead).rotation.y;
    for (const by of [T.gap, -T.gap * 6]) {
      s.followers.remove(other.id);
      other.at = 'hands';
      frames(5);
      Object.assign(other, { at: 'station', roam: { station: s.station.id, x: x + Math.sin(yaw) * by, z: z + Math.cos(yaw) * by } });
      frames(1200);
      let odd = 0, was = null;
      frames(200, () => {
        const { x: u, z: v } = node(other).position;
        if (was && far(was, { x: u, z: v }) > T.march * 16 * 1.3) odd++; // (a jerk)
        was = { x: u, z: v };
      });
      const line = crew.map(c => node(c).position), apart = line.map(p => Math.min(...line.filter(q => q !== p).map(q => far(p, q))));
      assert.ok(!odd && apart.every(d => d > T.gap * 0.7 && d < T.gap * 1.2), `${by}: ${odd} ${apart}`);
    }
  },
  async 'its leader lifted, a squad waits, and put down again it goes on'() {
    const { save, s, frames, lead, crew, node } = await farm(9), other = crew.find(c => c !== lead);
    frames(1500);
    s.followers.remove(lead.id);
    lead.at = 'hands';
    frames(200);
    const was = { ...node(other).position };
    frames(100);
    assert.ok(far(node(other).position, was) < 5, 'they wait');
    Object.assign(lead, { at: 'station', roam: { station: s.station.id, x: was.x, z: was.z } });
    frames(900);
    assert.ok(far(node(lead).position, was) > 40 && save.chickens.filter(c => c.crew).length === CREW);
  },
});
