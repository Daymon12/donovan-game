// Tests the shadow fence (src/kit/site/fence-shadow.js, src/kit/site/hand-tools.js, S711): pointing the fence tool shows a see-through
// fence the whole time: blue on the edge where the next one will be laid, red where he points when none can be laid (no edge between two
// layers in reach, or no log); a push glides it anywhere over the land,
// and let go it is laid there; a moment before it is laid; never solid, picked or saved; on the board and on chicken planet.
import { readFileSync } from 'node:fs';
import { assert, run, lists, brandNewSave, upgrade } from './helpers/site-world.mjs';
import { visit } from './helpers/farm-world.mjs';
import { makeOrbit } from '../src/modes/orbit/index.js';
import { TUNING } from '../src/modes/orbit/tuning.js';
import { FENCE_LOOK } from '../src/kit/site/fence-shadow.js';

const SLOT = 'main'; // (the main button)
const fromDisk = async url => {
  const b = readFileSync(new URL(`../${url}`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
};
const OUT = Math.ceil((TUNING.projector.first + TUNING.projector.ms + TUNING.garage.riseMs + 1500) / 16);

// On the big ship with the grass capsule on the pod (bare: the garage capsule, with no land), or on chicken planet.
async function aboard({ bare = false } = {}) {
  const save = upgrade(brandNewSave()), [station] = save.stations;
  if (!bare) {
    const { x, z, ...grass } = station.floor.loose.pop();
    station.floor.loose.push({ ...station.pod, x, z });
    station.pod = grass;
  }
  const scene = new BABYLON.Scene({}), place = makeOrbit(fromDisk), kept = [];
  const game = { save, lists, keep() { kept.push(JSON.stringify(save)); } };
  place.enter({ scene, ui: document.createElement('div'), W: 1200, H: 834, game, args: {}, cleanup() {} });
  await place.parts.loading;
  const w = world(scene, place, place.parts.site, station);
  w.frames(40 + OUT);
  if (bare) return w;
  const m = w.site.ground.middle(0, 6);
  w.stand(m.x, m.z);
  return w;
}
function world(scene, place, site, station) {
  const p = site.player.position, { tools } = site.hands;
  const w = { scene, site, station, tools, frames: n => { for (let i = 0; i < n; i++) place.update(16); },
    stand(x, z) { site.walker.stop(); Object.assign(p, { x, z, y: site.blockers.floorAt(x, z, 900) }); },
    take: tool => site.hands.pick(SLOT, tool),
    hold(dx, dz, n = 1) { for (let i = 0; i < n; i++) { tools.hold({ x: p.x + dx * 300, z: p.z + dz * 300 }); w.frames(1); } },
    push(x, z, n) { for (let i = 0; i < n; i++) { tools.hold({ x: p.x + x * 300, z: p.z + z * 300 }, x || z ? { x, z } : null); w.frames(1); } },
    node: () => scene.nodes.find(n => n.name === 'fence-shadow'),
    shown: () => { const n = w.node(); return n?.isEnabled() ? n : null; },
    parts: () => scene.meshes.filter(m => m.parent?.parent === w.node() && m.parent),
    colour: () => w.parts()[0].material.name,
  };
  return w;
}
// Digs the square ahead of him (towards -z), so it has an edge with the grass round it.
const dig = w => { w.take('dig'); w.hold(0, -1, 30); w.tools.release(); w.frames(2); };
const ok = w => assert.equal(w.colour(), `glow-${FENCE_LOOK.can}`);
const no = w => assert.equal(w.colour(), `glow-${FENCE_LOOK.cannot}`);

run({
  async 'pointed at an edge, a blue see-through fence stands there first, then a real one is laid just where it was'() {
    const w = await aboard();
    dig(w);
    w.take('fence');
    w.hold(0, -1);
    ok(w);
    const n = w.shown(), at = { ...n.position }, turn = n.rotation.y, len = w.parts().find(m => m.name === 'fence-rail').opts.width;
    assert.equal(w.station.fences.length, 0);
    let seen = 0;
    while (!w.station.fences.length && seen < 100) { w.hold(0, -1); seen++; }
    assert.ok(seen * 16 >= 350 && seen < 60, `seen for a moment before it is laid (${seen * 16} ms)`);
    const [f] = w.station.fences, real = w.site.fences.nodes()[0];
    assert.deepEqual([f.x, f.z, f.turn, f.len], [at.x, at.z, turn, len]);
    assert.ok(Math.abs(real.position.y - at.y) < 0.01 && at.y > 10, 'and as high');
    const size = box => [box.opts.width, box.opts.height, box.opts.depth], shapes = parts => parts.map(m => [m.name, ...size(m)]);
    assert.deepEqual(shapes(w.parts()), shapes(w.scene.meshes.filter(m => m.parent === real)), 'the real fence\'s shape');
    assert.ok(w.parts().every(m => m.visibility > 0 && m.visibility < 1), 'see-through');
  },
  async 'with no edge in reach it is shown red where he points, moves as he turns, and nothing is laid'() {
    const w = await aboard(), p = w.site.player.position;
    w.take('fence');
    w.hold(0, -1, 60);
    no(w);
    const a = { ...w.shown().position };
    assert.ok(Math.abs(a.x - p.x) < 0.01 && a.z < p.z - 30 && a.y > 10, 'ahead of him, on the grass');
    assert.equal(w.tools.target, null);
    assert.ok(Math.abs(Math.sin(w.shown().rotation.y)) < 0.01, 'across his way');
    w.hold(1, 0);
    assert.ok(w.shown().position.x > p.x + 30 && Math.abs(Math.cos(w.shown().rotation.y)) < 0.01);
    w.hold(0.71, 0.71);
    assert.ok(w.shown().position.x > p.x + 20 && w.shown().position.z > p.z + 20, 'any way he points');
    w.hold(0, -1, 60);
    assert.equal(w.station.fences.length, 0);
  },
  async 'coming onto an edge from bare grass, it turns blue there a moment before the fence is laid'() {
    const w = await aboard();
    dig(w); // (the square he stands on)
    const back = w.site.ground.middle(0, 4);
    w.stand(back.x, back.z);
    w.take('fence');
    w.hold(0, 1, 60);
    no(w);
    w.hold(0, -1);
    ok(w);
    w.hold(0, -1, 18);
    assert.equal(w.station.fences.length, 0);
    w.hold(0, -1, 20);
    assert.equal(w.station.fences.length, 1);
  },
  async 'with no log it is red on the edge, and nothing is laid; with one again it is blue'() {
    const w = await aboard();
    dig(w);
    const all = w.station.floor.loose;
    w.station.floor.loose = all.filter(c => c.item !== 'log');
    w.take('fence');
    w.hold(0, -1, 100);
    no(w);
    assert.ok(w.tools.target && w.shown().position.x === w.tools.target.x && w.shown().position.z === w.tools.target.z, 'on the edge');
    assert.equal(w.station.fences.length, 0);
    w.station.floor.loose = all;
    w.hold(0, -1);
    ok(w);
  },
  async 'on a floor with no land it is red too'() {
    const w = await aboard({ bare: true });
    w.stand(54, -500);
    w.take('fence');
    w.hold(0, -1, 60);
    no(w);
    assert.ok(!w.station.fences?.length);
  },
  async 'it goes when he lets go, takes another tool or the tool is put away; digging keeps its lit square'() {
    const w = await aboard();
    w.take('fence');
    assert.equal(w.shown(), null, 'not before he points');
    w.hold(0, -1, 3);
    assert.ok(w.shown());
    const mark = w.scene.meshes.find(m => m.name === 'dig-mark');
    assert.equal(mark.isEnabled(), false, 'no flat bar');
    w.tools.release();
    w.frames(1);
    assert.equal(w.shown(), null);
    w.hold(0, -1, 3);
    w.take('dig');
    w.hold(0, -1, 2);
    assert.equal(w.shown(), null);
    assert.equal(mark.isEnabled(), true);
    w.take('fence');
    w.hold(0, -1, 3);
    w.take('blaster');
    w.hold(0, -1, 2);
    assert.equal(w.shown(), null);
    w.take('fence');
    w.hold(0, -1, 3);
    w.tools.dispose();
    assert.equal(w.node(), undefined);
    assert.equal(w.scene.meshes.filter(m => m.name === 'fence-rail').length, 0, 'nothing left behind');
  },
  async 'a tap on the main button shows it too: blue, then one fence is laid and it goes; red for a moment with no edge'() {
    const w = await aboard();
    dig(w);
    w.take('fence');
    w.hold(0, -1);
    w.tools.release(true);
    w.frames(10);
    ok(w);
    assert.ok(w.shown() && !w.station.fences.length, 'seen before it is laid');
    w.frames(60);
    assert.deepEqual([w.station.fences.length, w.shown()], [1, null]);
    const back = w.site.ground.middle(0, 2);
    w.stand(back.x, back.z);
    w.hold(0, 1);
    w.tools.release(true);
    w.frames(10);
    no(w);
    assert.ok(w.shown());
    w.frames(60);
    assert.deepEqual([w.station.fences.length, w.shown()], [1, null]);
  },
  async 'a push glides it far over the board, as the Force does; let go on an edge, the fence is laid there'() {
    const w = await aboard(), p = w.site.player.position, far = w.site.ground.middle(6, 10);
    assert.ok(w.site.ground.brush(far));
    const start = { x: p.x, z: p.z };
    w.take('fence');
    w.push(0, -1, 1);
    const from = { ...w.shown().position };
    w.push(0, -1, 10);
    assert.ok(Math.abs(from.z - w.shown().position.z - 48) < 1, 'as fast as a thing the Force holds');
    const to = { x: far.x, z: far.z + w.site.ground.size / 2 }; // (the edge at its back)
    for (let i = 0; i < 400; i++) {
      const at = w.tools.spot, dx = to.x - at.x, dz = to.z - at.z, d = Math.hypot(dx, dz);
      if (d < 4) break;
      w.push(dx / d, dz / d, 1);
    }
    ok(w);
    assert.ok(Math.hypot(to.x - p.x, to.z - p.z) > 250, 'much farther than his arm reaches');
    assert.deepEqual([p.x, p.z], [start.x, start.z], 'he stands still');
    assert.equal(w.station.fences.length, 0, 'nothing is laid on the way');
    w.tools.release();
    w.frames(1);
    const [f] = w.station.fences;
    assert.ok(f && Math.hypot(f.x - to.x, f.z - to.z) < 0.01);
    assert.equal(w.shown(), null);
    w.hold(1, 0);
    assert.ok(Math.hypot(w.shown().position.x - p.x, w.shown().position.z - p.z) < 100, 'pressed again, it starts by him');
  },
  async 'glided, it stays where it was left while the finger rests; on an edge it is laid after a moment, elsewhere not; let go off an edge, nothing'() {
    const w = await aboard();
    w.take('fence');
    w.push(0, -1, 40);
    const at = { ...w.shown().position };
    w.push(0, 0, 60);
    no(w);
    assert.deepEqual([w.shown().position.x, w.shown().position.z], [at.x, at.z]);
    const { i, j } = w.site.ground.squareOf(at), near = w.site.ground.middle(i, j);
    assert.ok(w.site.ground.brush(near));
    w.push(0, 0, 1);
    ok(w);
    assert.equal(w.station.fences.length, 0);
    w.push(0, 0, 40);
    assert.equal(w.station.fences.length, 1);
    w.push(1, 0, 60);
    no(w);
    w.tools.release();
    w.frames(1);
    assert.equal(w.station.fences.length, 1);
  },
  async 'it never glides off the land, but slides along its edge; from the ship\'s floor it can be glided onto it'() {
    const w = await aboard();
    w.take('fence');
    w.push(-1, 0, 600);
    const at = w.tools.spot;
    assert.ok(w.site.ground.colourAt(at) && w.site.ground.squareOf(at).i === -14, 'at the side');
    w.push(-0.7, -0.7, 20);
    assert.ok(w.tools.spot.z < at.z - 50, 'along it');
    w.tools.release();
    w.frames(1);
    const back = w.site.ground.middle(0, 0);
    w.stand(back.x, back.z + w.site.ground.size * 2);
    w.push(0, -1, 60);
    assert.ok(w.site.ground.colourAt(w.tools.spot));
  },
  async 'the finger\'s own push glides it: the main button moved, then let go'() {
    const w = await aboard(), { gunStick } = w.site.hands;
    w.take('fence');
    gunStick.down(0, 0);
    w.frames(2);
    assert.ok(w.shown() && !w.tools.spot, 'pressed: ahead of him');
    gunStick.move(0, 45);
    for (let i = 0; i < 60; i++) w.frames(1);
    const { x, z } = w.tools.spot, p = w.site.player.position;
    assert.ok(Math.hypot(x - p.x, z - p.z) > 250);
    gunStick.move(0, 0);
    w.frames(5);
    assert.deepEqual([w.tools.spot.x, w.tools.spot.z], [x, z], 'back in the middle: it waits there');
    gunStick.up();
    w.frames(1);
    assert.deepEqual([w.tools.spot, w.shown()], [null, null]);
  },
  async 'it is never solid, never picked by a finger, never saved'() {
    const w = await aboard();
    w.take('fence');
    const before = JSON.stringify(w.station);
    w.hold(0, -1, 30);
    const { x, z } = w.shown().position;
    assert.equal(!!w.site.blockers.blocked(x, z), false);
    assert.ok(w.parts().length && w.parts().every(m => m.isPickable === false));
    assert.equal(JSON.stringify(w.station), before);
    assert.equal(w.site.fences.nodes().length, 0);
  },
  'on chicken planet: red with no edge, blue on one, and the fence is laid where it was, on top of the ground'() {
    const { scene, place, s } = visit(), { grid } = s.plan, w = world(scene, place, s, s.station);
    const free = (i, j) => s.ground.colourAt(grid.middle(i, j)) === 'green' && grid.paintable(i, j)
      && !s.blockers.blocked(grid.middle(i, j).x, grid.middle(i, j).z);
    let at = null;
    for (let i = 0; i < 80 && !at; i++) for (let j = 1; j < 80 && !at; j++) {
      if ([-1, 0, 1].every(a => [-2, -1, 0, 1, 2].every(b => free(i + a, j + b)))) at = { i, j, ...grid.middle(i, j) };
    }
    assert.ok(at, 'some grass');
    s.station.storages = [{ x: 0, z: 0, turn: 0, slots: [{ item: 'log', count: 3 }] }];
    s.station.fences = [];
    w.stand(at.x, at.z);
    w.take('fence');
    w.hold(0, -1, 40);
    no(w);
    assert.equal(s.station.fences.length, 0);
    assert.ok(s.ground.brush(grid.middle(at.i, at.j + 1)));
    w.hold(0, -1);
    ok(w);
    const spot = { ...w.shown().position };
    w.hold(0, -1, 40);
    const [f] = s.station.fences, [real] = s.fences.nodes();
    assert.deepEqual([f?.x, f?.z], [spot.x, spot.z]);
    assert.ok(Math.abs(spot.y - s.ground.heightAt(f.x, f.z)) < 0.01);
    assert.ok(Math.abs(real.position.y - spot.y) < 0.01, `the real one stands on the ground too (${real.position.y}, ${spot.y})`);
  },
});
