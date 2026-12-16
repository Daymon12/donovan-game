// Tests the floating thumbstick (S382, kit/controls/stick.js): a finger put down in the bottom-left area brings up a
// stick under it; a push walks him, and the stick's full reach lights the jetpack (straight to
// full lights it at once); in the walk stage his speed ramps with the push up to full walking speed; letting go stops
// him. On a PC, W A S D walk him and Space with them lights the jetpack. Also the walker's pace (kit/walker.js), and the
// same stick for vehicles (S382): the drive's throttle (kit/jeep.js) and what the stick moves in the station, on foot, in
// the jeep or tractor, or aboard the ship (kit/site/flight.js stickMover): full reach is the vehicle's boost. And the right
// thumbstick (S383, createForceStick): while the Force holds something, a finger in the bottom-right area brings up a stick
// that pushes the floating thing about; letting go puts it down where it floats; the arrow keys do the same on a PC. A quick
// tap there turns it as the rotate emblem does (S387); R does the same on a PC. In the jeep with a chicken on its gun, the same
// area brings up a stick that takes the gun over (S388, createGunStick): a push points it that way and it fires; letting go hands it back.
import fixture from './helpers/fixture.cjs';
import { install as installBabylon } from './helpers/fake-babylon.mjs';
import { install as installDom, fire } from './helpers/fake-dom.mjs';

const { run, assert } = fixture;
installBabylon();
installDom();
const { createStick, createForceStick, createGunStick, attachStick, attachKeys, inZone, stageOf, TUNING, RIGHT, ARROWS } =
  await import('../src/kit/controls/stick.js');
const { createWalker } = await import('../src/kit/walker.js');
const { makePerson } = await import('../src/kit/person.js');
const { makeJeep, createDrive } = await import('../src/kit/jeep.js');
const { stickMover } = await import('../src/kit/site/flight.js');
const { createForce } = await import('../src/kit/controls/force.js');
const { createJeepGun } = await import('../src/kit/jeep-gun.js');

const R = TUNING.radius;
// A walker stand-in that records what the stick asks of it.
const fakeWalker = () => {
  const w = { node: { position: { x: 0, y: 0, z: 0 } }, goal: null, speed: 1, jet: false, stops: 0 };
  Object.assign(w, {
    goTo: p => { w.goal = p; }, stop: () => { w.goal = null; w.stops++; },
    pace: k => { w.speed = k; }, jetpack: on => { w.jet = on; },
  });
  return w;
};
// The camera looks along +z: screen up is +z, screen right is +x.
const view = () => ({ forward: { x: 0, z: 1 }, right: { x: 1, z: 0 } });

