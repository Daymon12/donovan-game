// Tests the grass capsule on the board (src/kit/site/turf.js, src/kit/site/hand-tools.js, src/modes/orbit/pod.js, S707, S708): its board is
// all grass he walks on; with the dig tool the right thumbstick takes it off a layer at a time, grass, brown, tan; a fence goes between
// two layers for a log; and all of it goes into the capsule and comes back, across a reload too. Digging works on chicken planet as well.
import { readFileSync } from 'node:fs';
import { assert, run, lists, brandNewSave, upgrade } from './helpers/site-world.mjs';
import { visit } from './helpers/farm-world.mjs';
import { makeOrbit } from '../src/modes/orbit/index.js';
import { TUNING } from '../src/modes/orbit/tuning.js';
import { turfArrays } from '../src/kit/site/turf.js';
import { equip } from '../src/kit/controls/areas.js';
import { LAYERS } from '../src/core/ground.js';

const fromDisk = async url => {
  const b = readFileSync(new URL(`../${url}`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
};
const OUT = Math.ceil((TUNING.projector.first + TUNING.projector.ms + TUNING.garage.riseMs + 1500) / 16);

// A save with the grass capsule on the pod (the garage capsule put by in its place).
function grassy() {
  const save = upgrade(brandNewSave()), [station] = save.stations, { x, z, ...grass } = station.floor.loose.pop();
  station.floor.loose.push({ ...station.pod, x, z });
  station.pod = grass;
  return save;
}
async function aboard(save = grassy()) {
  const scene = new BABYLON.Scene({}), place = makeOrbit(fromDisk), kept = [];
  const game = { save, lists, keep() { kept.push(JSON.stringify(save)); } };
  place.enter({ scene, ui: document.createElement('div'), W: 1200, H: 834, game, args: {}, cleanup() {} });
  const s = place.parts, frames = n => { for (let i = 0; i < n; i++) place.update(16); };
  await s.loading;
  frames(40 + OUT);
  const { site } = s, station = save.stations[0];
  return { s, scene, site, save, station, frames, kept, reload: () => aboard(upgrade(JSON.parse(kept.at(-1)))) };
}
// He stands at (x, z), and points the tool along (dx, dz) for a while.
function point(w, tool, at, [dx, dz], n) {
  equip(w.save, 'main', tool);
  const p = w.site.player.position;
  w.site.walker.stop();
  Object.assign(p, { x: at.x, z: at.z, y: w.site.blockers.floorAt(at.x, at.z, 60) });
  for (let i = 0; i < n; i++) { w.site.hands.tools.hold({ x: p.x + dx * 300, z: p.z + dz * 300 }); w.frames(1); }
  w.site.hands.tools.release();
  w.frames(2);
}
const spot = w => { const m = w.site.ground.middle(0, 6); return { x: m.x, z: m.z }; };

run({
  async 'the board is all grass, and he, and what stands there, stand on top of it; off the board he is on the ship\'s floor'() {
    const w = await aboard(), { s, site } = w, at = spot(w);
    assert.equal(s.projector.out, 1);
    assert.ok(s.turf.node.isEnabled() && s.turf.node.scaling.y === 1, 'grown out of the board');
    for (const [i, j] of [[0, 0], [-14, 0], [13, 15]]) assert.equal(site.ground.colourAt(site.ground.middle(i, j)), 'green');
    assert.equal(site.ground.colourAt(site.ground.middle(14, 0)), null, 'and no farther than the board');
    const floor = site.blockers.floorAt(at.x, at.z, 60);
    assert.ok(Math.abs(floor - s.turf.top(at.x, at.z)) < 0.01 && floor > s.turf.node.position.y + 10, 'a thick turf');
    const crate = site.cargo.nodes().find(n => n.item === 'log');
    assert.ok(Math.abs(crate.position.y - floor) < 1, 'the logs stand on it');
    assert.ok(Math.abs(site.blockers.floorAt(-160, -150, 60) - site.ground.heightAt(-160, -150)) < 1, 'indoors, the deck');
  },
  async 'pointing the dig tool paints the chosen ground layer on the board; he steps down with it'() {
    const w = await aboard(), { site, station } = w, at = spot(w);
    w.save.controls = { ...w.save.controls, groundLayer: 'tan' };
    point(w, 'dig', at, [0, -1], 20);
    const painted = Object.keys(station.land.cuts);
    assert.ok(painted.length >= 1, 'painted at least one square');
    assert.ok(painted.every(k => station.land.cuts[k] === 2), 'painted tan');
    assert.ok(!site.player.pointing, 'no arm out, no beam');
    const under = site.ground.squareOf(site.player.position);
    assert.deepEqual(painted, [`${under.i},${under.j}`], 'only the square under him');
  },
  async 'with the dig tool a square under him shows what will go there, and the held button flies him (src/kit/site/dig-under.js)'() {
    const w = await aboard(), { site } = w, at = spot(w);
    equip(w.save, 'main', 'dig');
    w.save.controls = { ...w.save.controls, groundLayer: 'tan' };
    Object.assign(site.player.position, { x: at.x, z: at.z, y: site.blockers.floorAt(at.x, at.z, 60) });
    w.frames(2);
    const mark = w.scene.meshes.find(m => m.name === 'dig-mark');
    assert.ok(mark.isEnabled() && Math.abs(mark.position.x - at.x) < site.ground.size, 'under him, with nothing pressed');
    assert.equal(site.ground.colourAt(at), 'green', 'only a preview');
    site.stick.down(0, 0);
    site.stick.move(0, -200);
    w.frames(20);
    assert.equal(site.walker.surge, 0, 'the stick alone: he walks');
    const button = site.hands.mainStick();
    button.down(0, 0);
    w.frames(20);
    assert.ok(site.walker.surge > 0, 'with the button held the jetpack is on');
    button.up();
    w.frames(5);
    assert.equal(site.walker.surge, 0, 'and off when it is let go');
    site.stick.up();
  },
  async 'a tap paints the square under him with the chosen layer; off the board nothing changes'() {
    const w = await aboard(), { site, station } = w, at = spot(w), stick = site.hands.gunStick;
    equip(w.save, 'main', 'dig');
    w.save.controls = { ...w.save.controls, groundLayer: 'brown' };
    Object.assign(site.player.position, { x: at.x, z: at.z, y: site.blockers.floorAt(at.x, at.z, 60) });
    site.player.rotation.y = Math.PI;
    const tap = () => { stick.down(0, 0); w.frames(1); stick.up(); w.frames(100); };
    tap();
    assert.ok(Object.values(station.land.cuts).includes(1));
    assert.ok(!site.player.pointing);
    Object.assign(site.player.position, { x: -160, z: -150, y: 26 });
    tap();
    assert.ok(!site.player.pointing && !site.hands.tools.firing);
  },
  async 'a fence goes only between two layers, for a log; with none left nothing is laid'() {
    const w = await aboard(), { site, station } = w, at = spot(w);
    const logs = () => station.floor.loose.filter(c => c.item === 'log').reduce((n, c) => n + c.count, 0), had = logs();
    point(w, 'fence', at, [0, -1], 120);
    assert.equal(station.fences.length, 0, 'grass all round: no edge');
    site.ground.paint({ x: at.x, z: at.z - 60 }, 'brown');
    point(w, 'fence', at, [0, -1], 40);
    assert.ok(station.fences.length >= 1);
    assert.equal(logs(), had - station.fences.length);
    const [f] = station.fences, node = site.fences.nodes()[0];
    assert.ok(Math.abs(f.len - site.ground.size) < 1e-6 && node.position.y > 10, 'as long as a square, standing on the ground');
    const first = station.fences.length;
    point(w, 'fence', at, [0, -1], 200);
    assert.equal(station.fences.length, first, 'that edge has its fence');
    point(w, 'fence', at, [1, 0], 40);
    const laid = station.fences.length;
    assert.ok(laid >= first && logs() === had - laid, 'the edge at his side');
    station.floor.loose = station.floor.loose.filter(c => c.item !== 'log');
    point(w, 'fence', at, [-1, 0], 200);
    point(w, 'fence', at, [0, 1], 200);
    assert.equal(station.fences.length, laid, 'no log, no fence');
  },
  async 'up in build mode with the fence in hand a see-through one stands on the nearest edge between two layers, and a click builds it there'() {
    const w = await aboard(), { site, station, scene, save } = w, p = site.player.position, { ground } = site, S = ground.size;
    const ghost = () => scene.nodes.find(n => n.name === 'fence-ghost' && n.isEnabled()) ?? null;
    const mud = ground.middle(0, 6), stick = () => site.hands.mainStick();
    const click = () => { stick().down(0, 0); w.frames(3); stick().up(); w.frames(3); };
    const go = (x, z) => { // (and the view after him)
      for (let i = 0; i < 4; i++) { const now = site.pointer(); p.x += x - now.x; p.z += z - now.z; w.frames(60); }
    };
    Object.assign(p, { x: mud.x, z: mud.z - 300 });
    w.frames(5);
    site.hands.zoom.select(0);
    w.frames(250);
    go(mud.x, mud.z);
    site.hands.press('three');
    w.frames(3);
    assert.equal(ghost(), null, 'all grass: nowhere to stand');
    ground.paint(mud, 'brown');
    go(mud.x, mud.z + S * 0.3);
    const g = ghost(), back = { x: mud.x, z: mud.z + S / 2 };
    assert.ok(g && Math.hypot(g.position.x - back.x, g.position.z - back.z) < 1 && !g.rotation.y, 'on the edge behind');
    assert.equal(station.fences.length, 0, 'only shown');
    go(mud.x + S * 0.9, mud.z);
    assert.ok(Math.abs(ghost().position.x - mud.x - S / 2) < 1 && Math.abs(ghost().rotation.y - Math.PI / 2) < 0.01, 'from the grass beside it too');
    go(mud.x + S * 0.4, mud.z + S * 0.2);
    click();
    assert.equal(station.fences.length, 1, 'a click builds one');
    assert.ok(Math.abs(station.fences[0].x - mud.x - S / 2) < 1 && Math.abs(station.fences[0].z - mud.z) < 1, 'where it showed');
    assert.equal(ghost(), null, 'a fence stands there now');
    go(mud.x + S * 3, mud.z);
    assert.equal(ghost(), null, 'too far from any edge');
    station.floor.loose = station.floor.loose.filter(c => c.item !== 'log');
    go(mud.x, mud.z + S * 0.3);
    const posts = scene.meshes.filter(m => m.parent === ghost());
    assert.ok(posts.length && posts.every(m => m.material.emissiveColor.hex === '#ff3b3b'), 'red with no log');
    click();
    assert.equal(station.fences.length, 1);
    site.hands.press('three');
    w.frames(3);
    assert.ok(!ghost() && save, 'put away');
  },
  async 'with the fence in hand the gate button fills the hole at the pointer, one edge or two, and a click or a tap on a fence takes it down'() {
    const w = await aboard(), { site, station, scene } = w, p = site.player.position, { ground } = site, S = ground.size;
    const ghost = () => scene.nodes.find(n => n.name === 'fence-ghost' && n.isEnabled()) ?? null, stick = () => site.hands.mainStick();
    const click = () => { stick().down(0, 0); w.frames(3); stick().up(); w.frames(3); };
    const go = (x, z) => { for (let i = 0; i < 4; i++) { const now = site.pointer(); p.x += x - now.x; p.z += z - now.z; w.frames(60); } };
    const logs = () => station.floor.loose.filter(c => c.item === 'log').reduce((n, c) => n + c.count, 0), mid = i => ground.middle(i, 6);
    const gates = () => station.fences.filter(f => f.kind).map(f => f.kind), back = mid(0).z + S / 2;
    for (const i of [0, 1, 2, 3]) ground.paint(mid(i), 'brown');
    Object.assign(p, { x: mid(1).x, z: back - 300 });
    w.frames(5);
    site.hands.zoom.select(0);
    w.frames(250);
    site.hands.press('three');
    for (const i of [0, 3]) assert.ok(site.fences.lay({ x: mid(i).x, z: back }, site.player));
    const had = logs();
    go(mid(1).x, back - S * 0.2);
    site.hands.press('two');
    assert.deepEqual([gates(), logs()], [['double-gate'], had - 4], 'a hole of two');
    const double = station.fences.at(-1);
    assert.ok(Math.abs(double.x - (mid(1).x + mid(2).x) / 2) < 1 && Math.abs(double.z - back) < 1, 'filling it');
    site.hands.press('undo');
    assert.deepEqual([gates(), logs()], [[], had]);
    assert.ok(site.fences.lay({ x: mid(2).x, z: back }, site.player));
    go(mid(2).x - S * 0.45, back - S * 0.1); // (nearer the hole's edge, beside a fence)
    site.hands.press('two');
    assert.deepEqual(gates(), ['gate'], 'a hole of one');
    assert.ok(Math.abs(station.fences.at(-1).x - mid(1).x) < 1);
    go(mid(3).x, back);
    const n = station.fences.length, before = logs();
    assert.ok(ghost(), 'golden');
    assert.ok(scene.meshes.filter(m => m.parent === ghost()).every(m => m.material.emissiveColor.hex === '#ffd45e'));
    click();
    assert.deepEqual([station.fences.length, logs()], [n - 1, before + 1], 'taken down, its log back');
    site.hands.press('undo');
    assert.deepEqual([station.fences.length, logs()], [n, before], 'undone');
    const i = station.fences.findIndex(f => f.kind === 'gate'), node = site.fences.nodes()[i];
    assert.ok(site.hands.tools.tapFence(node), 'a tap on a gate');
    assert.deepEqual([gates(), logs()], [[], before + 2]);
    site.hands.press('undo');
    site.hands.press('three');
    assert.ok(!site.hands.tools.tapFence(site.fences.nodes()[0]), 'only with the fence in hand');
    assert.equal(station.fences.length, n);
  },
  async 'held while he flies, the fence follows the edge the way he goes, round the corner, and stays on it; one undo takes it all up'() {
    const w = await aboard(), { site, station } = w, p = site.player.position, { ground } = site, S = ground.size, stick = () => site.hands.mainStick();
    const go = (x, z) => {
      const now = site.pointer(), dx = (x - now.x) / 60, dz = (z - now.z) / 60;
      for (let i = 0; i < 60; i++) { p.x += dx; p.z += dz; w.frames(1); }
      w.frames(60);
    };
    const mid = (i, j) => ground.middle(i, j), at = (x, z) => station.fences.some(f => Math.hypot(f.x - x, f.z - z) < 1);
    const logs = () => station.floor.loose.filter(c => c.item === 'log').reduce((n, c) => n + c.count, 0), had = logs(), n = () => station.fences.length;
    for (const i of [0, 1, 2]) for (const j of [5, 6]) ground.paint(mid(i, j), 'brown');
    Object.assign(p, { x: mid(0, 5).x, z: mid(0, 5).z - 300 });
    w.frames(5);
    site.hands.zoom.select(0);
    w.frames(250);
    site.hands.press('three');
    const back = mid(0, 5).z + S / 2, right = mid(2, 5).x + S / 2;
    for (let i = 0; i < 3; i++) go(mid(0, 5).x, back + S * 0.2);
    stick().down(0, 0);
    w.frames(3);
    assert.ok(n() === 1 && at(mid(0, 5).x, back), 'the ghost first');
    go(mid(2, 5).x, back + S * 1.2);
    assert.ok(n() === 3 && [0, 1, 2].every(i => at(mid(i, 5).x, back)), `along it, though he flies a bit off it: ${n()}`);
    go(right + S * 0.5, mid(2, 6).z);
    assert.ok(n() === 5 && [5, 6].every(j => at(right, mid(2, j).z)), `round the corner: ${n()}`);
    go(right + S * 5, mid(2, 6).z);
    assert.equal(n(), 5, 'far off it: no more');
    stick().up();
    w.frames(3);
    assert.equal(logs(), had - 5);
    site.hands.press('undo');
    assert.ok(n() === 0 && logs() === had, 'one undo');
  },
  async 'a building or crate stands on the grass, set down there too, and on the highest ground under any of it, so none of it sinks'() {
    const w = await aboard(), { site, station } = w, { ground } = site, mid = (i, j) => ground.middle(i, j), y = () => site.storages.nodes()[0].position.y;
    const grass = ground.heightAt(mid(2, 6).x, mid(2, 6).z), at = mid(2, 6);
    station.storages = [{ x: at.x, z: at.z, turn: 0, slots: [{ item: null, count: 0 }] }];
    site.storages.refresh();
    w.frames(2);
    assert.ok(Math.abs(y() - grass) < 0.01, `on the grass: ${y()}, ${grass}`);
    const to = mid(5, 6);
    site.storages.lift(site.storages.nodes()[0]);
    assert.ok(site.storages.place(site.storages.nodes()[0], to, 0));
    w.frames(3);
    assert.ok(Math.abs(y() - grass) < 0.01, `and set down between two frames: ${y()}`);
    ground.paint(to, 'blank');
    w.frames(2);
    assert.ok(Math.abs(y() - grass) < 0.01, `over a hole smaller than it: on its rim, ${y()}`);
    for (const i of [3, 4, 5, 6, 7]) for (const j of [4, 5, 6, 7, 8]) ground.paint(mid(i, j), 'brown');
    w.frames(2);
    assert.ok(Math.abs(y() - ground.heightAt(to.x, to.z)) < 0.01 && y() < grass, 'all dug under it: down with the ground');
  },
  async 'a fence goes where a layer meets the bare board too, standing on the higher side all round, but not on the board\'s outer rim'() {
    const w = await aboard(), { site, station } = w, { ground } = site, S = ground.size, hole = ground.middle(2, 6), high = ground.heightAt(hole.x, hole.z);
    ground.paint(hole, 'blank');
    assert.equal(ground.colourAt(hole), null);
    const sides = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([x, z]) => ({ x: hole.x + x * S / 2, z: hole.z + z * S / 2 }));
    for (const side of sides) assert.ok(site.fences.lay(side, site.player), JSON.stringify(side));
    w.frames(3);
    assert.equal(station.fences.length, 4);
    for (const node of site.fences.nodes()) assert.ok(Math.abs(node.position.y - high) < 0.01, `on the grass: ${node.position.y}, ${high}`);
    const rim = ground.middle(13, 6);
    assert.equal(ground.edgeNear({ x: rim.x + S * 0.45, z: rim.z }), null, 'the rim of the board');
  },
  async 'lifted off, the land, its holes and fences go into the capsule and the board is bare; back on, and after a reload, they are there'() {
    const w = await aboard(), { s, site, station, save } = w, at = spot(w);
    site.ground.paint({ x: at.x, z: at.z - 60 }, 'brown');
    point(w, 'fence', at, [0, -1], 40);
    const cuts = { ...station.land.cuts }, fences = structuredClone(station.fences), again = await w.reload();
    assert.deepEqual([again.station.land.cuts, again.station.fences], [cuts, fences]);
    assert.equal(again.site.fences.nodes().length, fences.length);
    site.force.begin({ kind: 'capsule', node: s.pod.capsule });
    w.frames(60);
    assert.deepEqual(save.hands.holds.land.cuts, cuts);
    assert.ok(!station.land && !site.ground && !s.turf.node.isEnabled() && !site.fences.nodes().length);
    assert.ok(s.pod.put());
    w.frames(OUT);
    assert.deepEqual([station.land.cuts, station.fences], [cuts, fences]);
    assert.ok(s.turf.node.isEnabled() && site.fences.nodes()[0].isEnabled());
  },
  async 'the garage capsule has no land: nothing to dig there, and the tool does nothing'() {
    const w = await aboard(upgrade(brandNewSave()));
    assert.equal(w.site.ground, null);
    point(w, 'dig', { x: 54, z: -500 }, [0, -1], 60);
    assert.ok(w.station.land?.sparse && Object.keys(w.station.land.cuts).length >= 1, 'shovel paints green onto a blank board');
  },
  'on chicken planet the same tool digs the ground, but never under a crop'() {
    const { s, place } = visit(), { save } = s, { grid } = s.plan; // (the save as the farm has it)
    let at = null;
    for (let i = 0; i < 80 && !at; i++) for (let j = 0; j < 80 && !at; j++) {
      const m = grid.middle(i, j);
      if (s.ground.colourAt(m) === 'green' && grid.paintable(i, j) && s.ground.brush(m)) at = { ...m, i, j };
    }
    assert.ok(at && s.ground.colourAt(at) === 'brown');
    s.station.crops = { [`${at.i},${at.j}`]: { kind: 'chicken-hay', wet: false, ms: 0 } };
    assert.equal(s.ground.brush(at), false, 'its crop keeps its dirt');
    s.station.crops = {};
    Object.assign(s.player.position, { x: at.x, z: at.z });
    equip(save, 'main', 'dig');
    const press = () => {
      for (let i = 0; i < 20; i++) { s.hands.tools.hold(at); place.update(16); }
      s.hands.tools.release();
    };
    press();
    assert.equal(s.ground.colourAt(at), 'tan', 'held, one layer off the square under him');
  },
  'the land\'s shape: a flat top for each square, and walls in the colours of the layers only where the ground steps'() {
    const box = (i, j) => ({ x0: i, x1: i + 1, z0: j, z1: j + 1 }), quads = ({ positions }) => positions.length / 18;
    const flat = quads(turfArrays({ across: 2, deep: 2 }, (i, j) => (i >= -1 && i < 1 && j >= 0 && j < 2 ? 'green' : null), box));
    assert.equal(flat, 4 * 2 + 8 * 3, 'four smooth 4-tri soil tops, and eight sides of three layers each');
    const dug = quads(turfArrays({ across: 2, deep: 2 }, (i, j) => (i >= -1 && i < 1 && j >= 0 && j < 2 ? (i || j ? 'green' : 'tan') : null), box));
    assert.equal(dug, 3 * 2 + 1 + 6 * 3 + 2 * 1 + 2 * 2, 'a hole: low outer sides, and two walls of two layers inside');
    assert.deepEqual(LAYERS, ['green', 'brown', 'tan']);
  },
});
