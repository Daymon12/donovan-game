// Tests selecting growing hay and chickens together in build mode on the chicken farm's board (src/kit/site/squad.js, src/kit/site/fields.js,
// src/kit/site/board-tray.js, src/kit/site/move-undo.js): the button held takes all he flies over, they move and turn with everything else, the hay
// from square to square, and one undo puts all of it back.
import { readFileSync } from 'node:fs';
import { assert, run, lists, brandNewSave, upgrade } from './helpers/site-world.mjs';
import { makeOrbit } from '../src/modes/orbit/index.js';
import { TUNING } from '../src/modes/orbit/tuning.js';
import { loadCapsule } from '../src/kit/capsule-model.js';

const fromDisk = async url => {
  const b = readFileSync(new URL(`../${url}`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
};
await loadCapsule(fromDisk);
const OUT = Math.ceil((TUNING.projector.first + TUNING.projector.ms + TUNING.garage.riseMs + 1500) / 16);
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// The farm's board open, he up in the air over it: its hay squares set to these (steps right and toward the back from one in the clear).
// (the chickens walk about by chance, now and then to where nothing can be set down: here it is the same chance every time)
const chance = seed => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
async function board(squares, logs = []) {
  Math.random = chance(7);
  const save = upgrade(brandNewSave()), [station] = save.stations;
  delete station.pod;
  station.floor.loose = [];
  const scene = new BABYLON.Scene({}), place = makeOrbit(fromDisk);
  // (as Babylon names them)
  Object.defineProperty(scene, 'transformNodes', { get: () => scene.nodes.filter(n => !scene.meshes.includes(n)), configurable: true });
  place.enter({ scene, ui: document.createElement('div'), W: 1200, H: 834, game: { save, lists, keep() {} }, args: {}, cleanup() {} });
  const parts = place.parts, frames = n => { for (let i = 0; i < n; i++) place.update(16); };
  assert.equal(await parts.loading, true, parts.error);
  frames(40);
  const cap = station.floor.loose.find(c => c.emblem === 'chicken');
  station.floor.loose = station.floor.loose.filter(c => c !== cap);
  save.hands = cap;
  assert.equal(parts.pod.put(), true);
  frames(OUT);
  const s = parts.site, { turf } = s, home = turf.squareOf({ x: -400, z: -900 });
  const at = (i, j) => turf.middle(home.i + i, home.j - j), key = (i, j) => `${home.i + i},${home.j - j}`;
  station.crops = Object.fromEntries(squares.map(([i, j], n) => [key(i, j), { kind: 'chicken-hay', wet: true, ms: 0, n }]));
  parts.farmyard.fields.refresh();
  station.floor.loose.splice(0, Infinity, ...logs.map(([i, j]) => ({ item: 'log', count: 1, single: true, ...at(i, j) })));
  s.cargo.refresh();
  s.player.position.set(-400, 0, -1000);
  frames(20);
  s.hands.zoom.select(0);
  frames(250);
  const go = to => {
    const now = s.pointer(), p = s.player.position;
    for (let i = 0; i < 20; i++) { p.x += (to.x - now.x) / 20; p.z += (to.z - now.z) / 20; frames(1); }
    frames(30);
  };
  const sweep = (...corners) => {
    go(corners[0]);
    s.hands.mainStick().down(0, 0);
    frames(20);
    corners.slice(1).forEach(to => go(typeof to === 'function' ? to() : to)); // (a chicken: where it is by then)
    s.hands.mainStick().up();
    frames(2);
  };
  const where = () => Object.entries(station.crops).map(([k, c]) => [c.n, k]).sort((a, b) => a[0] - b[0]).map(e => e[1]).join(' ');
  return { save, station, s, frames, go, sweep, at, key, where, press: slot => { s.hands.press(slot); frames(2); },
    down() { s.hands.mainStick().down(0, 0); frames(2); s.hands.mainStick().up(); frames(2); } };
}
const keys = (w, list) => list.map(([i, j]) => w.key(i, j)).join(' ');

run({
  async 'all the growing hay he flies over with the button held is lifted'() {
    const w = await board([[0, 0], [1, 0], [3, 1], [5, 3]]), { s } = w;
    w.sweep(w.at(-2, 0), w.at(1, 0), w.at(3, 1), w.at(5, 3));
    assert.ok(s.force.active && s.tray.size === 4);
  },
  async 'hay moves together from square to square, onto ones the others leave too, with a log beside it, and one undo puts it back'() {
    const three = [[0, 0], [1, 0], [2, 0]], w = await board(three, [[1, 2]]), { s, station } = w, log = { ...station.floor.loose[0] };
    w.sweep(w.at(-2, 0), w.at(2, 0), w.at(1, 2));
    assert.ok(s.force.active && s.aim.landings.length !== 1);
    const lead = s.player.forceTarget.position, to = { x: s.pointer().x + w.at(1, 0).x - w.at(0, 0).x, z: s.pointer().z };
    assert.ok(lead);
    w.go(to);
    assert.ok(s.aim.landings.length === 4 && s.aim.landings.every(l => l.ok), JSON.stringify(s.aim.landings));
    w.down();
    assert.ok(!s.force.active);
    const [i, j] = w.where().split(' ')[0].split(',').map(Number), [a, b] = w.key(0, 0).split(',').map(Number), step = [i - a, b - j];
    assert.ok(step[0] || step[1], 'moved');
    assert.equal(w.where(), keys(w, three.map(([x, y]) => [x + step[0], y + step[1]])), 'all by the same squares');
    assert.ok(far(station.floor.loose[0], w.at(1 + step[0], 2 + step[1])) < 2, 'and the log with them');
    w.press('undo');
    assert.equal(w.where(), keys(w, three));
    assert.ok(far(station.floor.loose[0], log) < 2);
  },
  async 'four in a block turned go down on squares, one on each, also ones the others left, and undo takes it back'() {
    const block = [[0, 0], [1, 0], [2, 0], [2, 1]], w = await board(block), { s } = w, start = w.where();
    w.sweep(w.at(-2, 0), w.at(2, 0), w.at(2, 1));
    w.press('one');
    assert.ok(s.aim.landings.length === 4 && s.aim.landings.every(l => l.ok), JSON.stringify(s.aim.landings));
    w.down();
    const once = w.where();
    assert.ok(once !== start && !s.force.active && new Set(once.split(' ')).size === 4, once);
    w.press('undo');
    assert.equal(w.where(), start);
  },
  async 'chickens go along with the hay, and undo brings them back however far they walked'() {
    const w = await board([[0, 0]]), { s, save, station, frames } = w, hens = save.chickens.filter(c => c.at === 'station').slice(0, 2);
    hens.forEach((c, n) => {
      const spot = w.at(2 + n * 2, 0);
      Object.assign(c.roam, spot);
      delete c.roam.pen;
      Object.assign(s.followers.node(c.id).position, spot);
      s.followers.sendTo(c.id, null);
    });
    frames(20);
    const { end } = s.squad; // (they walk about while he flies: where they stood is where they were lifted from)
    let was;
    s.squad.end = () => { was = hens.map(c => ({ ...s.followers.node(c.id).position })); return end(); };
    w.sweep(w.at(-1, 0), w.at(0, 0), ...hens.map(c => () => s.followers.node(c.id).position));
    assert.ok(s.force.active && s.tray.size === 3, `${s.tray.size}`);
    w.go(w.at(-3, 2));
    assert.ok(s.aim.landings.every(l => l.ok), JSON.stringify(s.aim.landings));
    w.down();
    assert.ok(!s.force.active && !save.hands && w.where() !== w.key(0, 0));
    const now = hens.map(c => s.followers.node(c.id).position);
    assert.ok(now.every((p, n) => far(p, was[n]) > 60), 'moved');
    frames(400);
    s.hands.press('undo');
    assert.equal(w.where(), w.key(0, 0));
    hens.forEach((c, n) => assert.ok(far(s.followers.node(c.id).position, was[n]) < 40, `${n}`));
    assert.ok(station.crops);
  },
  async 'a pen he runs into has its chickens with it: they are not lifted beside it'() {
    const w = await board([]), { s, save } = w, things = s.scannerStick.things(), pen = things.find(n => n.kind === 'pen');
    const penned = things.filter(n => n.kind === 'chicken' && save.chickens.find(c => c.id === n.who)?.roam?.pen);
    assert.ok(penned.length > 1);
    s.squad.look([pen, ...penned]);
    const over = [{ x: pen.position.x - 60, z: pen.position.z }, pen.position, ...penned.map(n => n.position)];
    s.scannerStick.things = () => [pen, ...penned].filter(n => !n.isDisposed?.());
    s.squad.begin(over[0]);
    over.forEach(c => s.squad.draw(Infinity, c));
    assert.ok(s.squad.end() && s.force.active && !s.squad.holding, 'the pen alone');
  },
});
