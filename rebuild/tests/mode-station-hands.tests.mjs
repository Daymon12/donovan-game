// Tests his hands in the station (src/kit/site/hands.js, S466, S468): the jetpack pad lights the jetpack while held, and the left
// thumbstick pushed all the way only walks now; the probe and gun pads choose what the right thumbstick does: in gun mode it aims and
// fires his blaster, which hits and breaks a practice target, and the scanner does not take the finger; probe mode is the scanner.
import { run, assert, enter } from './helpers/station-world.mjs';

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
  'the gun pad makes the right stick his blaster: it fires at a practice target and breaks it; probe gives the scanner back (S466)': () => {
    const { s, save, place } = enter();
    assert.ok(s.scannerStick.ready(), 'probe at first: the scanner takes the right stick');
    pad(s, 'gun').down();
    assert.equal(save.controls.stick, 'gun');
    assert.equal(s.scannerStick.ready(), false, 'not the scanner now');
    assert.ok(s.hands.gunStick.ready(), 'the blaster');
    const target = s.targets.list()[0];
    s.player.position.set(target.x, 0, target.z - 200);
    for (let i = 0; i < 400 && s.targets.list().includes(target); i++) {
      s.hands.gun.hold({ x: target.x, z: target.z });
      place.update(16);
    }
    assert.equal(s.targets.list().includes(target), false, 'hit until it broke');
    s.hands.gun.release();
    pad(s, 'probe').down();
    assert.equal(save.controls.stick, 'probe');
    assert.ok(s.scannerStick.ready());
  },
});
