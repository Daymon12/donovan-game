// Tests build mode up in the air (src/kit/site/loft-aim.js, src/kit/site/loft-mark.js, src/kit/site/landing.js): the crosshair goes to the
// closest thing the way he flies and stays steady; a click of the main button picks it up and another sets it down where the crosshair is,
// its landing drawn on the white grid, red where it cannot go; a click there does nothing, and there is no laser.
import { run, assert, enter } from './helpers/site-world.mjs';
import { pickNearest } from '../src/kit/site/loft-aim.js';
import { cut, landingBox } from '../src/kit/site/landing.js';

const { looseOf, homeOf } = await import('../src/core/home.js');
const { TUNING } = await import('../src/kit/site/tuning.js');
const steps = (place, n) => { for (let i = 0; i < n; i++) place.update(16); };
// (told by its item: a whole node is far too much to print)
const same = (is, was, why = '') => assert.ok(is === was, `${why} (${is?.item ?? is}, not ${was?.item ?? was})`);
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Up in the air over open floor, facing away from the camera, with only these things to pick: { item, x, z } each.
function up(things = [], at = { x: 0, z: -700 }) {
  const w = enter(), { s, save, place, scene } = w, p = s.player.position, floor = looseOf(homeOf(save));
  Object.defineProperty(scene, 'transformNodes', { get: () => scene.nodes, configurable: true }); // (as Babylon names them)
  steps(place, 2);
  [p.x, p.z, s.player.rotation.y] = [at.x, at.z, 0];
  s.blockers.blocked = () => false; // (open floor: what blocks is each test's own)
  const own = s.scannerStick.things;
  s.scannerStick.things = () => own().filter(n => n.kind === 'loose-item');
  floor.splice(0);
  s.cargo.refresh();
  s.hands.zoom.select(0);
  steps(place, 250);
  things.forEach(t => floor.push({ count: 1, single: true, ...t }));
  s.cargo.refresh();
  const thing = item => s.cargo.nodes().find(n => n.item === item && n.kind === 'loose-item');
  const press = () => { const b = s.hands.mainStick(); b.down(0, 0); b.up(); };
  // (selects what the crosshair is on, and the move button lifts it; holding it, a press sets it down)
  const click = () => { const held = s.force.active; press(); if (!held) s.hands.press('two'); };
  const fly = (x, z, n) => { for (let i = 0; i < n; i++) { s.walker.goTo({ x: p.x + x * 300, z: p.z + z * 300 }); place.update(16); } s.walker.stop(); };
  const lines = color => scene.meshes.filter(m => m.name === 'loft-foot' && m.isEnabled() && m.material?.emissiveColor?.hex === color);
  steps(place, 30);
  return { ...w, p, floor, thing, click, fly, white: () => lines('#ffffff').length, red: () => lines('#ff3b3b').length };
}
// Where the pointer is for him standing at (0, -700): the things are laid round it.
const spotOf = () => { const w = up(); return w.s.pointer(); };
const mid = spotOf();
const at = (item, x, z) => ({ item, x: Math.round(mid.x + x), z: Math.round(mid.z + z) });

