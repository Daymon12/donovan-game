// src/kit/controls/scanner-stick.js and src/kit/site/scanner.js: moving aim, dwell reset, lock handoff, cancellation and range; a
// kind not known yet is scanned first (S444, S446): its scan time of aiming (S453), paused while he looks away, then the whole kind is known
// and the next lock lifts it.
import fixture from './helpers/fixture.cjs';
const { run, assert } = fixture;
const { createScannerStick, scanTarget } = await import('../src/kit/controls/scanner-stick.js');
function setup() {
  const player = { position: { x: 0, z: 0 }, rotation: { y: 0 } };
  let picked = { kind: 'crate', position: { x: 0, z: 100 } }, allowed = true, starts = 0, moves = 0, drops = 0;
  const force = { active: false, begin() { starts++; this.active = true; return true; },
    reach() {}, reachMove() { moves++; }, steer() {}, drop() { drops++; } };
  const fs = { down() {}, move() { throw new Error('no push after a lock'); }, up() {}, tap() {} };
  const stick = createScannerStick({ player, force, forceStick: fs, ready: () => allowed,
    view: () => ({ forward: { x: 0, z: 1 }, right: { x: 1, z: 0 } }), anchor: () => ({ x: 0, y: 0 }),
    target: () => picked, point: (dir, node) => node?.position ?? dir });
  return { player, force, stick, pick: n => { picked = n; }, picked: () => picked, block: () => { allowed = false; },
    counts: () => ({ starts, moves, drops }) };
}
const { createCarryStick } = await import('../src/kit/controls/stick.js');
const { createForce } = await import('../src/kit/controls/force.js');
// A real Force on a flat floor where one screen pixel is one ground unit; the scanner's finger then holds the lifted crate remotely.
function remote({ t = () => 1000, screen = { w: 2000, h: 1000 } } = {}) {
  const player = { position: { x: 0, z: 0 }, rotation: { y: 0 } };
  const node = { kind: 'crate', parent: null, position: { x: 0, y: 0, z: 100, set(x, y, z) { Object.assign(this, { x, y, z }); } },
    scaling: { setAll() {} } };
  let put = null, turns = 0;
  const force = createForce({ player, walker: { stop() {} }, find: () => null, pickFloor: (x, y) => ({ x, z: y }),
    rules: { lift: src => ({ node: src.node, from: { x: 0, z: 100 } }), put: pt => (put = pt, true), done() {}, refuse() {},
      rotate: () => turns++ } });
  const fs = { down() {}, move() { throw new Error('a remote grip never pushes'); }, up() {}, tap: () => force.rotate() };
  const stick = createScannerStick({ player, force, forceStick: fs, ready: () => true, now: t,
    view: () => ({ forward: { x: 0, z: 1 }, right: { x: 1, z: 0 } }),
    target: () => node, point: (dir, n) => n?.position ?? dir, anchor: () => ({ x: 0, y: 100 }), screen: () => screen });
  return { node, force, stick, put: () => put, turns: () => turns };
}
// A scanner whose crate kind is unknown until learned (known kinds: a set); s.saw: what the hologram was opened on.
function scanning() {
  const w = setup(), known = new Set(), saw = [], learned = [];
  const stick = createScannerStick({ player: w.player, force: w.force, forceStick: { down() {}, move() {}, up() {}, tap() {} },
    ready: () => true, view: () => ({ forward: { x: 0, z: 1 }, right: { x: 1, z: 0 } }), anchor: () => ({ x: 0, y: 0 }),
    target: () => w.picked(), point: (dir, node) => node?.position ?? dir, inspect: n => saw.push(n),
    known: n => known.has(n.kind), scanTime: n => (n.kind === 'crate' ? 10000 : 5000), learn: n => { learned.push(n.kind); known.add(n.kind); } });
  return { ...w, stick, saw, learned, known };
}
run({
  'where taps snap (build mode), a press takes what he points at at once, unscanned; a tap while it is held sets it down, or else puts it back': () => {
    const w = setup(), done = [];
    let fits = true;
    Object.assign(w.force, { setDown() { if (!fits) return false; done.push('down'); this.active = false; return true; },
      cancel() { done.push('back'); this.active = false; return true; } });
    const stick = createScannerStick({ player: w.player, force: w.force, forceStick: { tap() {} }, ready: () => true, instant: () => true,
      known: () => false, view: () => ({ forward: { x: 0, z: 1 }, right: { x: 1, z: 0 } }), anchor: () => ({ x: 0, y: 0 }),
      target: () => w.picked(), point: (dir, node) => node?.position ?? dir });
    const tap = () => { stick.down(0, 0); stick.up(); };
    tap();
    assert.ok(w.force.active, 'snapped to it');
    tap();
    tap();
    fits = false;
    tap();
    assert.deepEqual(done, ['down', 'back']);
  },
  'build mode: a tap on a thing not yet moved puts it back and snaps to the next nearest, round again; moved, a tap sets it down': () => {
    const w = setup(), a = { kind: 'crate', position: { x: 0, z: 50 } }, b = { kind: 'crate', position: { x: 10, z: 90 } }, log = [];
    let untouched = true;
    Object.assign(w.force, { begin(src) { log.push(src.node === a ? 'a' : 'b'); this.active = true; w.player.forceSource = src.node; return true; },
      cancel() { this.active = false; w.player.forceSource = null; return true; }, setDown() { log.push('down'); this.active = false; return true; } });
    Object.defineProperty(w.force, 'untouched', { get: () => untouched });
    const stick = createScannerStick({ player: w.player, force: w.force, forceStick: { tap() {} }, ready: () => true, instant: () => true,
      view: () => ({ forward: { x: 0, z: 1 }, right: { x: 1, z: 0 } }), anchor: () => ({ x: 0, y: 0 }), around: () => [a, b],
      target: () => null, point: (dir, node) => node?.position ?? dir });
    const tap = () => { stick.down(0, 0); stick.up(); };
    tap(); tap(); tap();
    untouched = false;
    tap();
    assert.deepEqual(log, ['a', 'b', 'a', 'down']);
  },
  'build mode: held, the laser rests on the nearest; a push picks the nearest that way, again the next; letting go takes it': () => {
    const w = setup(), [a, b, c] = [[0, 50], [0, 90], [80, 0]].map(([x, z]) => ({ kind: 'crate', position: { x, z } })), taken = [];
    w.force.begin = src => (taken.push(src.node), w.force.active = true);
    const stick = createScannerStick({ player: w.player, force: w.force, forceStick: { tap() {} }, ready: () => true, instant: () => true,
      view: () => ({ forward: { x: 0, z: 1 }, right: { x: 1, z: 0 } }), anchor: () => null, target: () => null,
      around: way => (way.x > 0.7 ? [c] : [a, b]), point: (dir, node) => node?.position ?? dir });
    stick.down(0, 0);
    assert.ok(stick.choosing && w.player.scanTarget === a && !w.force.active, 'on the nearest, not lifted');
    stick.choose({ x: 1, z: 0 });
    assert.equal(w.player.scanTarget, c);
    stick.choose(null); stick.choose({ x: 0, z: 1 });
    assert.equal(w.player.scanTarget, a);
    stick.choose({ x: 0, z: 1 });
    assert.equal(w.player.scanTarget, a, 'one push, one step');
    stick.choose(null); stick.choose({ x: 0, z: 1 });
    assert.equal(w.player.scanTarget, b);
    stick.up();
    assert.deepEqual(taken, [b]);
  },
  'a tap looks at what is in front of him and lifts nothing: a known thing’s panel opens, an unknown one is scanned by itself to the end (S710)': () => {
    const w = scanning(), crate = w.picked();
    w.stick.down(1000, 700);
    w.stick.up();
    assert.ok(w.stick.active, 'unknown: it goes on with no finger');
    for (let i = 0; i < 11; i++) w.stick.update(1000);
    assert.deepEqual([w.learned, w.saw], [['crate'], [crate]]);
    assert.ok(!w.stick.active && !w.player.pointing && !w.player.scanning, 'done, his arm comes down');
    w.stick.down(1000, 700);
    w.stick.up();
    assert.deepEqual(w.saw, [crate, crate], 'known now: its panel at once');
    assert.ok(!w.stick.active && !w.force.active);
    w.known.clear();
    w.stick.down(1000, 700);
    w.stick.up();
    w.pick(null);
    w.stick.update(16);
    assert.ok(!w.stick.active, 'he turned away: it stops');
  },
  'an unknown kind is scanned, not lifted: its scan time of aim fills the ring, looking away pauses it, then the whole kind is known (S444, S453)': () => {
    const w = scanning(), crate = w.picked();
    w.stick.down(1000, 700);
    for (let i = 0; i < 5; i++) w.stick.update(1000);
    assert.equal(w.force.active, false, 'not lifted: it is being scanned');
    assert.ok(w.player.scanning, 'scanning');
    assert.ok(Math.abs(w.player.scanProgress - 0.5) < 0.01, `half the ring after 5 of its 10 s: ${w.player.scanProgress}`);
    w.pick(null);
    for (let i = 0; i < 5; i++) w.stick.update(1000);
    w.pick(crate);
    w.stick.update(16);
    assert.ok(w.player.scanProgress > 0.49, 'looking away paused it: it carries on from where it was');
    for (let i = 0; i < 5; i++) w.stick.update(1000);
    assert.deepEqual(w.learned, ['crate'], 'scanned: the whole kind is known');
    assert.deepEqual(w.saw, [crate], 'and the hologram panel shows it');
    assert.equal(w.force.active, false, 'the scan itself lifts nothing');
    w.stick.up();
    w.stick.down(1000, 700); w.stick.update(750);
    assert.equal(w.force.active, true, 'known now: the next lock lifts it');
  },
  'after the lock the finger holds it remotely: it follows the slide 1:1 at once, with no top speed, and stops with the finger': () => {
    const w = remote(); w.stick.down(1000, 700); w.stick.update(750);
    assert.equal(w.force.active, true);
    w.force.update(16); assert.equal(w.node.position.x, 0, 'no jump when it locks'); assert.equal(w.node.position.z, 100);
    w.stick.move(1400, 650); w.force.update(16);
    assert.equal(w.node.position.x, 400, 'far past the stick reach, at once'); assert.equal(w.node.position.z, 50);
    w.force.update(16); w.force.update(16); assert.equal(w.node.position.x, 400, 'a still finger, a still thing');
    w.stick.up(); assert.deepEqual(w.put(), { x: 400, z: 50 }, 'let go: it lands where it was dragged');
  },
  'a new touch while it floats grips it from where it is; a quick tap sets it down': () => {
    let now = 0; const w = remote({ t: () => now });
    w.stick.down(1000, 700); w.stick.update(750); now = 800; w.stick.up();
    assert.equal(w.force.active, true, 'held still: it keeps floating');
    w.stick.down(900, 600); now = 900; w.stick.up();
    assert.deepEqual([w.put(), w.force.active], [{ x: 0, z: 100 }, false], 'tapped again: down where it floats');
    w.stick.down(1000, 700); w.stick.update(750); now = 1800; w.stick.up();
    w.stick.down(900, 600); w.stick.move(950, 600); w.force.update(16);
    assert.equal(w.node.position.x, 50);
  },
  'a finger at the screen edge keeps pushing that way like a thumbstick; back off the edge it drags 1:1 again from there': () => {
    const w = remote({ screen: { w: 1200, h: 800 } }); w.stick.down(1000, 600); w.stick.update(750);
    w.stick.move(1195, 600); w.force.update(16);
    const atEdge = w.node.position.x; assert.equal(atEdge, 195, 'the slide to the edge is still 1:1');
    w.stick.update(100); w.force.update(100);
    assert.ok(w.node.position.x > atEdge + 10, 'held at the edge, it keeps going right');
    assert.equal(w.node.position.z, 100, 'only the way of the edge');
    const pushed = w.node.position.x;
    w.stick.move(1000, 600); w.stick.update(16); w.force.update(16);
    assert.equal(w.node.position.x, pushed - 195, 'no jump back: the drag carries on from where the push took it');
    w.stick.update(100); w.force.update(100); assert.equal(w.node.position.x, pushed - 195, 'off the edge, a still finger is still');
  },

  'laser starts immediately; lock is instant and hands the same finger to Force': () => {
    const w = setup(); w.stick.down(0, 0); assert.ok(w.player.scanPoint);
    w.stick.move(90, 0); w.stick.update(16);
    assert.equal(w.force.active, true); assert.equal(w.player.scanPoint, null);
    w.stick.move(200, 0); w.stick.up();
    assert.deepEqual(w.counts(), { starts: 1, moves: 1, drops: 1 });
  },
  'a lock shows what it locked on (the hologram, S430), even something the Force cannot lift (a zombie)': () => {
    const player = { position: { x: 0, z: 0 }, rotation: { y: 0 } }, zombie = { kind: 'zombie-boss', position: { x: 0, z: 100 } };
    const looked = [], force = { active: false, begin: () => false, steer() {}, drop() {} };
    const stick = createScannerStick({ player, force, forceStick: {}, ready: () => true, view: () => ({ forward: { x: 0, z: 1 }, right: { x: 1, z: 0 } }),
      target: () => zombie, point: (d, n) => n?.position ?? d, anchor: () => null, inspect: n => looked.push(n) });
    stick.down(0, 0); stick.update(750);
    assert.deepEqual(looked, [zombie]);
    assert.equal(force.active, false, 'looked at, not lifted');
    stick.update(500); assert.equal(looked.length, 1, 'once per lock');
  },
  'losing the target clears scan progress; release cancels aiming': () => {
    const w = setup(); w.pick(null); w.stick.down(0, 0); w.stick.update(16);
    assert.equal(w.player.scanProgress, 0); assert.equal(w.force.active, false);
    w.stick.up(); assert.equal(w.player.pointing, false); assert.equal(w.player.scanPoint, null);
  },
  'equipping something else cancels scanning without lifting': () => {
    const w = setup(); w.stick.down(0, 0); w.block(); w.stick.update(900);
    assert.equal(w.stick.active, false); assert.equal(w.force.active, false);
  },
  'selection rejects behind, off-axis, disabled, far and occluded objects': () => {
    const node = (x, z) => ({ position: { x, z } });
    const near = node(0, 100), far = node(0, 200), disabled = { ...node(0, 50), isEnabled: () => false };
    const nodes = [node(0, -10), node(80, 80), node(0, 900), far, near, disabled];
    assert.equal(scanTarget(nodes, { x: 0, z: 0 }, { x: 0, z: 1 }), near);
    assert.equal(scanTarget(nodes, { x: 0, z: 0 }, { x: 0, z: 1 }, n => n !== near), far);
  },
  'he stays put while what he holds is within reach of him; farther, and going away, he jets after it to that distance': () => {
    const t = { x: 100, z: 0 }, p = { x: 0, z: 0 };
    let goal = null, lit = false, way = null;
    const walker = { node: { position: p, forceTarget: { position: t } }, carrySpeed: 2.5, hover: on => { lit = on; }, pace() {},
      goTo: g => { goal = g; }, stop: () => { goal = null; } };
    const walk = { move: () => (walker.stop(), { x: 0, y: 0 }), down() {}, up() {}, update() {} };
    const force = { active: true, steer: w => { way = w; } };
    const view = () => ({ right: { x: 1, z: 0 }, forward: { x: 0, z: 1 } });
    const stick = createCarryStick(walk, { force, view, walker });
    stick.down(0, 0);
    stick.move(40, 0);
    assert.ok(way.x > 0, 'the thing goes right');
    assert.ok(!goal && !lit, 'close: he stands, jetpack off');
    t.x = 500;
    stick.update();
    assert.ok(lit && Math.abs(goal.x - 120) < 1e-6, `he jets to 380 short of it: ${goal?.x}`);
    stick.move(-40, 0);
    assert.ok(!goal && !lit, 'brought back toward him, he waits');
    t.x = -500;
    stick.update();
    assert.ok(lit && Math.abs(goal.x + 120) < 1e-6, 'past him and far out the other side, he follows');
    stick.up();
    assert.ok(!lit, 'let go: off');
  },
});
