// Tests the edges of the big ship and its board (src/modes/orbit/aboard.js, src/modes/orbit/index.js, src/kit/walker.js): no edge lets him
// out into space, up on his jetpack he goes past one only while his pointer is on the board, and a fall always ends on the board.
import { readFileSync } from 'node:fs';
import { assert, lists, newSave } from './helpers/site-world.mjs';
import { makeOrbit } from '../src/modes/orbit/index.js';
import { BIG, TUNING } from '../src/modes/orbit/tuning.js';

const m = v => v * BIG; // (places are written as in the ship's file)
const fromDisk = async url => {
  const b = readFileSync(new URL(`../${url}`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
};
// An empty capsule is on the pod, so the board opens with nothing on it.
const ready = async () => {
  const save = newSave(), [station] = save.stations, scene = new BABYLON.Scene({}), place = makeOrbit(fromDisk);
  delete station.tractor;
  station.pod = { item: 'capsule', count: 1, single: true, holds: { kind: 'board', vehicles: {}, loose: [], hens: [] } };
  place.enter({ scene, ui: document.createElement('div'), W: 1200, H: 834, game: { save, lists, keep() {} }, args: {}, cleanup() {} });
  const s = place.parts, frames = n => { for (let i = 0; i < n; i++) place.update(16); };
  assert.equal(await s.loading, true, s.error);
  frames(40);
  assert.ok(s.ready);
  return { s, frames, scene };
};

const cases = {
  async 'there is no going out into space: every edge holds him, on foot and up on his jetpack, even from inside a solid thing'() {
    const { s, frames, scene } = await ready(), { aboard } = s, p = aboard.player.position, { blockers } = s.site, P = TUNING.projector;
    const over = () => { const q = s.site.pointerAhead(); return s.site.walker.lofty && s.floors.floorOut(p.x + q.x, p.z + q.z); };
    const nowhere = () => blockers.floorAt(p.x, p.z, 1e5) < -100 && !over(); // (up there, his pointer still on the board)
    const tryAll = where => {
      for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        p.set(where.x, where.y, where.z);
        aboard.walker.goTo({ x: p.x + x * 6000, z: p.z + z * 6000 });
        for (let i = 0; i < 450; i++) { frames(1); assert.ok(!nowhere(), `out in space (${x}, ${z}) at ${p.x | 0}, ${p.z | 0}`); }
        aboard.walker.stop();
      }
    };
    const deck = { x: p.x, y: p.y, z: p.z };
    frames(Math.ceil((P.first + P.ms) / 16) + 5);
    const land = s.toWorld({ x: m(-2), y: m(-1.17), z: m(-8) });
    tryAll({ ...land, y: land.y + 1 });
    p.set(land.x, land.y + 1, land.z);
    s.site.hands.zoom.select(0);
    frames(100);
    assert.ok(s.site.walker.lofty && p.y > land.y + 200, 'up on his jetpack');
    const air = { x: land.x, y: p.y, z: land.z };
    tryAll(air);
    const inside = s.site.blockers.add({ x: land.x, z: land.z, r: 60, h: 1e5 }); // (he can get out of a solid thing, but not into space)
    tryAll(air);
    inside.r = 0;
    s.site.hands.zoom.select(2);
    frames(100);
    tryAll({ x: deck.x, y: blockers.floorAt(deck.x, deck.z, 1e5) + 1, z: deck.z }); // (the highest floor over the deck)
    tryAll(deck);
    s.projector.shut();
    frames(500);
    tryAll(deck); // (and with the board put away)
    scene.dispose();
  },
  async 'up on his jetpack his pointer reaches every corner of the board, whichever way he faces; brought down out there he drops onto it'() {
    const { s, frames, scene } = await ready(), { site, aboard } = s, p = aboard.player.position, P = TUNING.projector;
    frames(Math.ceil((P.first + P.ms) / 16) + 5);
    const { grid } = s, half = grid.size.across * grid.cell / 2, back = grid.edge[2] - grid.border, front = back - grid.size.deep * grid.cell;
    const marks = [[-half, back], [half, back], [-half, front], [half, front], [0, front]].map(([x, z]) => s.toWorld({ x: grid.edge[0] + x, y: 0, z }));
    const land = s.toWorld({ x: m(-2), y: m(-1.17), z: m(-8) });
    p.set(land.x, land.y + 1, land.z);
    for (const facing of [0, Math.PI / 2, -Math.PI / 2]) {
      site.hands.zoom.select(2);
      frames(80);
      p.set(land.x, land.y + 1, land.z);
      aboard.player.rotation.y = facing;
      site.hands.zoom.select(0);
      frames(300);
      for (const mark of marks) {
        const a = site.pointerAhead(), to = { x: mark.x - a.x, z: mark.z - a.z };
        aboard.walker.goTo(to);
        frames(700);
        const at = site.pointer(), off = Math.hypot(at.x - mark.x, at.z - mark.z);
        assert.ok(off < 60, `facing ${facing}, ${off | 0} off the mark at ${mark.x | 0}, ${mark.z | 0} (he: ${p.x | 0}, ${p.z | 0})`);
      }
    }
    site.hands.zoom.select(2);
    frames(80);
    assert.ok(s.floors.floorOut(p.x, p.z) && Math.abs(p.y - site.blockers.floorAt(p.x, p.z, p.y)) < 1, 'down on the board');
    scene.dispose();
  },
  async 'up on his jetpack he can leave the board: he flies back over to the ship'() {
    const { s, frames, scene } = await ready(), { aboard } = s, p = aboard.player.position, P = TUNING.projector, deck = { x: p.x, z: p.z };
    frames(Math.ceil((P.first + P.ms) / 16) + 5);
    const land = s.toWorld({ x: m(-2), y: m(-1.17), z: m(-8) });
    p.set(land.x, land.y + 1, land.z);
    s.site.hands.zoom.select(0);
    frames(100);
    aboard.walker.goTo({ x: deck.x, z: deck.z });
    frames(400);
    assert.ok(!s.floors.outside(p.x, p.z), `over the ship (${p.x | 0}, ${p.y | 0}, ${p.z | 0}), lofty ${s.site.walker.lofty}`);
    assert.ok(p.y >= s.site.blockers.floorAt(p.x, p.z, p.y) - 1, 'on or over a floor of it');
    scene.dispose();
  },
  async 'should he ever be out in space he drops, and always lands on the board'() {
    const { s, frames, scene } = await ready(), { aboard } = s, p = aboard.player.position, P = TUNING.projector;
    frames(Math.ceil((P.first + P.ms) / 16) + 5);
    for (const [x, z] of [[5000, -400], [-5000, -400], [3000, -3000], [0, -6000]]) {
      p.set(x, 300, z);
      frames(100);
      assert.ok(s.floors.floorOut(p.x, p.z), `on the board (${p.x | 0}, ${p.z | 0})`);
      assert.ok(Math.abs(p.y - s.site.blockers.floorAt(p.x, p.z, p.y)) < 1, 'standing on it');
      const was = p.x;
      aboard.walker.goTo({ x: p.x + (x > 0 ? -200 : 200), z: p.z });
      frames(60);
      assert.ok(Math.abs(p.x - was) > 20, 'and he can walk on');
    }
    scene.dispose();
  },
};
let failures = 0;
for (const [name, test] of Object.entries(cases)) {
  try { await test(); } catch (error) { failures++; console.error(`not ok: ${name}\n${error.stack}`); }
}
console.log(`${Object.keys(cases).length - failures} of ${Object.keys(cases).length} passed`);
if (failures) process.exitCode = 1;
