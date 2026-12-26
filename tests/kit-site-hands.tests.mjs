// Tests his hands in the station (src/kit/site/hands.js, src/kit/site/hand-tools.js, S468, S710): the small button lights the jetpack while
// The board's buttons: src/kit/site/board-tray.js, src/kit/site/board-folders.js and src/kit/controls/drag-button.js.
// held, or boosts what he drives, and the left thumbstick only walks him; the tool on the main button says what the right thumbstick does:
// the scanner, or his blaster, which hits an enemy (there are no practice targets, S601), a shot for a tap and more while held.
// The zoom is kept apart on foot, in a vehicle and in the ship, and in the ship the zoom strip sets its height (S471, S472).
// The Force's rules are wrapped for undo (src/kit/site/move-undo.js): what he moves while building can be set back.
import { run, assert, enter } from './helpers/site-world.mjs';
import { BLASTER, createHands } from '../src/kit/site/hands.js';
import { GUN } from '../src/kit/jeep-gun.js';
import { stepOpacity, toolOf } from '../src/kit/controls/areas.js';
import { openBoard } from '../src/core/board.js';
import { createBackpackStick } from '../src/kit/controls/stick.js';
import { areaOf } from '../src/kit/controls/areas.js';
import { wheelLayout } from '../src/kit/controls/main-button.js';

const steps = (place, n) => { for (let i = 0; i < n; i++) place.update(16); };

const { looseOf, homeOf } = await import('../src/core/home.js');
const { TUNING } = await import('../src/kit/site/tuning.js');

