// Tests his hands in the station (src/kit/site/hands.js, src/kit/site/hand-tools.js, S468, S710): the small button lights the jetpack while
// The board's buttons: src/kit/site/board-tray.js, src/kit/site/board-folders.js and src/kit/controls/drag-button.js.
// held, or boosts what he drives, and the left thumbstick only walks him; the tool on the main button says what the right thumbstick does:
// the scanner, or his blaster, which hits an enemy (there are no practice targets, S601), a shot for a tap and more while held.
// The zoom is kept apart on foot, in a vehicle and in the ship, and in the ship the zoom strip sets its height (S471, S472).
// The Force's rules are wrapped for undo (src/kit/site/move-undo.js): what he moves while building can be set back.
import { run, assert, enter, newSave } from './helpers/site-world.mjs';
import { BLASTER, createHands } from '../src/kit/site/hands.js';
import { GUN } from '../src/kit/jeep-gun.js';
import { stepOpacity, toolOf, setFlyHigh } from '../src/kit/controls/areas.js';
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
    s.hands.zoom.select(0);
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
    s.hands.zoom.select(1);
    steps(place, 2);
    assert.ok(!s.building());
    assert.equal(toolOf(save), 'blaster', 'what he held before');
    assert.notEqual(s.hands.icon('one'), 'fence');
  },
  'in build mode a tap on anything the Force lifts turns him to it and takes it at once, whatever is in his hand': () => {
    const { s, tap, place } = enter(), jeep = s.jeepKit.jeep;
    steps(place, 2);
    s.hands.zoom.select(0);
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
    s.hands.zoom.select(0);
    steps(place, 3);
    assert.ok(!save.hands, 'set down');
    assert.equal(s.hands.mainStick() === s.aim.stick, true);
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
  'only the zoom button takes him up into build mode: a pinch out, however far, never does, and a pinch up there leaves him up': () => {
    const { s, place } = enter(), pinch = scale => s.actions.handle({ type: 'pinch', scale });
    steps(place, 2);
    for (let i = 0; i < 12; i++) pinch(0.7);
    steps(place, 200);
    assert.ok(!s.building() && !s.walker.lofty, 'on the ground');
    assert.notEqual(s.hands.zoom.face(), 'hammer');
    s.hands.zoom.select(0);
    steps(place, 2);
    pinch(1.2);
    steps(place, 2);
    assert.ok(s.building() && s.walker.lofty, 'still up');
  },
  'in build mode, and while the Force holds a thing, the main button is the scanner: its emblem, and up there a click is the crosshair’s': () => {
    const { s, place } = enter();
    steps(place, 2);
    assert.equal(s.hands.icon('main'), 'blaster');
    assert.ok(s.hands.mainStick() !== s.scannerStick, 'it shoots');
    s.hands.zoom.select(0);
    steps(place, 3);
    assert.equal(s.hands.icon('main'), 'scanner');
    assert.ok(s.hands.mainStick() === s.aim.stick, 'a click lifts what the crosshair is on (kit-site-loft)');
    s.hands.press('four');
    steps(place, 2);
    assert.equal(s.hands.icon('main'), 'dig');
    assert.ok(![s.scannerStick, s.aim.stick].includes(s.hands.mainStick()), 'digging');
    s.hands.press('four');
    s.hands.zoom.select(1);
    steps(place, 3);
    Object.defineProperty(s.force, 'active', { get: () => true, configurable: true });
    assert.equal(s.hands.icon('main'), 'scanner', 'holding, out of build mode too');
    assert.ok(s.hands.mainStick() === s.scannerStick, 'a press sets it down');
  },
  'in build mode the left wheel is the fence and digging, in place of the strafe slider; the tool in hand has its choices on the right': () => {
    const { s, place } = enter();
    steps(place, 2);
    s.hands.zoom.select(0);
    steps(place, 3);
    assert.ok(!s.hands.strafe.shown(), 'no strafe slider');
    s.hands.press('three');
    steps(place, 2);
    assert.deepEqual(['one', 'two', 'undo'].map(slot => s.hands.icon(slot)), ['fenceType', 'gate', 'undo']);
    s.hands.press('three');
    assert.deepEqual(['one', 'two'].map(slot => s.hands.icon(slot)), ['', ''], 'its own button puts it away');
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
  'only the controller settings zoom: a pinch, the wheel and the strip never do; each way he goes keeps its own (owner 2026-12-26)': () => {
    const { s, save, place, game, follow } = enter(), cam = follow ?? place.camera, L = TUNING.camera;
    const pinches = () => { for (const strip of [false, true]) for (const scale of [0.3, 3]) s.actions.handle({ type: 'pinch', scale, strip }); };
    steps(place, 2);
    const start = cam.distance;
    pinches();
    steps(place, 200);
    assert.equal(cam.distance, start, 'on foot nothing');
    game.previewZoom(1, 2);
    steps(place, 2);
    const foot = cam.distance;
    assert.equal(foot, L.closest, 'the settings bring it close');
    s.jeepKit.board();
    steps(place, 5);
    const vehicle = cam.distance;
    pinches();
    assert.ok(vehicle > foot && cam.distance === vehicle, 'nor in a vehicle, seen from its own distance');
    s.hands.zoom.tap();
    assert.notEqual(cam.distance, vehicle, 'there the button steps through the views');
    s.jeepKit.leave();
    steps(place, 5);
    assert.ok(cam.distance === foot && s.zoomMode === 2, 'on foot again, as it was');
    game.previewZoom(0, 0);
    steps(place, 200);
    assert.ok(s.building() && cam.distance === foot, 'the flying height does not move the view on foot');
    s.hands.zoom.tap();
    steps(place, 200);
    assert.ok(!s.building() && s.zoomMode === 2 && cam.distance === foot);
    s.climbInto(true);
    steps(place, 2);
    assert.ok(!s.hands.zoom.shown(), 'no zoom button in the ship');
    s.flight.takeOff?.();
    s.flight.goTo({ x: 0, z: -300 });
    steps(place, 400);
    const low = s.flight.height, ship = cam.distance;
    assert.ok(low > 0, 'flying: up it goes');
    s.actions.handle({ type: 'pinch', scale: 1.5, strip: true });
    steps(place, 400);
    assert.ok(s.flight.height > low, 'the strip raises the ship');
    pinches();
    assert.equal(cam.distance, ship, 'and does not zoom');
    assert.equal(save.controls.viewStop, 2, 'kept for the next time');
  },
  'a save from when a pinch zoomed comes back to the nearest of the settings’ views': () => {
    for (const [foot, mode] of [[TUNING.camera.closest + 40, 2], [TUNING.camera.farthest, 1]]) {
      const { s, place } = enter({ ...newSave(), controls: { zooms: { foot, ship: 400 } } });
      steps(place, 2);
      assert.equal(s.zoomMode, mode, `${foot}`);
    }
  },
  'on foot the zoom button wears its step’s emblem (hammer, binoculars, focus ring) and clicks on a change; a magnifier elsewhere': () => {
    const { s, place, game } = enter();
    steps(place, 2);
    let clicks = 0;
    game.sound = { ...game.sound, click: () => clicks++ };
    const faces = [0, 1, 2].map(i => (s.hands.zoom.select(i), s.hands.zoom.face()));
    assert.deepEqual(faces, ['hammer', 'binoculars', 'focus']);
    const before = clicks;
    assert.ok(before >= 2, 'a click for each change');
    s.hands.zoom.select(2);
    assert.equal(clicks, before, 'none without one');
    s.jeepKit.board();
    steps(place, 5);
    assert.equal(s.hands.zoom.face(), 'zoom');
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
  'a tap on the zoom button takes him up on his jetpack, seen from behind and looking down on the pointer; another brings him down': () => {
    const { s, save, place, follow } = enter(), cam = (follow ?? place.camera).camera, p = s.player.position, floor = p.y;
    s.hands.pick('main', 'blaster');
    steps(place, 2);
    const ring = s.loftMark.node; // (src/kit/site/loft-mark.js)
    assert.equal(ring.isEnabled(), false);
    s.hands.zoom.tap();
    assert.equal(s.hands.zoom.face(), 'hammer');
    steps(place, 400);
    assert.ok(Math.abs(p.y - floor - 262.3) < 1, `up there and staying (${p.y - floor})`);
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
    for (const share of [0, 1]) { // (the controller settings)
      setFlyHigh(s.save, share);
      steps(place, 200);
      assert.ok(Math.abs(p.y - floor - TUNING.loft.high[share]) < 1, 'as high as the player set it');
      assert.ok(Math.abs(cam.radius - TUNING.loft.near) < 2, 'and he stays as big');
      assert.equal(ring.scaling.x, 1, 'the pointer keeps its size on the ground, so it looks smaller from higher up');
    }
    s.hasFloor = pt => Math.hypot(pt.x - p.x, pt.z - p.z) < 120;
    steps(place, 2);
    assert.ok(Math.hypot(ring.position.x - p.x, ring.position.z - p.z) < 120, 'it stops at the edge of the ground');
    s.hasFloor = null;
    assert.equal(toolOf(save), 'scanner', 'he cannot shoot up there');
    s.walker.jetpack(true); s.walker.jetpack(false);
    steps(place, 60);
    assert.ok(p.y - floor > TUNING.loft.high[0] - 1, 'the jetpack button does not drop him');
    s.hands.zoom.tap();
    steps(place, 200);
    assert.ok(Math.abs(p.y - floor) < 1 && !s.walker.jetting && !ring.isEnabled(), 'down again');
    assert.equal(s.hands.zoom.face(), 'focus');
    assert.equal(toolOf(save), 'blaster', 'with what he held before');
  },
  'up there he faces straight ahead and slides every way; two fingers, or the mouse with its right button, turn him (src/kit/site/loft-way.js)': () => {
    const { s, place, follow } = enter(), cam = (follow ?? place.camera).camera, p = s.player.position;
    s.player.rotation.y = 0;
    s.hands.zoom.select(0);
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
    assert.equal(s.loftWay.gesture({ type: 'dragStart', x: 100 }), false, 'one finger selects');
    assert.equal(s.loftWay.gesture({ type: 'dragStart', x: 100, right: true }), true);
    s.loftWay.gesture({ type: 'drag', x: 160, right: true });
    s.loftWay.gesture({ type: 'dragEnd', x: 160, right: true });
    s.actions.handle({ type: 'pinch', scale: 1, dx: 40 });
    assert.ok(Math.abs(s.loftWay.way - 100 * TUNING.loft.drag) < 1e-9, 'turned to the right');
    steps(place, 200);
    assert.ok(facing() < 0.01 && Math.abs(cam.alpha + Math.PI / 2 + s.loftWay.way) < 0.02, 'he and the view with it');
    s.hands.zoom.tap();
    steps(place, 100);
    assert.equal(s.loftWay.gesture({ type: 'dragStart', x: 100 }), false, 'on the ground a drag is not a turn');
  },
  'brought down off his jetpack he drops like a rock': () => {
    const { s, place } = enter(), p = s.player.position, floor = p.y;
    s.hands.zoom.select(0);
    steps(place, 200);
    s.hands.zoom.tap();
    steps(place, 45); // (from 7 m, in under three quarters of a second)
    assert.ok(Math.abs(p.y - floor) < 1, `down (${p.y - floor})`);
  },
  'he never runs at the screen: a push back turns him side on and the view swings round behind him, once and softly (src/kit/turn-round.js)': () => {
    const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), deg = 180 / Math.PI;
    // (pushes the stick: [x, y, frames] each; gives how far from the view's own way he ever faced, how far it turned, and its speeds)
    const runs = (pushes, mode = 2) => {
      const { s, place, follow, scene } = enter(), cam = (follow ?? place.camera).camera, paces = [];
      scene.activeCamera = cam;
      s.hands.zoom.select(mode);
      steps(place, 200);
      let worst = 0;
      const p = s.player.position, from = { x: p.x, z: p.z }, first = cam.alpha, off = () => wrap(s.player.rotation.y + Math.PI / 2 + cam.alpha);
      s.stick.down(0, 0);
      for (const [x, y, n] of pushes) {
        s.stick.move(x, y);
        for (let i = 0; i < n; i++) {
          const was = cam.alpha;
          steps(place, 1);
          paces.push((cam.alpha - was) / 16);
          worst = Math.max(worst, Math.abs(off()) * deg);
        }
      }
      return { worst, turned: (cam.alpha - first) * deg, paces, off: off() * deg, went: { x: p.x - from.x, z: p.z - from.z } };
    };
    const back = runs([[0, 40, 300]]);
    assert.ok(back.worst < 95, `side on at the most: ${back.worst}`);
    assert.ok(Math.abs(Math.abs(back.turned) - 176) < 6 && Math.abs(back.off) < 8, `one turn, not a circle: ${back.turned}`);
    assert.ok(back.went.z < -200, 'and he runs back the way he came');
    assert.ok(Math.max(...back.paces.map(Math.abs)) < 0.0022, 'never fast');
    assert.ok(Math.max(...back.paces.slice(1).map((v, i) => Math.abs(v - back.paces[i]))) < 0.0004, 'nor all at once');
    const left = runs([[-20, 35, 300]]), right = runs([[20, 35, 300]]);
    assert.ok(left.turned > 100 && right.turned < -100 && left.worst < 95 && right.worst < 95, 'round the side he is pushed to');
    for (const pushes of [[[-40, 0, 40], [40, 0, 60]], [[-40, 2, 30], [20, 38, 200]], [[0, 40, 40], [0, -40, 60], [0, 40, 200]], [[40, 0, 200]]]) {
      assert.ok(runs(pushes).worst < 95, `${JSON.stringify(pushes)}: ${runs(pushes).worst}`);
    }
    assert.ok(runs([[0, 40, 100]], 1).worst > 150, 'from far off, where the view keeps its side, he goes any way');
  },
  'under a roof there is no room to go up: he stays on the ground, out of build mode': () => {
    const { s, place } = enter(), floor = s.player.position.y;
    s.blockers.ceilingAt = () => floor + 120;
    s.hands.zoom.tap();
    steps(place, 60);
    assert.ok(s.player.position.y - floor < 1 && !s.building());
  },
  'the zoom button takes the view over him and back as one smooth motion, to where it was, and the pointer grows out (src/kit/camera-glide.js)': () => {
    const { s, place, follow } = enter(), cam = (follow ?? place.camera).camera, p = s.player.position, floor = p.y, L = TUNING.loft, seen = [];
    const film = n => { for (let i = 0; i < n; i++) { steps(place, 1); seen.push([cam.beta, cam.radius, p.y]); } };
    steps(place, 300);
    const from = [cam.beta, cam.radius];
    s.hands.zoom.tap();
    film(5);
    assert.ok(cam.beta < from[0] && s.loftMark.node.scaling.x < 0.6, 'it starts at the press, the pointer still small');
    film(200);
    assert.ok(Math.abs(cam.beta - L.beta) < 0.01 && Math.abs(cam.radius - L.near) < 2 && s.loftMark.node.scaling.x === 1, 'over him');
    const paces = k => seen.slice(1).map((e, i) => e[k] - seen[i][k]), jolt = k => Math.max(...paces(k).slice(1).map((v, i) => Math.abs(v - paces(k)[i])));
    assert.ok(jolt(2) < 2.5, `he climbs with no leap (${jolt(2)})`);
    s.hands.zoom.tap();
    film(300);
    assert.ok(Math.abs(cam.beta - from[0]) < 0.01 && Math.abs(cam.radius - from[1]) < 2 && p.y - floor < 1, 'and back where it was');
    assert.ok(jolt(0) < Math.abs(from[0] - L.beta) * 0.007 && jolt(1) < Math.abs(from[1] - L.near) * 0.007, 'no jolt from one frame to the next');
  },
  'the jetpack button flies him, the view tipping a little and back, and never goes into build mode; held up in build mode it takes him higher': () => {
    const { s, place, follow } = enter(), cam = (follow ?? place.camera).camera, p = s.player.position, floor = p.y, { jet, zoom } = s.hands, L = TUNING.loft;
    zoom.select(2);
    steps(place, 300);
    const beta = cam.beta;
    jet.down();
    steps(place, 60);
    assert.ok(p.y - floor > 60 && !s.building() && !s.loftMark.node.isEnabled() && cam.beta < beta - 0.1, 'he flies, seen a little from above');
    steps(place, 200);
    assert.ok(!s.building() && cam.beta > L.beta + 0.25, `however long it is held, only a little (${cam.beta})`);
    jet.up();
    steps(place, 200);
    assert.ok(p.y - floor < 1 && Math.abs(cam.beta - beta) < 0.01, 'let go he lands, and the view is as it was');
    zoom.tap();
    steps(place, 200);
    const up = p.y - floor;
    jet.down();
    steps(place, 50);
    jet.up();
    steps(place, 150);
    const higher = p.y - floor;
    assert.ok(higher > up + 100 && higher < L.high[1] && s.building(), `higher (${higher})`);
    steps(place, 100);
    assert.ok(Math.abs(p.y - floor - higher) < 1, 'and there he stays');
    jet.down();
    steps(place, 400);
    jet.up();
    assert.ok(Math.abs(p.y - floor - L.high[1]) < 1, 'never higher than the highest');
    zoom.tap();
    steps(place, 200);
    zoom.tap();
    steps(place, 200);
    assert.ok(Math.abs(p.y - floor - up) < 1, 'the next time as high as it is set');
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
  'blaster fires at full rapid-fire speed without overheating, and drives the crosshair visibility and capsule throw/flash': () => {
    const { s, place, follow, save, ui, scene, game } = enter();
    const cam = follow ?? place.camera;
    s.hands.pick('main', 'blaster');
    steps(place, 2);
    assert.equal(s.hands.crosshair.visible, false, 'hidden when zoomed out and not firing');
    cam.zoom(4); // zoom into TPS close-in view
    steps(place, 60);
    assert.equal(s.hands.crosshair.visible, true, 'visible when zoomed in');
    s.hands.gun.hold({ x: s.player.position.x, z: s.player.position.z + 300 });
    steps(place, 320);
    assert.equal(s.hands.gun.overheated, false, 'blaster never overheats');
    assert.equal(s.hands.gun.heat, 0, 'blaster stays cool');
    assert.equal(s.hands.gun.firing, true, 'keeps firing continuously at max speed');
    assert.equal(s.player.gunAiming, true, 'keeps wrist gun out while firing');
    s.hands.gun.release();
    steps(place, 10);
    cam.zoom(0.2); // zoom back out
    steps(place, 40);
    assert.equal(s.hands.crosshair.visible, false, 'hidden again when zoomed out and idle');
    const c = { clientWidth: 100, clientHeight: 100, getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
      l: {}, addEventListener(t, f) { (this.l[t] ??= []).push(f); }, removeEventListener() {} };
    const h = createHands(scene, s, game, { canvas: c, ui, follow: cam });
    h.wire(() => h.blasterStick, () => s.stick);
    const lay = wheelLayout(areaOf(save, 'right'), 100, 100), a = 145 * Math.PI / 180;
    const cx = lay.x + Math.cos(a) * 115 * lay.k, cy = lay.y - Math.sin(a) * 115 * lay.k;
    save.chickenCapsules = [{ color: 0, soldier: true, age: 1 }];
    assert.equal(h.icon('two'), 'capture', 'top-right arc button is the capture button on foot');
    for (const f of c.l.pointerdown) f({ pointerId: 9, clientX: cx, clientY: cy, stopImmediatePropagation() {} });
    for (const f of c.l.pointerup) f({ pointerId: 9, clientX: cx, clientY: cy, stopImmediatePropagation() {} });
    assert.equal(s.lineup.isOpen, true, 'tapping throw button opens lineup panel');
    for (const f of c.l.pointerdown) f({ pointerId: 10, clientX: cx, clientY: cy, stopImmediatePropagation() {} });
    for (const f of c.l.pointerup) f({ pointerId: 10, clientX: cx, clientY: cy, stopImmediatePropagation() {} });
    assert.equal(s.lineup.isOpen, false, 'tapping throw button again closes lineup panel');
    assert.equal(s.armyThrow.startCharge(), true, 'holding throw button charges distance');
    assert.equal(s.armyThrow.releaseCharge(), true, 'releasing throw button throws mini-capsule');
    assert.equal(s.armyThrow.capsules.length, 1, 'mini-capsule is flying');
    h.press('one');
    h.update(16);
    assert.equal(s.player.gunColor, 'orange', 'capsule shot tints wrist gun orange');
    assert.equal(h.crosshair.visible, true, 'crosshair shows while firing capsule gun');
    assert.equal(h.crosshair.color, '#ff8c1a', 'crosshair flashes orange on capsule shot');
    s.armyThrow.dispose();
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
  'in build mode the Force takes what was never scanned; holding, the right ring is rotate and undo, and undo takes a move back': () => {
    const { s, save, tap, place } = enter(), jeep = s.jeepKit.jeep;
    steps(place, 2);
    s.hands.zoom.select(0);
    steps(place, 2);
    save.known = [];
    const at = () => [jeep.position.x, jeep.position.z], was = at(), turn = jeep.rotation.y;
    tap(jeep);
    assert.ok(s.force.active, 'no scan needed');
    steps(place, 2);
    assert.deepEqual(['one', 'two', 'undo'].map(slot => s.hands.icon(slot)), ['rotate-right', '', 'undo']);
    s.hands.press('one');
    assert.ok(Math.abs(jeep.rotation.y - turn) > 1, 'turned');
    s.hands.press('undo');
    assert.ok(!s.force.active, 'put back');
    steps(place, 200); // (it rolls back onto its square)
    s.scannerStick.take(jeep); // (a second tap at once would count as a double tap)
    steps(place, 2);
    for (let i = 0; i < 90; i++) { s.walker.goTo({ x: s.player.position.x - 300, z: s.player.position.z }); steps(place, 1); } // (well clear of its square)
    s.walker.stop();
    steps(place, 30);
    s.hands.press('one');
    s.hands.mainStick().down(0, 0);
    s.hands.mainStick().up();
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
    s.hands.zoom.select(0);
    steps(place, 250); // (up)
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
    for (let i = 0; i < 30; i++) { s.walker.goTo({ x: s.player.position.x, z: s.player.position.z - 300 }); steps(place, 1); }
    s.walker.stop();
    steps(place, 30);
    assert.ok(rock.position.z < -310 && rock.position.y > 0, `the rock floats along (${rock.position.z})`);
    s.hands.mainStick().down(0, 0);
    s.hands.mainStick().up();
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
