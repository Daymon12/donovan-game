// Tests the jeep's gun firing (kit/jeep-gun.js, S183): held, it swings toward the finger and fires rounds that fly that way and
// go out after a while, and it stops when the finger lets go. A round that reaches a target hits it. With a chicken
// on it (auto, S618) it fires by itself at the nearest target in range.
import fixture from './helpers/fixture.cjs';
import { install } from './helpers/fake-babylon.mjs';

const { run, assert } = fixture;
install();
const { makeJeep } = await import('../src/kit/jeep.js');
const { createJeepGun, GUN, BLASTER_RAMP, rampStats } = await import('../src/kit/jeep-gun.js');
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
  'given a spot to aim at, its rounds fly down to it, over what stands on the way, and burst there (his blaster from the air)': () => {
    const jeep = makeJeep(scene), hits = [];
    const near = { x: 0, z: 60, r: 20, hit: () => hits.push('near') }, there = { x: 0, z: 300, r: 20, hit: () => hits.push('there') };
    let targets = [near, there];
    const gun = createJeepGun(scene, jeep, { targets: () => targets, muzzle: () => ({ x: 0, y: 300, z: 0 }), aimAt: () => ({ x: 0, y: 10, z: 300 }) });
    const once = () => { gun.hold({ x: 0, z: 300 }); while (!gun.rounds.length) step(gun, 1); gun.release(); };
    once();
    const at = gun.rounds[0].mesh.position;
    step(gun, 80);
    assert.deepEqual(hits, ['there']);
    targets = [];
    once();
    const free = gun.rounds[0].mesh.position;
    while (gun.rounds.length) step(gun, 1);
    assert.ok(Math.hypot(free.y - 10, free.z - 300) < 25 && at !== free, 'with nothing there it ends at the spot');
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
    assert.ok(Math.abs(gun.rounds[0].vx) < 1e-6 && gun.rounds[0].vz > 0, 'fires straight ahead from the muzzle along the aimed heading');
    gun.dispose(); jeep.dispose();
  },
  'with nobody on it, it never fires by itself, even with a target near (S602)': () => {
    const jeep = makeJeep(scene), gun = createJeepGun(scene, jeep, { targets: () => [{ x: 0, z: 100, r: 20, hit() {} }] });
    step(gun, 80);
    assert.equal(gun.rounds.length, 0, 'it holds fire');
    assert.equal(gun.firing, false);
    gun.dispose();
    jeep.dispose();
  },
  'with a chicken on it, it fires by itself at the nearest target in range; a finger takes it over and lets it go again (S618)': () => {
    const jeep = makeJeep(scene), targets = [], gun = createJeepGun(scene, jeep, { targets: () => targets });
    gun.auto = true;
    step(gun, 60);
    assert.equal(gun.rounds.length, 0, 'nothing to shoot at');
    targets.push({ x: 0, z: GUN.range + 100 });
    step(gun, 60);
    assert.equal(gun.rounds.length, 0, 'out of range');
    targets.push({ x: -100, z: 100 }, { x: 300, z: 100 });
    step(gun, 60);
    assert.ok(gun.rounds.length && gun.rounds.every(r => r.vx < 0), 'it shoots the nearest, on its left');
    gun.dispose();
    gun.hold({ x: 300, z: 0 });
    step(gun, 120);
    assert.ok(gun.rounds.at(-1).vx > 0, 'held, it shoots where the finger points');
    gun.release();
    gun.dispose();
    step(gun, 120);
    assert.ok(gun.rounds.at(-1).vx < 0, 'let go, the chicken shoots the nearest again');
    gun.dispose();
    jeep.dispose();
  },
  'a round that reaches a target hits it and goes out': () => {
    const jeep = makeJeep(scene), hits = [];
    const target = { x: 0, z: 200, r: 25, hit: () => hits.push(1) };
    const gun = createJeepGun(scene, jeep, { targets: () => [target] });
    gun.hold({ x: 0, z: 200 });
    step(gun, 120);
    assert.ok(hits.length >= 1, 'the target was hit');
    assert.ok(gun.rounds.every(r => r.mesh.position.z < 200), 'and the round that hit it went out');
    gun.dispose();
    jeep.dispose();
  },
  'blaster ramp-up speeds up with heat, adds spread, burst-feathers, and pauses for 1s overheat with cooling vent': () => {
    assert.equal(rampStats(0).ms, 230);
    assert.equal(rampStats(0.18).spread, 0);
    assert.ok(rampStats(0.45).ms < 230 && rampStats(0.45).ms > 135);
    assert.equal(rampStats(0.75).ms, 95);
    assert.ok(rampStats(0.99).spread > 2.2 && rampStats(0.99).spread <= 2.5);
    const jeep = makeJeep(scene);
    jeep.turret.rotation.y = 0;
    const blaster = { ...GUN, speed: 1300, size: 9, color: '#7df9ff', style: 'laser', ramp: BLASTER_RAMP };
    let overheats = 0;
    const fires = [];
    const gun = createJeepGun(scene, jeep, {
      gun: blaster,
      muzzle: () => ({ x: 0, y: 40, z: 20 }),
      onFire: info => fires.push({ ...info, count: gun.rounds.length }),
      onOverheat: () => overheats++,
      rand: () => 1,
    });
    gun.hold({ x: 0, z: 400 });
    step(gun, 10); // fires 1 shot at 0% heat
    assert.equal(fires.length, 1);
    assert.equal(gun.rounds[0].vx, 0, '0-35% has tight 0 spread');
    gun.release();
    const peak = gun.heat;
    step(gun, 5); // 80ms cooling at 0.35/s
    assert.ok(gun.heat < peak && gun.heat > 0, 'burst-feathering cools gradually instead of resetting to 0');
    gun.hold({ x: 0, z: 400 });
    for (let i = 0; i < 300 && !gun.overheated; i++) gun.update(16);
    assert.equal(gun.overheated, true, 'sustained hold reaches 100% overheat');
    assert.equal(overheats, 1);
    assert.equal(gun.firing, false, 'firing pauses during overheat cooldown');
    const shotsAtOverheat = fires.length;
    assert.ok(fires.at(-1).heat >= 0.75, 'ramped up into hot zone before overheating');
    assert.ok(gun.rounds.at(-1).vx > 0, 'high heat introduces angular spread');
    assert.ok(gun.rounds.at(-1).mats.shell.emissiveColor.hex.startsWith('#ff'),
      'hot rounds shift color from cyan toward amber/red with crosshair heat');
    const ventMeshes = scene.meshes.filter(m => m.name === 'vent-puff' || m.name === 'vent-spark');
    assert.ok(ventMeshes.length > 0, 'overheat vents cooling puffs and sparks');
    step(gun, 30); // ~480ms into 1s cooldown
    assert.equal(gun.overheated, true);
    assert.equal(fires.length, shotsAtOverheat, 'still paused mid-cooldown');
    step(gun, 40); // finishes 1s cooldown
    assert.equal(gun.overheated, false, '1s cooldown finishes');
    assert.ok(gun.heat < 0.1, 'resets heat to 0% and restarts from slow accurate pace');
    gun.dispose();
    jeep.dispose();
  },
});