run({
  'the small button lights the jetpack while held; the left stick pushed all the way only walks (S468)': () => {
    const { s, place, scene } = enter();
    scene.activeCamera = { getTarget: () => ({ x: 0, y: 0, z: 0 }), position: { x: 0, y: 500, z: -500 } }; // (a camera behind him)
    s.hands.jet.down();
    steps(place, 20);
    assert.ok(s.walker.jetting, 'lit while held');
    assert.ok(s.player.position.y > 5, 'up he goes');
    s.hands.jet.up();
    steps(place, 200);
    assert.equal(s.walker.jetting, false);
    s.stick.down(0, 0);
    s.stick.move(300, 0);
    steps(place, 10);
    assert.equal(s.walker.jetting, false, 'a full push walks him, it never lights the jetpack');
    s.stick.up();
  },
  'with the blaster in his hand the right stick is it: it fires at an enemy and hits it; the scanner comes back (S466)': () => {
    const { s, save, place } = enter();
    assert.ok(s.scannerStick.ready(), 'probe at first: the scanner takes the right stick');
    s.hands.pick('main', 'blaster');
    assert.equal(toolOf(save), 'blaster');
    assert.equal(s.scannerStick.ready(), false, 'not the scanner now');
    assert.ok(s.hands.gunStick.ready(), 'the blaster');
    let hits = 0;
    const enemy = { x: s.player.position.x, z: s.player.position.z + 200, r: 22, kind: 'zombie', hit: () => { hits++; } };
    s.enemies = () => [enemy];
    for (let i = 0; i < 400 && !hits; i++) {
      s.hands.gun.hold({ x: enemy.x, z: enemy.z });
      place.update(16);
    }
    assert.ok(hits > 0, 'it hit the enemy');
    s.hands.gun.release();
    s.hands.pick('main', 'scanner');
    assert.ok(s.scannerStick.ready());
  },
  'a favourite goes on the main button without changing the favourite: the right stick is the tool’s that is there (S710)': () => {
    const { s, save, place } = enter();
    s.hands.swap('one');
    steps(place, 2);
    assert.ok(s.hands.gunStick.ready() && !s.scannerStick.ready() && s.player.gunMode, 'the blaster');
    s.hands.swap('two');
    steps(place, 2);
    assert.ok(!s.scannerStick.ready() && s.hands.gunStick.ready() && !s.player.gunMode, 'digging: neither scans nor shoots');
    s.hands.pick('main', 'scanner');
    assert.ok(s.scannerStick.ready() && toolOf(save) === 'scanner', 'back to scanner');
  },
  'a tap on the main button fires one shot the way he faces, and held it goes on firing (S710)': () => {
    const { s, place } = enter(), stick = s.hands.gunStick, { gun } = s.hands;
    s.hands.pick('main', 'blaster');
    s.player.rotation.y = Math.PI / 2;
    let shots = 0;
    const seen = new Set();
    const count = n => { for (let i = 0; i < n; i++) { place.update(16); gun.rounds.forEach(r => seen.add(r)); shots = seen.size; } };
    stick.down(0, 0);
    count(2);
    stick.up();
    count(150);
    assert.equal(shots, 1, 'one tap, one shot');
    const [round] = seen;
    assert.ok(round.vx > 0 && Math.abs(round.vz) < Math.abs(round.vx) * 0.2, 'the way he faces');
    assert.equal(gun.firing, false);
    stick.down(0, 0);
    count(150);
    stick.up();
    assert.ok(shots > 3, `held: over and over (${shots})`);
  },
  'in the UTV the small button boosts it, and on foot it is the jetpack (S710)': () => {
    const { s, tap, place } = enter();
    assert.ok(s.hands.jet.shown());
    tap(s.jeepKit.jeep);
    assert.ok(s.jeepKit.driving && s.hands.jet.shown());
    s.hands.jet.down();
    steps(place, 2);
    assert.ok(s.jeepKit.drive.boosting && !s.walker.jetting);
    s.hands.jet.up();
  },
  'the top-down zoom is build mode: the scanner goes on the main button, fence and dig are the choices; zoomed out of it, back as before': () => {
    const { s, save, place } = enter();
    steps(place, 2);
    s.hands.pick('main', 'blaster');
    s.hands.view(0);
    steps(place, 2);
    assert.ok(s.building());
    assert.equal(toolOf(save), 'scanner', 'the scanner on the main button');
    assert.deepEqual(['three', 'four', 'one', 'two', 'undo'].map(slot => s.hands.icon(slot)), ['fence', 'dig', '', '', 'undo']);
    s.hands.press('three');
    steps(place, 2);
    assert.equal(toolOf(save), 'fence');
    s.hands.press('four');
    assert.equal(toolOf(save), 'dig', 'from one to the other without leaving');
    s.hands.press('four');
    assert.equal(toolOf(save), 'scanner', 'tapped again: put away');
    s.hands.press('three');
    s.hands.view(1);
    steps(place, 2);
    assert.ok(!s.building());
    assert.equal(toolOf(save), 'blaster', 'what he held before');
    assert.notEqual(s.hands.icon('one'), 'fence');
  },
  'in build mode a tap on anything the Force lifts turns him to it and takes it at once, whatever is in his hand': () => {
    const { s, tap, place } = enter(), jeep = s.jeepKit.jeep;
    steps(place, 2);
    s.hands.view(0);
    steps(place, 2);
    s.hands.press('three'); // (the fence in hand)
    steps(place, 2);
    tap(jeep);
    assert.ok(s.force.active && s.player.forceTarget === jeep, 'held');
    assert.ok(!s.jeepKit.driving, 'not got into');
    const want = Math.atan2(jeep.position.x - s.player.position.x, jeep.position.z - s.player.position.z);
    assert.ok(Math.abs(s.player.rotation.y - want) < 0.01, 'turned to it');
  },
  'he carries nothing: what the Force had when the game shut is set down; in build mode the button is the scanner, never the blaster': () => {
    const { s, save, place } = enter();
    steps(place, 2);
    save.hands = { item: 'log', count: 5 }; // (what a reload while the Force held it leaves)
    steps(place, 2);
    assert.ok(!save.hands, 'set down outside build mode too');
    save.hands = { item: 'log', count: 5 };
    s.hands.view(0);
    steps(place, 3);
    assert.ok(!save.hands, 'set down');
    assert.equal(s.hands.mainStick(), s.scannerStick);
  },
  'a fence or digging tool does not by itself make it build mode; a board emblem goes there (build)': () => {
    const { s, save, place } = enter();
    steps(place, 2);
    s.hands.pick('main', 'fence');
    steps(place, 2);
    assert.ok(!s.building(), 'the view is the zoom’s alone');
    s.hands.build('dig');
    steps(place, 2);
    assert.ok(s.building() && toolOf(save) === 'dig');
  },
  'only the jetpack button takes him up into build mode: a pinch out, however far, never does, and a pinch up there leaves him up': () => {
    const { s, place } = enter(), pinch = scale => s.actions.handle({ type: 'pinch', scale });
    steps(place, 2);
    for (let i = 0; i < 12; i++) pinch(0.7);
    steps(place, 200);
    assert.ok(!s.building() && !s.walker.lofty, 'on the ground');
    s.hands.view(0);
    steps(place, 2);
    pinch(1.2);
    steps(place, 2);
    assert.ok(s.building() && s.walker.lofty, 'still up');
  },
  'in build mode, and while the Force holds a thing, the main button is the scanner: its emblem and what a press does': () => {
    const { s, place } = enter();
    steps(place, 2);
    assert.equal(s.hands.icon('main'), 'blaster');
    assert.ok(s.hands.mainStick() !== s.scannerStick, 'it shoots');
    s.hands.view(0);
    steps(place, 3);
    assert.equal(s.hands.icon('main'), 'scanner');
    assert.ok(s.hands.mainStick() === s.scannerStick, 'a press snaps');
    s.hands.press('four');
    steps(place, 2);
    assert.equal(s.hands.icon('main'), 'dig');
    assert.ok(s.hands.mainStick() !== s.scannerStick, 'digging');
    s.hands.press('four');
    s.hands.view(1);
    steps(place, 3);
    Object.defineProperty(s.force, 'active', { get: () => true, configurable: true });
    assert.equal(s.hands.icon('main'), 'scanner', 'holding, out of build mode too');
    assert.ok(s.hands.mainStick() === s.scannerStick, 'a press sets it down');
  },
  'in build mode the left wheel is the fence and digging, in place of the strafe slider; the tool in hand has its choices on the right': () => {
    const { s, place } = enter();
    steps(place, 2);
    s.hands.view(0);
    steps(place, 3);
    assert.ok(!s.hands.strafe.shown(), 'no strafe slider');
    s.hands.press('three');
    steps(place, 2);
    assert.deepEqual(['one', 'two', 'undo'].map(slot => s.hands.icon(slot)), ['fenceType', 'check', 'undo']);
    s.hands.press('two');
    assert.deepEqual(['one', 'two'].map(slot => s.hands.icon(slot)), ['', ''], 'the check puts it away');
  },
  'in build mode the laser shows only while the main button is pressed, turning with him, and a moment after a miss': () => {
    const { s, place, scene } = enter();
    scene.activeCamera = { getTarget: () => ({ x: 0, y: 0, z: 0 }), position: { x: 0, y: 500, z: -500 } };
    steps(place, 2);
    s.hands.view(0);
    steps(place, 3);
    assert.ok(!s.player.pointing && !s.player.scanPoint, 'nothing pressed: no laser');
    s.player.position.set(0, 0, 0);
    s.player.rotation.y = Math.PI; // (toward open floor)
    s.scannerStick.down(0, 0);
    steps(place, 2);
    assert.ok(s.player.pointing && s.player.scanPoint && s.player.steering && !s.force.active, 'on while pressed, nothing lifted yet');
    const walked = [];
    s.walker.goTo = p => walked.push(p);
    s.stick.down(0, 0);
    s.stick.move(40, 0);
    steps(place, 2);
    assert.equal(walked.length, 0, 'the stick picks, it does not walk him');
    s.stick.up();
    s.scannerStick.up();
    steps(place, 60);
    assert.ok(s.force.active || (!s.player.pointing && !s.player.scanPoint), 'let go: it takes what it was on, or the laser goes');
  },
  'while the Force holds a thing the left stick moves it and he follows; stopped, it goes on without him': () => {
    const { s, place, scene } = enter();
    scene.activeCamera = { getTarget: () => ({ x: 0, y: 0, z: 0 }), position: { x: 0, y: 500, z: -500 } };
    steps(place, 2);
    const steered = [], walked = [];
    Object.assign(s.force, { steer: v => steered.push(v) });
    Object.defineProperty(s.force, 'active', { get: () => true, configurable: true });
    s.walker.goTo = p => walked.push(p);
    s.stick.down(0, 0);
    s.stick.move(40, 0);
    assert.ok(steered.at(-1).x > 0.3 && Math.abs(steered.at(-1).z) < 1e-6, 'the thing goes the way pushed');
    assert.ok(walked.at(-1).x > s.player.position.x, 'and so does he');
    s.stick.up();
    assert.equal(steered.at(-1), null);
  },
  'the left stick alone steers: the blaster held, he turns where he walks and the shots go that way': () => {
    const { s, place, scene } = enter();
    scene.activeCamera = { getTarget: () => ({ x: 0, y: 0, z: 0 }), position: { x: 0, y: 500, z: -500 } };
    steps(place, 2);
    s.hands.pick('main', 'blaster');
    s.player.rotation.y = 0;
    s.hands.blasterStick.down(0, 0);
    s.stick.down(0, 0);
    s.stick.move(40, 0);
    steps(place, 60);
    assert.ok(Math.abs(s.player.rotation.y - Math.PI / 2) < 0.2, `turned to walk (${s.player.rotation.y.toFixed(2)})`);
    s.stick.up();
    s.hands.blasterStick.up();
  },
  'there are no practice targets anywhere (S601)': () => {
    const { s, scene } = enter();
    assert.equal(s.targets, undefined, 'no targets in the place');
    const all = [...(scene.transformNodes ?? []), ...(scene.meshes ?? []), ...(scene.nodes ?? [])];
    assert.equal(all.filter(n => n.kind === 'target').length, 0, 'none on the floor');
  },
  'his blaster’s rounds fly faster and are bigger than the jeep gun’s, and the gun makes his wrist device a gun (S473, S474)': () => {
    assert.ok(BLASTER.speed > GUN.speed && BLASTER.size > GUN.size);
    const { s, place } = enter();
    s.hands.pick('main', 'blaster');
    steps(place, 2);
    assert.equal(s.player.gunMode, true);
    s.hands.pick('main', 'scanner');
    steps(place, 2);
    assert.equal(s.player.gunMode, false);
  },
  'the zoom is kept apart on foot, in a vehicle and in the ship; in the ship the zoom strip is its height, and a pinch zooms (S471, S472)': () => {
    const { s, save, place } = enter();
    steps(place, 2);
    s.actions.handle({ type: 'pinch', scale: 2 });
    steps(place, 2);
    const foot = save.controls.zooms.foot;
    assert.ok(foot > 0, 'on foot kept');
    s.jeepKit.board();
    steps(place, 5);
    s.actions.handle({ type: 'pinch', scale: 0.5 });
    steps(place, 2);
    assert.ok(save.controls.zooms.vehicle > foot, 'the vehicle’s own');
    s.jeepKit.leave();
    steps(place, 5);
    assert.equal(save.controls.zooms.foot, foot, 'on foot again: its own back');
    s.climbInto(true);
    steps(place, 2);
    assert.ok(s.flight.height < 0.02, 'parked: the bar is at the bottom (S472)');
    s.flight.takeOff?.();
    s.flight.goTo({ x: 0, z: -300 });
    steps(place, 400);
    const low = s.flight.height;
    assert.ok(low > 0, 'flying: up it goes');
    s.actions.handle({ type: 'pinch', scale: 1.5, strip: true });
    steps(place, 400);
    assert.ok(s.flight.height > low, 'the strip raises the ship');
    assert.equal(save.controls.zooms.ship, undefined, 'and does not zoom');
    s.actions.handle({ type: 'pinch', scale: 1.5 });
    assert.ok(save.controls.zooms.ship > 0, 'a pinch zooms');
  },
  'the left wheel is always on the screen at its see-through level, and backpack toggles while undo equips and runs undo/redo': () => {
    const { s, save, place, ui } = enter();
    steps(place, 1);
    const leftWheel = () => ui.children.find(c => c.className === 'wheel wheel-left');
    assert.equal(leftWheel().style.opacity, '1', 'there from the start');
    stepOpacity(save, 'left'); // (two thirds)
    steps(place, 1);
    assert.equal(leftWheel().style.opacity, String(2 / 3));
    assert.equal(s.backpack.open, false);
    s.hands.swap('four');
    steps(place, 1);
    assert.equal(toolOf(save), 'backpack', 'backpack equips onto the right main button');
    s.hands.backpackStick.down(1000, 900);
    s.hands.backpackStick.up();
    assert.equal(s.backpack.open, true, 'tapping the big button opens the backpack rings');
    s.hands.backpackStick.down(1000, 900);
    s.hands.backpackStick.up();
    assert.equal(s.backpack.open, false, 'tapping again closes the backpack rings');
    s.hands.backpackStick.down(1000, 900);
    s.hands.backpackStick.up();
    assert.equal(s.backpack.open, true);
    let value = 0;
    s.hands.history.record({ undo: () => { value--; }, redo: () => { value++; } });
    s.hands.swap('three');
    steps(place, 1);
    assert.equal(s.backpack.open, false, 'switching away closes the backpack rings');
    assert.equal(toolOf(save), 'undo', 'undo swaps onto the right main button');
    assert.ok(s.hands.undoStick.ready() && !s.scannerStick.ready() && !s.hands.gunStick.ready());
    s.hands.undoStick.down(0, 0);
    s.hands.undoStick.up();
    assert.equal(value, -1, 'tap undoes');
    s.hands.undoStick.down(0, 0);
    s.hands.undoStick.move(30, 0);
    s.hands.undoStick.up();
    assert.equal(value, 0, 'slide right redoes');
    s.hands.undoStick.down(0, 0);
    s.hands.undoStick.move(-30, 0);
    s.hands.undoStick.up();
    assert.equal(value, -1, 'slide left undoes');
  },
  'backpack stick picks an occupied capsule ring after 1s hold, steers with {x, z}, and cancels if placement fails': () => {
    const events = [];
    let canPlace = true;
    const emptyRing = { kind: 'backpack-ring', ring: 0, occupied: false, position: { x: 0, z: 50 } };
    const capsuleRing = { kind: 'backpack-ring', ring: 1, occupied: true, position: { x: 50, z: 0 } };
    const stick = createBackpackStick({
      ready: () => true,
      rings: () => [emptyRing, capsuleRing],
      center: () => ({ x: 0, z: 0 }),
      view: () => ({ forward: { x: 0, z: 1 }, right: { x: 1, z: 0 } }),
      onFocus: r => events.push(`focus:${r ? r.ring : 'none'}`),
      onSelectEmpty: r => events.push(`empty:${r.ring}`),
      force: {
        begin: src => (events.push(`grab:${src.node.ring}`), true),
        steer: push => events.push(push ? `steer:${push.x > 0 ? 'R' : 'L'}` : 'steer:stop'),
        setDown: () => (events.push('setDown'), canPlace),
        cancel: () => events.push('cancel'),
      },
    });
    stick.down(0, 0);
    stick.move(0, -30); // (towards empty ring: highlights white, triggers onSelectEmpty after 1s)
    stick.update(1200);
    assert.equal(stick.grabbed, false, 'empty rings are never grabbed');
    stick.move(30, 0); // (towards occupied capsule ring)
    stick.update(16);
    assert.equal(stick.grabbed, true, 'grabbed immediately with no dwell timer');
    stick.move(35, 0);
    canPlace = false;
    stick.up();
    assert.deepEqual(events, ['focus:0', 'focus:none', 'empty:0', 'focus:1', 'grab:1', 'steer:R', 'focus:none', 'steer:stop', 'setDown', 'cancel']);
  },
  'up on his jetpack he is seen from behind, looking down on the pointer, and stays there till he is brought down': () => {
    const { s, save, place, follow } = enter(), cam = (follow ?? place.camera).camera, p = s.player.position, floor = p.y;
    s.hands.pick('main', 'blaster');
    steps(place, 2);
    const ring = s.loftMark.node; // (src/kit/site/loft-mark.js)
    assert.equal(ring.isEnabled(), false);
    s.hands.view(0);
    steps(place, 400);
    assert.ok(Math.abs(p.y - floor - TUNING.loft.first) < 1, `up there and staying (${p.y - floor})`);
    assert.ok(s.walker.jetting, 'on his jetpack, which does not run out');
    assert.ok(Math.abs(cam.beta - TUNING.loft.beta) < 0.01 && Math.abs(cam.radius - TUNING.loft.near) < 2, 'dipped down, as near him as on the ground');
    const far = Math.hypot(ring.position.x - p.x, ring.position.z - p.z);
    assert.ok(ring.isEnabled() && far > 300 && far < 500 && ring.position.y < floor + 5, 'the pointer is on the ground ahead');
    const eye = { y: cam.target.y + cam.radius * Math.cos(cam.beta), back: cam.radius * Math.sin(cam.beta) };
    const hits = eye.y - floor - (Math.hypot(ring.position.x - cam.target.x, ring.position.z - cam.target.z) + eye.back) / Math.tan(cam.beta);
    assert.ok(Math.abs(hits) < 3, `in the middle of the view (${hits})`);
    const was = p.y;
    s.actions.handle({ type: 'pinch', scale: 0.5 });
    steps(place, 200);
    assert.ok(Math.abs(p.y - was) < 1, 'a pinch does nothing up there');
    for (const high of TUNING.loft.high) {
      s.loftHigh = high;
      steps(place, 200);
      assert.ok(Math.abs(p.y - floor - high) < 1, 'as high as he is to be');
      assert.ok(Math.abs(cam.radius - TUNING.loft.near) < 2, 'and he stays as big');
      assert.equal(ring.scaling.x, 1, 'the pointer keeps its size on the ground, so it looks smaller from higher up');
    }
    s.hasFloor = pt => Math.hypot(pt.x - p.x, pt.z - p.z) < 120;
    steps(place, 2);
    assert.ok(Math.hypot(ring.position.x - p.x, ring.position.z - p.z) < 120, 'it stops at the edge of the ground');
    s.hasFloor = null;
    assert.equal(toolOf(save), 'scanner', 'he cannot shoot up there');
    s.hands.view(2);
    steps(place, 200);
    assert.ok(Math.abs(p.y - floor) < 1 && !s.walker.jetting && !ring.isEnabled(), 'down again');
    assert.equal(toolOf(save), 'blaster', 'with what he held before');
  },
  'up there he faces straight ahead and slides every way; a finger drawn sideways turns him and the view (src/kit/site/loft-way.js)': () => {
    const { s, place, follow } = enter(), cam = (follow ?? place.camera).camera, p = s.player.position;
    s.player.rotation.y = 0;
    s.hands.view(0);
    steps(place, 300);
    const facing = () => Math.abs(Math.atan2(Math.sin(s.player.rotation.y - s.loftWay.way), Math.cos(s.player.rotation.y - s.loftWay.way)));
    const view = cam.alpha;
    for (const [x, z] of [[100, 0], [-100, 0], [0, -100], [0, 100]]) {
      const from = { x: p.x, z: p.z };
      s.walker.goTo({ x: from.x + x, z: from.z + z });
      steps(place, 40);
      assert.ok((p.x - from.x) * x + (p.z - from.z) * z > 0, 'he goes that way');
      assert.ok(facing() < 1e-6 && Math.abs(cam.alpha - view) < 0.01, 'still facing ahead, the view steady');
      steps(place, 60);
    }
    assert.equal(s.loftWay.gesture({ type: 'dragStart', x: 100 }), true);
    s.loftWay.gesture({ type: 'drag', x: 200 });
    s.loftWay.gesture({ type: 'dragEnd', x: 200 });
    assert.ok(Math.abs(s.loftWay.way - 100 * TUNING.loft.drag) < 1e-9, 'turned to the right');
    steps(place, 200);
    assert.ok(facing() < 0.01 && Math.abs(cam.alpha + Math.PI / 2 + s.loftWay.way) < 0.02, 'he and the view with it');
    s.hands.view(2);
    steps(place, 100);
    assert.equal(s.loftWay.gesture({ type: 'dragStart', x: 100 }), false, 'on the ground a drag is not a turn');
  },
  'brought down off his jetpack he drops like a rock': () => {
    const { s, place } = enter(), p = s.player.position, floor = p.y;
    s.hands.view(0);
    steps(place, 200);
    s.hands.view(2);
    steps(place, 45); // (from 7 m, in under three quarters of a second)
    assert.ok(Math.abs(p.y - floor) < 1, `down (${p.y - floor})`);
  },
  'the jetpack button is how high he flies: held he goes up, held on he flips to always flying, a tap cuts the jets (src/kit/site/jet-button.js)': () => {
    const { s, place } = enter(), p = s.player.position, floor = p.y, { jet } = s.hands, L = TUNING.loft, at = () => p.y - floor;
    const press = (ms, after = 0) => { jet.down(); steps(place, Math.round(ms / 16)); jet.up(); steps(place, Math.round(after / 16)); };
    steps(place, 2);
    press(400);
    assert.ok(at() > 30 && !s.walker.lofty, 'let go early he is only up a little');
    steps(place, 80);
    assert.ok(at() < 1 && !s.building(), 'and falls');
    press(L.flipMs + 100, 600);
    assert.ok(s.walker.lofty && s.building() && s.loftMark.node.isEnabled(), 'held on: always flying, the pointer out');
    const first = at();
    assert.ok(first >= L.high[0] - 1 && first < 300, `where he let go (${first})`);
    press(800, 800);
    const second = at();
    assert.ok(second > first + 100, `held again, higher (${second})`);
    steps(place, 200);
    assert.ok(Math.abs(at() - second) < 1, 'and there he stays');
    press(5000, 300);
    assert.ok(Math.abs(at() - L.high[1]) < 1, 'never higher than the highest');
    press(64, 300);
    assert.ok(!s.walker.lofty && !s.walker.jetting && !s.building() && at() < L.high[1] - 60, 'a tap cuts the jets: he drops');
    press(64, 1000);
    assert.ok(at() < 1, 'to the ground, and a tap on the way changes nothing');
    press(L.flipMs + 1200, 600);
    press(64, 200);
    press(400, 600);
    assert.ok(s.walker.lofty && at() > L.high[0] - 1, `held as he falls, it catches him (${at()})`);
    press(64, 1000);
    assert.ok(at() < 1 && !s.walker.lofty, 'and down again');
    press(L.flipMs + 40, 600);
    press(64, 240);
    jet.down();
    steps(place, 100);
    assert.ok(at() > 60, 'the button held as he lands lifts him again');
    jet.up();
    steps(place, 60);
    if (s.walker.lofty) press(64, 1000);
    s.blockers.ceilingAt = () => floor + 120;
    press(2000, 32);
    assert.ok(!s.walker.lofty && !s.building(), 'under a roof he never flips');
  },
  'lifting off, the view glides over him and he shoots at its middle until he lands; the pointer is out only when locked (src/kit/site/loft-mark.js)': () => {
    const { s, place } = enter(), p = s.player.position, floor = p.y, { jet, gun, blasterStick } = s.hands, L = TUNING.loft, ring = s.loftMark.node;
    s.zoomMode = 2;
    steps(place, 2);
    s.hands.pick('main', 'blaster');
    assert.ok(!s.aloft() && !s.aimPoint() && !ring.isEnabled(), 'on the ground there is no pointer');
    jet.down();
    steps(place, 3);
    assert.ok(s.aloft() && s.aimPoint() && !ring.isEnabled() && !s.building(), 'at once: no pointer, and not build mode yet');
    steps(place, 40);
    blasterStick.down(1000, 900);
    steps(place, Math.round((L.flipMs + 100) / 16));
    assert.ok(gun.rounds.length && !s.walker.lofty && !s.building(), 'he shoots, and it does not lock');
    const round = gun.rounds.at(-1), at = round.mesh.position, to = round.spot, drop = at.y;
    assert.ok(Math.hypot(to.x - s.aimPoint().x, to.z - s.aimPoint().z) < 60 && round.vy < 0, 'down at the pointer');
    steps(place, 2);
    assert.ok(at.y < drop, 'it comes down');
    const top = () => p.y - floor;
    steps(place, 150);
    assert.ok(s.walker.jetting && top() > 240 && top() < 263 && !s.walker.lofty, `held and shooting, his jets hold him at their top (${top()})`);
    blasterStick.up();
    jet.up();
    steps(place, 6);
    assert.ok(p.y > floor + 1 && s.aimPoint() && s.hands.icon('main') === 'blaster', 'falling, he still aims down');
    steps(place, 200);
    assert.ok(p.y - floor < 1 && !s.aloft() && !s.aimPoint(), 'landed, straight ahead again');
    jet.down();
    steps(place, Math.round((L.flipMs + 100) / 16));
    assert.ok(s.walker.lofty && s.building() && ring.isEnabled() && s.hands.icon('main') === 'scanner', 'held on without shooting: locked, build mode');
    jet.up();
    steps(place, 20);
    jet.down(); steps(place, 2); jet.up();
    steps(place, 4);
    assert.ok(!s.building() && !ring.isEnabled() && s.aimPoint() && s.hands.icon('main') === 'blaster', 'a tap: out of build mode, he can shoot as he falls');
  },
  'the view goes up with him and comes back as one smooth motion, at every height and through the lock (src/kit/camera-glide.js)': () => {
    const { s, place, follow } = enter(), cam = (follow ?? place.camera).camera, { jet } = s.hands, eyes = [], L = TUNING.loft;
    const film = n => { for (let i = 0; i < n; i++) { steps(place, 1); eyes.push([cam.beta, cam.radius]); } };
    s.zoomMode = 2;
    steps(place, 300);
    const from = [cam.beta, cam.radius];
    jet.down();
    film(8);
    assert.ok(cam.beta < from[0], 'it starts as he lifts off');
    film(Math.round(L.flipMs / 16) + 20);
    assert.ok(s.walker.lofty && Math.abs(cam.beta - L.beta) < 0.01, 'over him, and locked');
    jet.up();
    film(20);
    jet.down(); film(2); jet.up();
    film(250);
    assert.ok(Math.abs(cam.beta - from[0]) < 0.01 && Math.abs(cam.radius - from[1]) < 2, 'back where it was');
    for (const [k, trip] of [[0, from[0] - L.beta], [1, from[1] - L.near]]) {
      const pace = eyes.slice(1).map((e, i) => e[k] - eyes[i][k]), jolt = Math.max(...pace.slice(1).map((v, i) => Math.abs(v - pace[i])));
      assert.ok(jolt < Math.abs(trip) * 0.007, `no jolt from one frame to the next (${k}: ${jolt})`);
    }
  },
  'the button held, he climbs without a stop or a leap, also as he locks, and the pointer grows out (src/kit/walker.js)': () => {
    const { s, place } = enter(), p = s.player.position, { jet } = s.hands, L = TUNING.loft, ring = s.loftMark.node, ys = [];
    steps(place, 2);
    const film = n => { for (let i = 0; i < n; i++) { steps(place, 1); ys.push(p.y); } };
    jet.down();
    film(Math.ceil(L.flipMs / 16) + 1);
    assert.ok(s.walker.lofty && ring.isEnabled() && ring.scaling.x < 0.5, 'locked, the pointer still small');
    film(60);
    assert.equal(ring.scaling.x, 1);
    jet.up();
    film(100);
    const pace = ys.slice(1).map((y, i) => y - ys[i]), held = pace.slice(12, -110);
    assert.ok(Math.min(...held) > 1.5, `never stopping (${Math.min(...held)})`);
    const jolt = Math.max(...pace.slice(1).map((v, i) => Math.abs(v - pace[i])));
    assert.ok(jolt < 0.8, `no sudden change of speed (${jolt})`);
    assert.ok(Math.abs(pace.at(-1)) < 0.05, 'let go, he comes to rest');
  },
  'under a roof there is no room to go up: he stays on the ground, out of build mode': () => {
    const { s, place } = enter(), floor = s.player.position.y;
    s.blockers.ceilingAt = () => floor + 120;
    s.hands.view(0);
    steps(place, 60);
    assert.ok(s.player.position.y - floor < 1 && !s.building());
  },
  'backpack stick highlights the aimed ring mesh white (not overwriting pad.ring with its index)': () => {
    const { s, place, scene } = enter();
    scene.activeCamera = { getTarget: () => ({ x: 0, y: 0, z: 0 }), position: { x: 0, y: 500, z: -500 } };
    s.hands.swap('four');
    s.hands.backpackStick.down(1000, 900);
    s.hands.backpackStick.up();
    steps(place, 1);
    const rings = s.backpack.nodes();
    assert.ok(rings.every(r => r.ring && r.ring.material), 'pad.ring stays the torus mesh');
    assert.equal(rings[0].ring.material.emissiveColor.r, 0.45, 'starts grey');
    s.hands.backpackStick.down(1000, 900);
    s.hands.backpackStick.move(950, 900);
    assert.equal(rings.filter(r => r.ring.material.emissiveColor.r === 1).length, 1, 'aimed ring turns white');
    s.hands.backpackStick.up();
    assert.ok(rings.every(r => r.ring.material.emissiveColor.r === 0.45), 'release returns all rings to grey');
  },
  'backpack stick uses 1:1 remote grip (force.reach + force.reachMove) when anchor is available': () => {
    const events = [];
    const capsuleRing = { kind: 'backpack-ring', ring: 1, occupied: true, position: { x: 50, z: 0 } };
    const stick = createBackpackStick({
      ready: () => true,
      rings: () => [capsuleRing],
      center: () => ({ x: 0, z: 0 }),
      view: () => ({ forward: { x: 0, z: 1 }, right: { x: 1, z: 0 } }),
      anchor: () => ({ x: 200, y: 300 }),
      force: {
        begin: () => (events.push('begin'), true),
        reach: (x, y, ax, ay) => events.push(`reach:${x},${y}->${ax},${ay}`),
        reachMove: (x, y) => events.push(`move:${x},${y}`),
        steer: p => { if (p) events.push('steer'); },
        setDown: () => (events.push('setDown'), true),
      },
    });
    stick.down(100, 100);
    stick.move(130, 100);
    stick.update(1000);
    stick.move(160, 120);
    stick.up();
    assert.deepEqual(events, ['begin', 'reach:130,100->200,300', 'move:160,120', 'setDown']);
  },
  'capsulizing vehicles removes them from the station and stores board-ready positions so opening the new capsule spawns them on the board': () => {
    const { s, save, place } = enter();
    steps(place, 2);
    assert.ok(!s.jeepKit.park.absent && s.cruiser.node.isEnabled(), 'vehicles start on the station');
    s.onCapSelect(s.jeepKit.jeep, 'jeep');
    s.onCapSelect(s.cruiser.node, 'cruiser');
    assert.equal(s.hands.capsulize(), true, 'packed into a new capsule');
    steps(place, 2);
    assert.equal(s.station.jeep, undefined, 'jeep removed from station');
    assert.equal(s.station.cruiser, undefined, 'cruiser removed from station');
    assert.equal(s.jeepKit.park.absent, true, 'jeep hidden until capsule opens');
    assert.equal(s.cruiser.node.isEnabled(), false, 'cruiser hidden until capsule opens');
    const cap = s.station.floor.loose.find(c => c.item === 'capsule');
    assert.ok(cap && cap.emblem === 'wheel', 'new wheel capsule created');
    assert.equal(cap.holds.vehicles.jeep.at, 'floor', 'jeep record has at: floor');
    assert.ok(cap.holds.vehicles.jeep.z < -50, 'jeep placed out on the board (-z)');
    assert.ok(cap.holds.vehicles.cruiser.at && cap.holds.vehicles.cruiser.at.z < -50, 'cruiser record has at on the board (-z)');
    s.station.pod = cap;
    openBoard(save, s.station, { x: 0, z: -200 });
    assert.equal(s.station.jeep.at, 'floor', 'opened jeep stands on board floor');
    assert.ok(s.station.jeep.z < -250, 'opened jeep is past origin on the board');
    assert.ok(s.station.cruiser.at.z < -250, 'opened cruiser is past origin on the board');
  },
  'blaster ramps up, overheats for 1s, and drives the crosshair visibility, recoil climb and capsule flash': () => {
    const { s, place, follow, save, ui, scene, game } = enter();
    const cam = follow ?? place.camera;
    s.hands.pick('main', 'blaster');
    steps(place, 2);
    assert.equal(s.hands.crosshair.visible, false, 'hidden when zoomed out and not firing');
    cam.zoom(4); // zoom into TPS close-in view
    steps(place, 60);
    assert.equal(s.hands.crosshair.visible, true, 'visible when zoomed in');
    s.hands.gun.hold({ x: s.player.position.x, z: s.player.position.z + 300 });
    for (let i = 0; i < 320 && !s.hands.gun.overheated; i++) place.update(16);
    assert.equal(s.hands.gun.overheated, true, 'blaster reaches 100% overheat');
    assert.equal(s.player.gunOverheated, true);
    assert.equal(s.player.gunAiming, true, 'keeps wrist gun out while venting 1s overheat');
    assert.equal(s.hands.crosshair.color, '#ff3b30', 'crosshair turns red on overheat');
    assert.ok(s.hands.crosshair.recoil >= 0, 'crosshair tracks recoil');
    s.hands.gun.release();
    steps(place, 70);
    assert.equal(s.hands.gun.overheated, false, 'overheat clears after 1s');
    cam.zoom(0.2); // zoom back out
    steps(place, 40);
    assert.equal(s.hands.crosshair.visible, false, 'hidden again when zoomed out and idle');
    const c = { clientWidth: 100, clientHeight: 100, getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
      l: {}, addEventListener(t, f) { (this.l[t] ??= []).push(f); }, removeEventListener() {} };
    const h = createHands(scene, s, game, { canvas: c, ui, follow: cam });
    h.wire(() => h.blasterStick, () => s.stick);
    const lay = wheelLayout(areaOf(save, 'right'), 100, 100), a = 145 * Math.PI / 180;
    const cx = lay.x + Math.cos(a) * 115 * lay.k, cy = lay.y - Math.sin(a) * 115 * lay.k;
    for (const f of c.l.pointerdown) f({ pointerId: 9, clientX: cx, clientY: cy, stopImmediatePropagation() {} });
    for (const f of c.l.pointerup) f({ pointerId: 9, clientX: cx, clientY: cy, stopImmediatePropagation() {} });
    h.update(16);
    assert.equal(s.player.gunColor, 'orange', 'capsule shot tints wrist gun orange');
    assert.equal(h.crosshair.visible, true, 'crosshair shows while firing capsule gun');
    assert.equal(h.crosshair.color, '#ff8c1a', 'crosshair flashes orange on capsule shot');
    window.removeEventListener ??= () => {};
    h.dispose();
  },
  'left-wheel strafe button toggles aimer strafe mode so left stick strafes without turning him': () => {
    const { s, place, scene } = enter();
    scene.activeCamera = { getTarget: () => ({ x: 0, y: 0, z: 0 }), position: { x: 0, y: 500, z: -500 } };
    s.player.rotation.y = 0;
    assert.equal(s.hands.strafeMode, false);
    s.hands.toggleStrafe();
    steps(place, 2);
    assert.equal(s.hands.strafeMode, true);
    assert.equal(s.player.strafeMode, true);
    assert.equal(s.player.gunAiming, true, 'aimer mode keeps wrist blaster up');
    assert.equal(s.hands.crosshair.visible, true, 'aimer mode shows crosshair');
    const startX = s.player.position.x;
    s.stick.down(0, 0);
    s.stick.move(40, 0); // push right -> strafe right
    steps(place, 20);
    s.stick.up();
    assert.ok(s.player.position.x > startX + 10, 'left stick strafes right');
    assert.equal(s.player.rotation.y, 0, 'keeps facing forward while strafing');
    s.hands.toggleStrafe();
    steps(place, 2);
    assert.equal(s.player.strafeMode, false, 'toggling off restores normal walk/turn');
    s.stick.down(0, 0);
    s.stick.move(40, 0);
    steps(place, 20);
    s.stick.up();
    assert.ok(s.player.rotation.y > 0.2, 'normal mode turns toward stick direction');
  },
  'holding a capsule shuts the backpack when dragged away and reopens it when brought near': () => {
    const { s, place, byKind, moveTo } = enter();
    s.station.floor.loose.push({ item: 'capsule', count: 1, single: true, x: s.player.position.x + 40, z: s.player.position.z,
      holds: { kind: 'item', item: 'log', count: 1 } });
    s.cargo.refresh();
    s.backpack.show();
    assert.equal(s.backpack.open, true, 'starts open');
    const cap = byKind('loose-item').find(n => n.loose != null);
    assert.ok(cap, 'capsule node exists');
    assert.equal(s.force.begin({ node: cap, kind: 'loose-item' }), true);
    moveTo(s.player.forceTarget, s.player.position.x + 300, s.player.position.z);
    steps(place, 30);
    assert.equal(s.backpack.open, false, 'shuts when container is moved away');
    moveTo(s.player.forceTarget, s.player.position.x + 30, s.player.position.z);
    steps(place, 30);
    assert.equal(s.backpack.open, true, 'reopens when container is brought back near');
    s.force.cancel();
  },
  'in build mode the Force takes what was never scanned; holding, the right ring is rotate, check and undo, and undo takes a move back': () => {
    const { s, save, tap, place } = enter(), jeep = s.jeepKit.jeep;
    steps(place, 2);
    s.hands.view(0);
    steps(place, 2);
    save.known = [];
    const at = () => [jeep.position.x, jeep.position.z], was = at(), turn = jeep.rotation.y;
    tap(jeep);
    assert.ok(s.force.active, 'no scan needed');
    steps(place, 2);
    assert.deepEqual(['one', 'two', 'undo'].map(slot => s.hands.icon(slot)), ['rotate-right', 'check', 'undo']);
    s.hands.press('one');
    assert.ok(Math.abs(jeep.rotation.y - turn) > 1, 'turned');
    s.hands.press('undo');
    assert.ok(!s.force.active, 'put back');
    steps(place, 200); // (it rolls back onto its square)
    s.scannerStick.take(jeep); // (a second tap at once would count as a double tap)
    steps(place, 2);
    s.force.steer({ x: -1, z: 0 }); // (out off its square, where it keeps its turn)
    steps(place, 90); // (well clear of its square)
    s.force.steer(null);
    s.hands.press('one');
    s.hands.press('two');
    assert.ok(!s.force.active && Math.abs(jeep.rotation.y - turn) > 1, 'set down turned');
    s.hands.press('undo');
    assert.ok(Math.abs(jeep.rotation.y - turn) < 0.01, `undone: turned as it was (${jeep.rotation.y})`);
    assert.ok(Math.hypot(at()[0] - was[0], at()[1] - was[1]) < 2, 'where it was');
  },
  'building on the board, floating buttons pick things on the board: the picked move together and one undo puts all back': () => {
    const { s, save, place, scene } = enter(), floor = looseOf(homeOf(save));
    Object.defineProperty(scene, 'transformNodes', { get: () => scene.nodes, configurable: true }); // (as Babylon names them)
    floor.push({ item: 'log', count: 1, single: true, x: -150, z: -300 }, { item: 'rock', count: 1, single: true, x: -60, z: -300 },
      { item: 'egg', count: 3, x: 60, z: -300 });
    s.cargo.refresh();
    s.onBoard = () => true;
    steps(place, 2);
    s.hands.view(0);
    steps(place, 3);
    const thing = item => s.cargo.nodes().find(n => n.kind === 'loose-item' && n.item === item);
    const spots = () => ['log', 'rock'].map(item => floor.find(c => c.item === item)).map(c => `${c.x},${c.z}`);
    const was = spots(), log = thing('log'), rock = thing('rock');
    assert.ok(s.tray.items().some(e => e.node === log) && s.tray.items().some(e => e.node === rock), 'a button for each');
    const names = s.tray.items().map(e => e.name);
    assert.ok(names.includes('box') && !names.includes('egg'), `a box is one button, not what is in it: ${names}`);
    s.tray.toggle(log);
    assert.ok(s.force.active, 'the first picked is lifted');
    s.tray.toggle(rock);
    assert.equal(s.tray.size, 2);
    steps(place, 2);
    assert.equal(s.hands.icon('one'), '', 'a group does not turn');
    s.force.steer({ x: 0, z: -1 });
    steps(place, 30);
    s.force.steer(null);
    steps(place, 30);
    assert.ok(rock.position.z < -310 && rock.position.y > 0, `the rock floats along (${rock.position.z})`);
    s.hands.press('two');
    steps(place, 2);
    const moved = spots().map((at, i) => at.split(',')[1] - was[i].split(',')[1]);
    assert.ok(moved[0] < -10 && Math.abs(moved[0] - moved[1]) <= 1, `both moved the same way: ${moved}`);
    assert.equal(s.tray.size, 0);
    s.hands.press('undo');
    steps(place, 2);
    assert.deepEqual(spots(), was, 'one undo, both back');
    const own = s.scannerStick.things;
    s.scannerStick.things = () => [...own().filter(n => !/chicken|hen/.test(n.kind)), ...Array.from({ length: 12 }, (_, i) =>
      ({ kind: 'chicken', uniqueId: 9000 + i, position: { x: 0, y: 0, z: 0 } }))];
    assert.deepEqual(s.tray.items().filter(e => e.name === 'chicken').map(e => e.nodes.length), [5, 5, 2], 'chickens five to a folder');
    const top = name => s.tray.items().find(e => e.name === name);
    const packs = () => s.tray.items().filter(e => e.name === 'chicken');
    s.tray.drop(top('log'), top('rock'));
    const pair = () => s.tray.items().find(e => e.folder && e.members.some(m => m.name === 'rock'));
    assert.equal(pair().kids.length, 2, 'one dragged onto another: a folder');
    s.tray.drop(packs()[0], pair());
    assert.equal(pair().kids.length, 3);
    assert.ok(pair().kids.some(k => k.folder && k.nodes.length === 5), 'a folder in a folder');
    assert.equal(packs().filter(e => e.folder !== pair().folder).length, 2);
    s.tray.tap(pair());
    assert.equal(s.tray.size, 7, 'a tap on a folder picks all in it, however deep');
    s.tray.tap(pair());
    assert.equal(s.tray.size, 0, 'again: all put back');
    s.tray.drop(pair().kids.find(k => k.folder), null, false);
    assert.equal(pair().kids.length, 2, 'dragged out: up a level');
    s.tray.drop(pair().kids.find(k => k.name === 'log'), null, false);
    assert.equal(pair(), undefined, 'a folder of one is no folder');
  },
});
