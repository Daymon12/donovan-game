// Tests the jeep's gun firing (kit/jeep-gun.js, S183): held, it swings toward the finger and fires rounds that fly that way and
// go out after a while, and it stops when the finger lets go; on auto (a chicken on it) it fires by itself only at a target in
// range. A round that reaches a target hits it; a focused target is shot until it
// is gone, then the nearest again (S185).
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
    const pivot = jeep.turret.position.z * jeep.scaling.x; // (it turns on a pivot behind the jeep's middle, and aims from there)
    assert.ok(Math.abs(jeep.turret.rotation.y - Math.atan2(300, -pivot)) < 0.05, 'the turret turned to face the finger');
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
  'a gun with its own muzzle waits until it has one, then each round leaves from there and says so (his blaster, S490)': () => {
    const jeep = makeJeep(scene);
    let place = null, fired = 0;
    const gun = createJeepGun(scene, jeep, { muzzle: () => place, onFire: () => fired++ });
    gun.hold({ x: 0, z: 300 });
    step(gun, 60);
    assert.equal(gun.rounds.length, 0, 'his arm is not up yet');
    place = { x: 5, y: 33, z: 20 };
    step(gun, 1);
    assert.equal(fired, 1);
    const { x, y } = gun.rounds[0].mesh.position;
    assert.ok(Math.abs(x - 5) < 1 && y === 33, 'from the muzzle');
    gun.dispose(); jeep.dispose();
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
  'a round that reaches a target hits it and goes out (S189)': () => {
    const jeep = makeJeep(scene), hits = [];
    const target = { x: 0, z: 200, r: 25, hit: () => hits.push(1) };
    const gun = createJeepGun(scene, jeep, { targets: () => [target] });
    gun.auto = true;
    step(gun, 60);
    assert.ok(hits.length >= 1, 'the target was hit');
    assert.ok(gun.rounds.every(r => r.mesh.position.z < 200), 'and the round that hit it went out');
    gun.dispose();
    jeep.dispose();
  },
  'focused, the chicken shoots that target until it is gone, then the nearest again (S185)': () => {
    const jeep = makeJeep(scene), hits = { near: 0, far: 0 };
    const near = { x: 0, z: 120, r: 20, hit: () => hits.near++ }, far = { x: -250, z: 0, r: 20, hit: () => hits.far++ };
    const targets = [near, far];
    const gun = createJeepGun(scene, jeep, { targets: () => targets });
    gun.auto = true;
    step(gun, 80);
    assert.ok(hits.near >= 1 && hits.far === 0, 'on its own it shoots the nearest');
    gun.focus(far);
    assert.equal(gun.focused, far);
    const before = hits.near;
    step(gun, 120);
    assert.ok(hits.far >= 1, 'focused: it turns and shoots the one tapped');
    assert.ok(hits.near - before <= 1, 'and not the nearest (one round may still be on its way)');
    targets.splice(targets.indexOf(far), 1); // (destroyed)
    assert.equal(gun.focused, null, 'gone: no focus left');
    const again = hits.near;
    step(gun, 120);
    assert.ok(hits.near > again, 'back to the nearest');
    gun.dispose();
    jeep.dispose();
  },
});