run({
  'stick: the push sets the stage: nothing, walk, then the jetpack at full reach; there is no run': () => {
    assert.equal(stageOf(2), 'none');
    assert.equal(stageOf(R * 0.3), 'walk');
    assert.equal(stageOf(R * 0.85), 'walk');
    assert.equal(stageOf(R), 'jet');
    assert.equal(stageOf(R * 3), 'jet', 'past the rim is still full');
  },
  'stick: the bottom-left area, clear of the back-swipe edge, is the stick\'s': () => {
    assert.ok(inZone(300, 700, 1194, 834));
    assert.ok(!inZone(900, 700, 1194, 834), 'the right side is not');
    assert.ok(!inZone(300, 100, 1194, 834), 'the top is not');
    assert.ok(!inZone(10, 700, 1194, 834), 'the left edge is the back swipe');
    assert.ok(!inZone(450, 700, 1194, 834), 'the area is the bottom-left corner: about a third of the width (S385)');
    assert.ok(!inZone(300, 500, 1194, 834), 'and the bottom third of the height (S385)');
  },
  'stick: a push walks him that way, never faster than walking; letting go stops him': () => {
    const w = fakeWalker(), stick = createStick(w, { view });
    stick.down(300, 600);
    stick.move(300 + R * 0.3, 600);
    assert.ok(w.goal.x > 0 && Math.abs(w.goal.z) < 1e-9, 'pushed right: he heads right');
    assert.ok(w.speed <= 1);
    assert.equal(w.jet, false);
    stick.move(300, 600 - R * 0.7);
    assert.ok(w.goal.z > 0 && Math.abs(w.goal.x) < 1e-9, 'pushed up: he heads away from the camera');
    assert.equal(w.speed, 1, 'a bigger push walks at walking speed, no run');
    stick.up();
    assert.equal(w.goal, null);
    assert.ok(w.speed <= 1);
  },
  'stick: in the walk stage his speed ramps with the push, up to full walking speed at the walk stage\'s edge': () => {
    const w = fakeWalker(), stick = createStick(w, { view }), edge = R * TUNING.walk;
    stick.down(300, 600);
    const paces = [0.25, 0.5, 0.75, 0.99].map(k => (stick.move(300 + edge * k, 600), w.speed));
    for (let i = 1; i < paces.length; i++) assert.ok(paces[i] > paces[i - 1], `faster as the push grows: ${paces}`);
    assert.ok(paces[0] < 0.5, 'a small push creeps');
    assert.ok(paces[3] > 0.95 && paces[3] <= 1, 'the walk stage tops out at walking speed');
    stick.up();
    assert.equal(w.speed, 1, 'letting go leaves taps walking at the usual speed');
  },
  'stick: going straight to full lights the jetpack at once; pulling back puts it out; letting go puts it out': () => {
    const w = fakeWalker(), stick = createStick(w, { view });
    stick.down(300, 600);
    stick.move(300 + R, 600);
    assert.equal(w.jet, true, 'no walk first');
    stick.move(300 + R * 0.3, 600);
    assert.equal(w.jet, false);
    stick.move(300 + R, 600);
    stick.up();
    assert.equal(w.jet, false);
  },
  'stick: no jetpack where he cannot fly; does nothing off foot; the goal keeps ahead of him as he goes': () => {
    const w = fakeWalker(), stick = createStick(w, { view, canFly: () => false });
    stick.down(300, 600);
    stick.move(300 + R, 600);
    assert.equal(w.jet, false);
    assert.equal(w.speed, 1, 'full push without the jetpack walks');
    const first = w.goal.x;
    w.node.position.x = 100;
    stick.update();
    assert.ok(w.goal.x > first, 'the goal moved on with him');
    const off = createStick(fakeWalker(), { view, onFoot: () => false });
    assert.equal(off.ready(), false);
  },
  'stick: the finger in the area is claimed (gestures never see it), and the stick shows under it': () => {
    const target = { listeners: {}, addEventListener(t, fn) { (this.listeners[t] ??= []).push(fn); }, removeEventListener() {},
      clientWidth: 1194, clientHeight: 834, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1194, height: 834 }) };
    const ui = document.createElement('div'), w = fakeWalker(), stick = createStick(w, { view });
    const unwire = attachStick(target, ui, stick);
    let stopped = 0;
    const ev = (x, y) => ({ clientX: x, clientY: y, pointerId: 4, stopImmediatePropagation: () => stopped++ });
    fire(target, 'pointerdown', ev(300, 600));
    assert.equal(stopped, 1);
    const base = ui.children.find(c => c.className.startsWith('stick'));
    assert.equal(base.className, 'stick show');
    assert.equal(base.style.left, '300px');
    fire(target, 'pointermove', ev(300 + R, 600));
    assert.equal(w.jet, true);
    fire(target, 'pointerup', ev(300 + R, 600));
    assert.equal(base.className, 'stick');
    fire(target, 'pointerdown', ev(900, 600));
    assert.equal(stopped, 3, 'a finger on the right is left to the gestures');
    target.setPointerCapture = () => { throw Error('NotFoundError'); };
    assert.throws(() => fire(target, 'pointerdown', ev(300, 600)));
    assert.equal(base.className, 'stick show', 'a refused capture still shows and starts the stick');
    fire(target, 'pointerup', ev(300, 600));
    assert.equal(base.className, 'stick');
    unwire();
  },
  'stick: on a PC, W A S D walk him, Space lights the jetpack, letting go of the keys stops him; typing is left alone': () => {
    const win = { listeners: {}, addEventListener(t, fn) { (this.listeners[t] ??= []).push(fn); }, removeEventListener() {} };
    const w = fakeWalker(), stick = createStick(w, { view });
    const unwire = attachKeys(win, stick);
    fire(win, 'keydown', { code: 'KeyD' });
    assert.ok(w.goal.x > 0 && w.speed === 1 && !w.jet);
    fire(win, 'keydown', { code: 'KeyW' });
    assert.ok(w.goal.x > 0 && w.goal.z > 0, 'D and W: right and away');
    fire(win, 'keydown', { code: 'Space' });
    assert.equal(w.jet, true);
    fire(win, 'keyup', { code: 'Space' });
    assert.equal(w.jet, false);
    fire(win, 'keyup', { code: 'KeyD' });
    fire(win, 'keyup', { code: 'KeyW' });
    assert.equal(w.goal, null);
    fire(win, 'keydown', { code: 'KeyA', target: { closest: () => ({}) } });
    assert.equal(w.goal, null, 'a key typed into a text box does not move him');
    unwire();
  },
  'walker: a slower pace creeps (the stick\'s small push)': () => {
    const scene = new BABYLON.Scene();
    const walk = createWalker(makePerson(scene)), full = createWalker(makePerson(scene));
    for (const w of [walk, full]) w.goTo({ x: 0, z: 1000 });
    walk.pace(0.4);
    for (let i = 0; i < 10; i++) { walk.update(16); full.update(16); }
    assert.ok(walk.node.position.z < full.node.position.z * 0.5);
    scene.dispose();
  },
  'vehicles: a throttle under 1 drives slower; the stick steers a vehicle with its own reach ahead': () => {
    const scene = new BABYLON.Scene(), slow = createDrive(makeJeep(scene)), full = createDrive(makeJeep(scene));
    slow.throttle(0.3);
    for (const d of [slow, full]) d.goTo({ x: 0, z: 5000 });
    for (let i = 0; i < 120; i++) { slow.update(16); full.update(16); }
    assert.ok(slow.speed < full.speed * 0.4, `slow ${slow.speed}, full ${full.speed}`);
    const w = Object.assign(fakeWalker(), { ahead: 1200 }), stick = createStick(w, { view });
    stick.down(300, 600);
    stick.move(300 + R * 0.5, 600);
    assert.equal(w.goal.x, 1200);
    scene.dispose();
  },
  'vehicles: in the station the stick walks him on foot, drives the jeep or tractor, flies the ship, and full reach boosts': () => {
    const log = [];
    const drive = name => ({ stop: () => log.push(`${name} stop`), throttle: k => log.push(`${name} ${k}`), boost: () => log.push(`${name} boost`) });
    const walker = { node: { position: { x: 0, y: 0, z: 0 } }, stop: () => log.push('walk stop'), pace: k => log.push(`walk ${k}`),
      jetpack: on => log.push(`jet ${on}`), goTo: () => log.push('walk go') };
    const s = { aboard: false, player: walker.node,
      jeepKit: { driving: false, seat: 'driver', drive: drive('jeep'), boost: () => log.push('jeep boost'), pilot: { goTo: () => log.push('pilot go') } },
      tractor: { driving: false, drive: drive('tractor') },
      flight: { goTo: () => log.push('fly'), stop: () => log.push('ship stop'), throttle: k => log.push(`ship ${k}`), boost: () => log.push('ship boost') } };
    const m = stickMover(s, walker);
    const all = () => { m.goTo({ x: 1, z: 1 }); m.pace(0.5); m.jetpack(true); m.jetpack(false); m.stop(); return log.splice(0); };
    assert.deepEqual(all(), ['pilot go', 'walk 0.5', 'jet true', 'jet false', 'walk stop']);
    s.jeepKit.driving = true;
    assert.deepEqual(all(), ['pilot go', 'jeep 0.5', 'jeep boost', 'jeep stop']);
    s.jeepKit.seat = 'gunner';
    assert.equal(m.ready(), false, 'on the gun the stick is not for driving');
    s.jeepKit.driving = false;
    s.tractor.driving = true;
    assert.deepEqual(all(), ['pilot go', 'tractor 0.5', 'tractor boost', 'tractor stop']);
    s.tractor.driving = false;
    s.aboard = true;
    assert.deepEqual(all(), ['fly', 'ship 0.5', 'ship boost', 'ship stop']);
    assert.ok(m.ahead > 400, 'vehicles aim further ahead');
    s.exiting = true;
    assert.equal(m.ready(), false);
  },
  'right stick: the bottom-right area is the right stick\'s, not the left\'s': () => {
    assert.ok(inZone(1000, 700, 1194, 834, RIGHT));
    assert.ok(!inZone(300, 700, 1194, 834, RIGHT), 'the left side is not');
    assert.ok(!inZone(1000, 100, 1194, 834, RIGHT), 'the top is not');
    assert.ok(!inZone(1000, 700, 1194, 834), 'and the left stick never takes it');
    assert.ok(!inZone(850, 700, 1194, 834, RIGHT), 'the area is the bottom-right corner: about a quarter of the width (S385)');
    assert.ok(!inZone(1000, 500, 1194, 834, RIGHT), 'and the bottom third of the height (S385)');
  },
  'right stick: with the Force holding something a push moves it that way, faster further out; letting go puts it down there': () => {
    const node = { position: { x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); } }, scaling: { setAll() {} }, parent: null };
    const puts = [], player = { position: { x: 0, z: -200 }, rotation: { y: 0 }, pointing: false };
    const force = createForce({ player, walker: { stop() {} }, find: () => null, pickFloor: () => null,
      rules: { lift: () => ({ node, from: { x: 0, z: 0 } }), put: pt => (puts.push({ ...pt }), true), done() {}, refuse() {} } });
    const stick = createForceStick(force, { view });
    assert.equal(stick.ready(), false, 'nothing held: the right stick does not come up');
    force.begin({ node });
    assert.equal(stick.ready(), true);
    stick.down(1000, 600);
    stick.move(1000 + R * 0.3, 600);
    for (let i = 0; i < 30; i++) force.update(16);
    const slow = node.position.x;
    assert.ok(slow > 0 && Math.abs(node.position.z) < 1e-9, 'pushed right: it floats right');
    stick.move(1000, 600 - R);
    for (let i = 0; i < 30; i++) force.update(16);
    assert.ok(node.position.z > slow, 'pushed up all the way: it floats away from the camera, faster');
    stick.up();
    assert.equal(force.active, false, 'let go: it is put down');
    assert.equal(puts.length, 1);
    assert.ok(puts[0].z > 0 && puts[0].x > 0, 'where it was pushed to');
  },
  'right stick: let go without a push it stays floating; the arrow keys push it on a PC': () => {
    const node = { position: { x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); } }, scaling: { setAll() {} }, parent: null };
    const force = createForce({ player: { position: { x: 0, z: 0 }, rotation: { y: 0 } }, walker: { stop() {} }, find: () => null,
      pickFloor: () => null, rules: { lift: () => ({ node, from: { x: 0, z: 0 } }), put: () => true, done() {}, refuse() {} } });
    const stick = createForceStick(force, { view });
    force.begin({ node });
    stick.down(1000, 600);
    stick.up();
    assert.equal(force.active, true, 'never pushed: still floating');
    const win = { listeners: {}, addEventListener(t, fn) { (this.listeners[t] ??= []).push(fn); }, removeEventListener() {} };
    const off = attachKeys(win, stick, RIGHT, { keys: ARROWS, boost: null });
    fire(win, 'keydown', { code: 'ArrowLeft' });
    for (let i = 0; i < 30; i++) force.update(16);
    assert.ok(node.position.x < 0, 'the left arrow pushes it left');
    fire(win, 'keyup', { code: 'ArrowLeft' });
    assert.equal(force.active, false, 'letting go of the keys puts it down');
    off();
  },
  'right stick: a quick tap turns the floating thing as the rotate emblem does; a push, a long press or no rotate do not (S387)': () => {
    const node = { position: { x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); } }, scaling: { setAll() {} }, parent: null };
    let turns = 0, can = true, puts = 0, t = 0;
    const rules = { lift: () => ({ node, from: { x: 0, z: 0 } }), put: () => (puts++, true), done() {}, refuse() {},
      rotate: () => { turns++; }, canRotate: () => can };
    const force = createForce({ player: { position: { x: 0, z: 0 }, rotation: { y: 0 } }, walker: { stop() {} }, find: () => null,
      pickFloor: () => null, rules });
    const stick = createForceStick(force, { view, now: () => t });
    force.begin({ node });
    stick.down(1000, 600);
    t += 100;
    stick.move(1000 + RIGHT.dead / 2, 600); // (a finger wobbles inside the dead spot: still a tap)
    stick.up();
    assert.equal(turns, 1, 'a tap turns it');
    assert.equal(force.active, true, 'and it keeps floating');
    stick.down(1000, 600);
    t += 100;
    stick.move(1000 + R * 0.5, 600);
    force.update(16);
    stick.up();
    assert.equal(turns, 1, 'a push and let go does not turn it');
    assert.equal(puts, 1, 'it puts it down');
    force.begin({ node });
    stick.down(1000, 600);
    t += RIGHT.tap + 50;
    stick.up();
    assert.equal(turns, 1, 'a long press without a push does not turn it');
    assert.equal(force.active, true, 'and it stays floating');
    can = false;
    stick.down(1000, 600);
    t += 100;
    stick.up();
    assert.equal(turns, 1, 'a thing that cannot turn is not turned');
    delete rules.rotate;
    can = true;
    force.rotate();
    assert.equal(turns, 1, 'nor one with no rotate at all');
  },
  'right stick: R turns the floating thing on a PC (S387)': () => {
    const node = { position: { x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); } }, scaling: { setAll() {} }, parent: null };
    let turns = 0;
    const force = createForce({ player: { position: { x: 0, z: 0 }, rotation: { y: 0 } }, walker: { stop() {} }, find: () => null,
      pickFloor: () => null, rules: { lift: () => ({ node, from: { x: 0, z: 0 } }), put: () => true, done() {}, refuse() {}, rotate: () => { turns++; } } });
    const stick = createForceStick(force, { view });
    const win = { listeners: {}, addEventListener(t, fn) { (this.listeners[t] ??= []).push(fn); }, removeEventListener() {} };
    const off = attachKeys(win, stick, RIGHT, { keys: ARROWS, boost: null, tapKey: 'KeyR' });
    fire(win, 'keydown', { code: 'KeyR' });
    assert.equal(turns, 0, 'nothing held: R does nothing');
    force.begin({ node });
    fire(win, 'keydown', { code: 'KeyR' });
    fire(win, 'keyup', { code: 'KeyR' });
    assert.equal(turns, 1, 'holding something: R turns it');
    assert.equal(force.active, true, 'and it keeps floating');
    off();
  },
  'right stick in the jeep: a push points the gun that way and it fires; letting go hands it back to the chicken (S388)': () => {
    const scene = new BABYLON.Scene(new BABYLON.Engine()), jeep = makeJeep(scene);
    const target = { x: -200, z: 0, r: 1 }, gun = createJeepGun(scene, jeep, { targets: () => [target] });
    let can = false;
    const stick = createGunStick(gun, { view, ready: () => can, from: () => jeep.position });
    const step = n => { for (let i = 0; i < n; i++) { stick.update(); gun.update(16); } };
    assert.equal(stick.ready(), false, 'not in the jeep with a gunner: the stick does not come up');
    can = true;
    gun.auto = true;
    step(80);
    assert.ok(gun.rounds.length && gun.rounds.every(r => r.vx < 0), 'the chicken shoots the target on its left by itself');
    gun.dispose();
    stick.down(1000, 600);
    stick.move(1000 + RIGHT.dead / 2, 600);
    step(10);
    assert.ok(gun.rounds.every(r => r.vx < 0), 'a finger inside the dead spot does not take the gun yet');
    stick.move(1000 + R, 600);
    jeep.position.z += 100;
    step(120);
    gun.dispose();
    step(80);
    assert.ok(gun.rounds.length && gun.rounds.every(r => r.vx > 3 * Math.abs(r.vz)), 'pushed right: it points right and fires that way');
    stick.up();
    gun.dispose();
    step(120);
    gun.dispose();
    step(80);
    assert.ok(gun.rounds.length && gun.rounds.every(r => r.vx < 0), 'let go: the chicken shoots the target again');
  },
  'right stick on the canvas: a finger tap in the bottom-right corner turns what the Force holds, with the gun stick wired too (S387)': () => {
    const node = { position: { x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); } }, scaling: { setAll() {} }, parent: null };
    let turns = 0, puts = 0, t = 0;
    const force = createForce({ player: { position: { x: 0, z: 0 }, rotation: { y: 0 } }, walker: { stop() {} }, find: () => null,
      pickFloor: () => null, rules: { lift: () => ({ node, from: { x: 0, z: 0 } }), put: () => (puts++, true), done() {}, refuse() {},
        rotate: () => { turns++; } } });
    const target = { listeners: {}, addEventListener(t, fn) { (this.listeners[t] ??= []).push(fn); }, removeEventListener() {},
      clientWidth: 1194, clientHeight: 834, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1194, height: 834 }) };
    const ui = document.createElement('div');
    const stick = createForceStick(force, { view, now: () => t });
    const guns = createGunStick({ hold() {}, release() {} }, { view, ready: () => false, from: () => ({ x: 0, z: 0 }) });
    attachStick(target, ui, stick, RIGHT);
    attachStick(target, ui, guns, RIGHT);
    const ev = (x, y) => ({ clientX: x, clientY: y, pointerId: 9, stopImmediatePropagation() {} });
    force.begin({ node });
    fire(target, 'pointerdown', ev(1000, 760));
    t += 120;
    fire(target, 'pointermove', ev(1003, 758)); // (a real finger wobbles a little)
    fire(target, 'pointerup', ev(1003, 758));
    assert.equal(turns, 1, 'the tap turned it');
    assert.equal(puts, 0, 'and did not put it down');
    assert.equal(force.active, true);
    fire(target, 'pointerdown', ev(1000, 760));
    t += 150;
    fire(target, 'pointermove', ev(1000 + RIGHT.slop - 4, 760)); // (a quick tap that slid further than the dead spot)
    for (let i = 0; i < 9; i++) force.update(16);
    fire(target, 'pointerup', ev(1000 + RIGHT.slop - 4, 760));
    assert.equal(turns, 2, 'a quick tap that slid a little still turns it');
    assert.equal(puts, 0, 'and still does not put it down');
  },
});
