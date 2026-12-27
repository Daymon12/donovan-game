// Tests the soldiers' squad (src/kit/site/patrol.js, its way round: src/kit/site/rounds.js) on the big ship's chicken farm board: a leader
// and three followers, all soldiers, go round the edge of the land that came out of the capsule, not a fence; the leader marches, the
// others lag to peck and catch up.
import { readFileSync } from 'node:fs';
import { assert, run, lists, brandNewSave, upgrade } from './helpers/site-world.mjs';
import { makeOrbit } from '../src/modes/orbit/index.js';
import { TUNING as ORBIT } from '../src/modes/orbit/tuning.js';
import { TUNING } from '../src/kit/site/tuning.js';
import { loadCapsule } from '../src/kit/capsule-model.js';
import { chickenFacts } from '../src/kit/site/inspect.js';
import { insidePen } from '../src/kit/site/coop.js';
import { backAlong, CREW } from '../src/kit/site/patrol.js';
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
  async 'the leader goes all round the edge of the land; the others peck, fall behind and catch up, and none leaves it'() {
    const { s, frames, crew, lead, node } = await farm(9), edge = s.edge(), corners = new Set(), others = crew.filter(c => c !== lead);
    let near = 0, wet = 0, n = 0, most = 0, together = 0, stood = 0, out = 0;
    frames(11500, () => {
      const at = node(lead).position;
      if (n++ < 1200) return; // (out of the pen first)
      const rim = Math.min(at.x - edge.x0, edge.x1 - at.x, at.z - edge.z0, edge.z1 - at.z);
      if (rim < T.inset + 60) near++;
      for (const [i, [x, z]] of [[edge.x0, edge.z0], [edge.x1, edge.z0], [edge.x1, edge.z1], [edge.x0, edge.z1]].entries()) {
        if (far(at, { x, z }) < 160) corners.add(i);
      }
      if (s.turf.top(at.x, at.z) === null) wet++;
      const gaps = others.map(c => far(node(c).position, at));
      most = Math.max(most, ...gaps);
      if (Math.max(...gaps) < T.gap * 4) together++;
      if (others.some(c => !s.followers.node(c.id).walking && far(node(c).position, at) > T.gap * 3.5)) stood++;
      for (const c of crew) {
        const p = node(c).position;
        if (p.x < edge.x0 || p.x > edge.x1 || p.z < edge.z0 || p.z > edge.z1 || s.farmyard.coop.pens().some(pen => insidePen(pen, p))) out++;
      }
    });
    const all = n - 1200;
    assert.ok(corners.size >= 3, `corners ${corners.size}`);
    assert.ok(wet < all * 0.02, `off the land ${wet}`);
    assert.ok(near > all * 0.4, `by the edge ${near} of ${all}`);
    assert.ok(together > all * 0.4 && stood > 50, `together ${together}, behind ${stood} of ${all}`);
    assert.ok(most < T.stray * 2.5, `never lost: ${most}`);
    assert.ok(out < all * 0.02, `out of bounds or in a pen ${out}`);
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
    frames(600);
    assert.ok(far(node(lead).position, was) > 40 && save.chickens.filter(c => c.crew).length === CREW);
  },
});
