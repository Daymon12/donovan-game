// Tests the jeep's gun firing (kit/jeep-gun.js, S183): held, it swings toward the finger and fires rounds that fly that way and
// go out after a while, and it stops when the finger lets go; on auto (a chicken on it) it fires by itself only at a target in
// range, with the old Zombie Jeep's starting gun numbers.
import fixture from './helpers/fixture.cjs';
import { install } from './helpers/fake-babylon.mjs';

const { run, assert } = fixture;
install();
const { makeJeep } = await import('../src/kit/jeep.js');
const { createJeepGun, GUN } = await import('../src/kit/jeep-gun.js');
const scene = new BABYLON.Scene(new BABYLON.Engine());
const step = (gun, n) => { for (let i = 0; i < n; i++) gun.update(16); };

run({
  'held, the gun swings to the finger and fires rounds that way, and stops when it lets go (S183)': () => {
    const jeep = makeJeep(scene), gun = createJeepGun(scene, jeep);
    assert.equal(gun.firing, false, 'quiet at first');
    gun.hold({ x: 300, z: 0 }); // (off to the jeep's right: it faces +z)
    step(gun, 30);
    assert.ok(Math.abs(jeep.turret.rotation.y - Math.PI / 2) < 0.05, 'the turret turned to face the finger');
    assert.ok(gun.rounds.length >= 1, 'and it fires');
    const round = gun.rounds[0].mesh, x = round.position.x;
    step(gun, 10);
    assert.ok(round.position.x > x + 50, 'the round flies toward the finger');
    gun.release();
    const fired = gun.rounds.length;
    step(gun, 60);
    assert.equal(gun.firing, false, 'let go: it stops firing');
    assert.ok(gun.rounds.length <= fired, 'no new rounds');
    step(gun, Math.ceil(GUN.life / 16) + 2);
    assert.equal(gun.rounds.length, 0, 'and the rounds go out after a while');
    gun.dispose();
    jeep.dispose();
  },
  'on auto, a chicken on the gun fires by itself only at a target in range (S183)': () => {
    const jeep = makeJeep(scene), targets = [];
    const gun = createJeepGun(scene, jeep, { targets: () => targets });
    gun.auto = true;
    step(gun, 60);
    assert.equal(gun.rounds.length, 0, 'nothing to shoot at: it holds fire');
    targets.push({ x: 0, z: GUN.range + 100 });
    step(gun, 60);
    assert.equal(gun.rounds.length, 0, 'out of range: still quiet');
    targets.push({ x: -100, z: 100 });
    step(gun, 60);
    assert.ok(gun.rounds.length >= 1, 'a target in range: it shoots');
    assert.ok(jeep.turret.rotation.y < -0.5, 'swung round toward it');
    gun.dispose();
    jeep.dispose();
  },
});