run({
  'the closest is picked, the way he goes counting for more; what he has stays till another is clearly better': () => {
    const a = { x: 0, z: 100 }, b = { x: 0, z: -80 }, c = { x: -100, z: 0 }, all = [a, b, c], from = { x: 0, z: 0 };
    const pick = (way, now = null, list = all) => pickNearest(list, { from, way, now, reach: 240, spot: t => t, size: () => 0 });
    assert.equal(pick({ x: 0, z: 0 }), b, 'hovering: the closest');
    assert.equal(pick({ x: 0, z: 1 }), a, 'forwards: the one ahead');
    assert.equal(pick({ x: -1, z: 0 }), c, 'left: the one to the left');
    const near = { x: 0, z: 72 }, other = { x: 10, z: 76 };
    assert.equal(pick({ x: 0, z: 0 }, other, [near, other]), other, 'two as near: it stays on the one it has');
    assert.equal(pick({ x: 0, z: 0 }, null, [{ x: 900, z: 0 }]), null, 'nothing in reach');
    const edge = { x: 100, z: 0 }, wide = (way, now = null) => pickNearest([edge], { from, way, now, reach: 40, spot: t => t, size: () => 50 });
    assert.equal(wide({ x: 1, z: 0 }), null, 'its edge 50 off, flying at it: too far to snap to');
    assert.equal(wide({ x: 0, z: 0 }, edge), edge, 'but one it is on is kept a little farther out');
    const jeep = { x: 5, z: 0 }, barn = { x: 60, z: 0 }, size = t => (t === barn ? 90 : 40);
    assert.equal(pickNearest([barn, jeep], { from, reach: 240, spot: t => t, size }), jeep, 'over a small one beside a big one: the small one');
  },
  'up there the crosshair goes to the closest thing, round it; flying another way it finds the one that way, and hovering it stays': () => {
    const w = up([at('log', 20, 20), at('rock', -170, 0)]), { s, place, thing, fly } = w, ring = s.loftMark.node;
    same(s.aim.selected, thing('log'), 'the closest');
    assert.ok(far(ring.position, thing('log').position) < 2, 'the crosshair is on it');
    while (s.pointer().x > mid.x - 120) fly(-1, 0, 1);
    steps(place, 40); // (he glides on a little)
    same(s.aim.selected, thing('rock'), 'left: the one on the left');
    steps(place, 200);
    same(s.aim.selected, thing('rock'), 'and there it stays while he hovers');
    assert.ok(far(ring.position, thing('rock').position) < 2);
    while (s.pointer().x < mid.x - 30) fly(1, 0, 1);
    steps(place, 40); // (he glides on a little)
    same(s.aim.selected, thing('log'), 'right again: back to the other');
  },
  'between two as near it does not flicker': () => {
    const w = up([at('log', -30, 0), at('rock', 30, 0)]), { s, fly } = w, seen = [];
    for (let i = 0; i < 40; i++) {
      fly(i % 2 ? 0.02 : -0.02, 1, 2);
      if (seen.at(-1) !== s.aim.selected) seen.push(s.aim.selected);
    }
    assert.ok(seen.length <= 2, `changed ${seen.length} times`);
  },
  'with nothing in reach it is the plain ring on the ground, and a click does nothing': () => {
    const w = up([]), { s, click } = w;
    same(s.aim.selected, null);
    assert.ok(far(s.loftMark.node.position, s.pointer()) < 2 && s.loftMark.node.scaling.x === 1);
    assert.ok(!s.hands.mainStick().idle, 'the button is lit: it can still draw a lasso');
    click();
    assert.ok(!s.force.active && s.squad.size === 0);
  },
  'a click picks it up, it floats over the crosshair as he flies, and a click sets it down there': () => {
    const w = up([at('log', -20, 30)]), { s, save, place, thing, fly, click, floor, white, red } = w, was = { ...floor[0] };
    click();
    steps(place, 20);
    assert.ok(s.force.active && save.hands.item === 'log', 'up at the move button');
    const held = () => s.player.forceTarget.position;
    assert.ok(far(held(), was) < 2 && held().y > 60, 'hovering still, it is well over where it stood');
    assert.ok(!s.loftMark.ring.isEnabled() && white() === 4 && red() === 0, 'the crosshair is its square, in white');
    fly(-1, 0, 60);
    steps(place, 60);
    assert.ok(far(held(), s.pointer()) < 2 && far(s.loftMark.node.position, s.pointer()) < 2, 'over the crosshair, in the middle of the view');
    const to = { ...s.pointer() };
    click();
    steps(place, 2);
    assert.ok(!s.force.active && !save.hands);
    assert.ok(far(floor[0], to) < 3, 'set down at the crosshair');
    assert.equal(white(), 0);
    assert.ok(s.loftMark.ring.isEnabled() && s.aim.selected === thing('log'), 'and it is what he would pick up again');
    s.hands.press('undo');
    assert.ok(far(floor[0], was) < 3, 'undo puts it back');
  },
  'two clicks without flying leave it where it was': () => {
    const w = up([at('log', -30, -20)]), was = { ...w.floor[0] };
    w.click();
    steps(w.place, 30);
    w.click();
    assert.ok(!w.s.force.active && far(w.floor[0], was) < 2);
  },
  'where it cannot go its square is red, and a click, the check or a tap on it leaves it floating': () => {
    const w = up([at('log', 0, 0)]), { s, save, place, click, white, red } = w;
    click();
    steps(place, 5);
    s.blockers.blocked = () => true;
    steps(place, 20);
    assert.ok(red() === 4 && white() === 0, `red (${red()}, ${white()})`);
    const marks = w.scene.meshes.filter(m => /^loft-foot/.test(m.name) && m.isEnabled());
    assert.ok(marks.length === 5 && marks.every(m => m.renderingGroupId === 1), 'tinted red all over, seen through what is before it');
    click();
    s.hands.press('two');
    s.aim.tap({ type: 'tap', x: 5, y: 5 }, s.player.forceTarget);
    assert.ok(s.force.active && save.hands, 'still floating');
    s.blockers.blocked = () => false;
    steps(place, 20);
    assert.ok(white() === 4 && red() === 0, 'clear again');
    click();
    assert.ok(!s.force.active);
  },
  'a big thing shows every square it takes, only the blocked ones red; a turn turns them': () => {
    const w = up([], { x: 0, z: -900 }), { s, place, white, red } = w, jeep = s.jeepKit.jeep, L = TUNING.loft;
    s.scannerStick.take(jeep);
    assert.ok(s.force.active);
    w.fly(0, -1, 60);
    steps(place, 30);
    const land = s.landing(s.aim.spot);
    assert.ok(land.ok && land.cells.length >= 2 && red() === 0 && white() > 4, `${land.cells.length} squares`);
    const wide = c => Math.max(...c.map(q => Math.abs(q.x) + q.w / 2)), deep = c => Math.max(...c.map(q => Math.abs(q.z) + q.d / 2));
    assert.ok(deep(land.cells) > wide(land.cells), 'longer than wide');
    const turn = land.turn;
    s.hands.press('one');
    steps(place, 20);
    assert.ok(Math.abs(Math.sin(s.landing(s.aim.spot).turn - turn)) > 0.99, 'a quarter round');
    const x0 = s.aim.spot.x;
    s.blockers.blocked = x => x > x0 + 5;
    steps(place, 20);
    const now = s.landing(s.aim.spot);
    assert.ok(!now.ok && now.cells.some(c => c.bad) && now.cells.some(c => !c.bad), 'some red, some white');
    assert.ok(red() > 0 && white() > 0);
    assert.equal(L.ring > 0, true);
  },
  'a storage may stand anywhere on the board, though that is off the ship’s own floor': () => {
    const { s } = up(), at = { x: s.layout.bounds.maxX + 400, z: 0 }, node = { storage: 0 };
    assert.ok(!s.storages.fits(node, at));
    s.onBoard = () => true;
    assert.ok(s.storages.fits(node, at));
    s.onBoard = x => x < at.x;
    assert.ok(!s.storages.fits(node, at), 'all of it, not half');
  },
  'near its parking space the crosshair is on the space, where it will really stand': () => {
    const w = up(), { s } = w, jeep = s.jeepKit.jeep, to = s.layout.jeepSpot('station');
    s.scannerStick.take(jeep);
    const land = s.landing({ x: to.x + 30, z: to.z });
    assert.ok(land.ok && far(land.at, to) < 1);
  },
  'there is no laser up there, picking or holding; one finger does not turn him with what he holds, two do': () => {
    const w = up([at('log', 0, 30)]), { s, place, click } = w;
    assert.ok(s.player.noLaser && !s.player.pointing && !s.player.scanTarget);
    click();
    steps(place, 5);
    assert.ok(s.player.noLaser);
    const way = s.loftWay.way;
    assert.equal(s.loftWay.gesture({ type: 'dragStart', x: 100 }), true);
    assert.equal(s.loftWay.gesture({ type: 'drag', x: 160 }), true);
    assert.equal(s.loftWay.gesture({ type: 'dragEnd', x: 160 }), true, 'and letting go does not drop it');
    assert.ok(s.force.active && s.loftWay.way === way);
    s.actions.handle({ type: 'pinch', scale: 1, dx: 60 });
    assert.ok(s.force.active && Math.abs(s.loftWay.way - way) > 0.1);
    s.hands.zoom.tap();
    steps(place, 200);
    assert.ok(!s.player.noLaser && s.force.active, 'on the ground as before, still holding it');
  },
  'round a thing under a roof the ring lies on the floor there, not on the roof': () => {
    const w = up([at('log', 0, 30)]), { s, place, thing } = w, own = s.blockers.floorAt;
    s.blockers.floorAt = (x, z, y) => (y > 100 && Math.abs(z - thing('log').position.z) < 20 ? 90 : own(x, z, y)); // (over the log, not where the pointer is)
    steps(place, 5);
    assert.ok(s.aim.selected === thing('log') && s.loftMark.node.position.y < 20, `at ${s.loftMark.node.position.y}`);
  },
  'with the fence or digging in hand nothing is picked: the ring is where they work': () => {
    const w = up([at('log', 0, 10)]), { s, place } = w;
    s.hands.press('three');
    steps(place, 40);
    same(s.aim.selected, null);
    assert.ok(far(s.loftMark.node.position, s.pointer()) < 2);
    const way = s.loftWay.way;
    assert.ok(s.loftWay.gesture({ type: 'dragStart', x: 0 }) && s.loftWay.gesture({ type: 'drag', x: 80 }) && s.loftWay.way === way, 'one finger: nothing');
    s.actions.handle({ type: 'pinch', scale: 1, dx: 80 });
    assert.ok(s.loftWay.way > way, 'two turn him');
  },
  'a box is cut into squares, and one that cannot go with no square to blame is all red': () => {
    assert.equal(cut(100, 50, 50).length, 2);
    const box = landingBox({ x: 0, z: 0 }, 0, 100, 50, { blocked: () => false, ok: false });
    assert.ok(!box.ok && box.cells.every(c => c.bad));
    const half = landingBox({ x: 0, z: 0 }, Math.PI / 2, 100, 50, { blocked: (x, z) => z > 0, ok: true });
    assert.ok(!half.ok && half.cells.filter(c => c.bad).length === 1, 'turned with the thing');
  },
});
