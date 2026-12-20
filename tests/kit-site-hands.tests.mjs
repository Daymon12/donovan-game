// Tests his hands in the station (src/kit/site/hands.js, S466, S468): the jetpack pad lights the jetpack while held, and the left
// thumbstick pushed all the way only walks now; the probe and gun pads choose what the right thumbstick does: in gun mode it aims and
// fires his blaster, which hits an enemy (there are no practice targets, S601), and the scanner does not take the finger; probe mode is the scanner.
// The zoom is kept apart on foot, in a vehicle and in the ship, and in the ship the zoom strip sets its height (S471, S472).
import { run, assert, enter } from './helpers/site-world.mjs';
import { BLASTER } from '../src/kit/site/hands.js';
import { GUN } from '../src/kit/jeep-gun.js';
import { stepOpacity } from '../src/kit/controls/areas.js';

const steps = (place, n) => { for (let i = 0; i < n; i++) place.update(16); };
const pad = (s, name) => s.hands.pads.find(p => p.name === name);

run({
  'the jetpack pad lights the jetpack while held; the left stick pushed all the way only walks (S468)': () => {
    const { s, place, scene } = enter();
    scene.activeCamera = { getTarget: () => ({ x: 0, y: 0, z: 0 }), position: { x: 0, y: 500, z: -500 } }; // (a camera behind him)
    pad(s, 'jet').down();
    steps(place, 20);
    assert.ok(s.walker.jetting, 'lit while held');
    assert.ok(s.player.position.y > 5, 'up he goes');
    pad(s, 'jet').up();
    steps(place, 200);
    assert.equal(s.walker.jetting, false);
    s.stick.down(0, 0);
    s.stick.move(300, 0);
    steps(place, 10);
    assert.equal(s.walker.jetting, false, 'a full push walks him, it never lights the jetpack');
    s.stick.up();
  },
  'the gun pad makes the right stick his blaster: it fires at an enemy and hits it; probe gives the scanner back (S466)': () => {
    const { s, save, place } = enter();
    assert.ok(s.scannerStick.ready(), 'probe at first: the scanner takes the right stick');
    pad(s, 'gun').down();
    assert.equal(save.controls.stick, 'gun');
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
    pad(s, 'probe').down();
    assert.equal(save.controls.stick, 'probe');
    assert.ok(s.scannerStick.ready());
  },
  'a tool equipped on the scanner pad works from there: that pad fires the blaster, and the other, with the scanner, scans (S709)': () => {
    const { s, save, place } = enter();
    s.hands.pick('probe', 'blaster');
    steps(place, 2);
    assert.equal(save.controls.stick, 'probe', 'picked, it is the pad in use');
    assert.ok(s.hands.gunStick.ready() && !s.scannerStick.ready() && s.player.gunMode);
    pad(s, 'gun').down();
    steps(place, 2);
    assert.ok(s.scannerStick.ready() && !s.hands.gunStick.ready() && !s.player.gunMode, 'the scanner moved to the gun pad');
    s.hands.pick('gun', 'dig');
    steps(place, 2);
    assert.ok(!s.scannerStick.ready() && s.hands.gunStick.ready() && !s.player.gunMode, 'digging: neither scans nor shoots');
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
    pad(s, 'gun').down();
    steps(place, 2);
    assert.equal(s.player.gunMode, true);
    pad(s, 'probe').down();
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
  'a thumbstick hidden at first shows only under a finger; shown, it rests in its box at its see-through level (S481)': () => {
    const { save, place, ui } = enter();
    steps(place, 1);
    const resting = () => ui.children.filter(c => c.className === 'stick show rest');
    assert.equal(resting().length, 0, 'hidden until used');
    stepOpacity(save, 'left'); // (solid)
    stepOpacity(save, 'left'); // (two thirds)
    steps(place, 1);
    assert.equal(resting().length, 1, 'the left stick rests in its box');
    assert.equal(resting()[0].style.opacity, String(2 / 3));
  },
});
