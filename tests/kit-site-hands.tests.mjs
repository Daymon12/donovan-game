// Tests his hands in the station (src/kit/site/hands.js, src/kit/site/hand-tools.js, S468, S710): the small button lights the jetpack while
// held, or boosts what he drives, and the left thumbstick only walks him; the tool on the main button says what the right thumbstick does:
// the scanner, or his blaster, which hits an enemy (there are no practice targets, S601), a shot for a tap and more while held.
// The zoom is kept apart on foot, in a vehicle and in the ship, and in the ship the zoom strip sets its height (S471, S472).
import { run, assert, enter } from './helpers/site-world.mjs';
import { BLASTER } from '../src/kit/site/hands.js';
import { GUN } from '../src/kit/jeep-gun.js';
import { stepOpacity, toolOf } from '../src/kit/controls/areas.js';

const steps = (place, n) => { for (let i = 0; i < n; i++) place.update(16); };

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
  'a favourite goes on the main button and back: the right stick is the tool’s that is there (S710)': () => {
    const { s, save, place } = enter();
    s.hands.swap('one');
    steps(place, 2);
    assert.ok(s.hands.gunStick.ready() && !s.scannerStick.ready() && s.player.gunMode, 'the blaster');
    s.hands.swap('two');
    steps(place, 2);
    assert.ok(!s.scannerStick.ready() && s.hands.gunStick.ready() && !s.player.gunMode, 'digging: neither scans nor shoots');
    s.hands.swap('one');
    assert.ok(s.scannerStick.ready() && toolOf(save) === 'scanner', 'the scanner waited where the blaster was');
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
  'the zoom is kept apart on foot, in a vehicle and in the ship; in the ship the zoom strip sets its height until the emblem is tapped (S471, S472)': () => {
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
    s.hands.flipShipStrip();
    s.actions.handle({ type: 'pinch', scale: 1.5, strip: true });
    assert.ok(save.controls.zooms.ship > 0, 'after the emblem, the strip zooms');
  },
  'the walking stick is always on the screen, at its see-through level; hidden, it shows only under a finger (S481, S710)': () => {
    const { save, place, ui } = enter();
    steps(place, 1);
    const resting = () => ui.children.filter(c => c.className === 'stick walk show rest');
    assert.equal(resting()[0].style.opacity, '1', 'there from the start');
    stepOpacity(save, 'left'); // (two thirds)
    steps(place, 1);
    assert.equal(resting().length, 1, 'the left stick rests in its box');
    assert.equal(resting()[0].style.opacity, String(2 / 3));
    stepOpacity(save, 'left'); // (a third)
    stepOpacity(save, 'left'); // (hidden)
    steps(place, 1);
    assert.equal(resting().length, 0, 'hidden');
  },
});
