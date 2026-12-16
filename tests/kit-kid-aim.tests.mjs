// The owner's own aiming pose, on the kid's real file and real bones (src/kit/aim-pose.js, explorer.js, wrist-gun.js): with the gun and
// with the scanner he takes it whatever his legs do, his arm and the device point where he aims, a shot kicks him back, and he comes
// out of it smoothly.
import fixture from './helpers/fixture.cjs';
import real from './helpers/real-kid.cjs';
const { assert } = fixture;
const { GAIT } = await import('../src/kit/gait.js');
const { WRIST_GUN } = await import('../src/kit/wrist-gun.js');
const { createJeepGun, GUN } = await import('../src/kit/jeep-gun.js');

const V = (x, y, z) => new BABYLON.Vector3(x, y, z), deg = rad => rad * 180 / Math.PI;
const off = (a, b) => deg(Math.acos(Math.min(1, BABYLON.Vector3.Dot(a.normalizeToNew(), b.normalizeToNew()))));
const forearm = w => w.at('LeftHand').subtract(w.at('LeftForeArm'));
const heading = w => V(Math.sin(w.person.rotation.y), 0, Math.cos(w.person.rotation.y));
const held = w => { // the angles at the joints of his arms, as the owner posed them
  const bones = ['LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand', 'LeftShoulder', 'RightShoulder'];
  return bones.map(name => w.find(name).rotationQuaternion.clone());
};
const ways = { gun: w => { w.person.gunMode = w.person.gunAiming = true; },
  scanner: w => { w.person.pointing = true; w.person.scanPoint = w.person.position.add(heading(w).scale(200)).add(V(0, 46, 0)); } };
const calm = w => { w.person.gunAiming = w.person.pointing = false; w.person.scanPoint = null; };
// What his legs are doing while he aims.
const legs = {
  standing: w => w.explorer.pose(false, false),
  running: w => { w.person.heading = w.person.rotation.y; w.explorer.pose(true, false); w.person.position.addInPlace(heading(w).scale(GAIT.speed * w.STEP)); },
  strafing: w => { w.person.heading = w.person.rotation.y + Math.PI / 2; w.explorer.pose(true, false);
    w.person.position.addInPlace(V(Math.cos(w.person.rotation.y), 0, -Math.sin(w.person.rotation.y)).scale(GAIT.speed * w.STEP)); },
  jetting: w => { w.person.position.y = 60; w.explorer.pose(false, true); },
};

const cases = {
  async 'the gun and the scanner both put him in the owner\'s aiming pose, standing, running, strafing and on the jetpack'() {
    const w = await real.kidWorld();
    const clip = w.explorer.state.groups.find(g => g.name === 'Kid_Aim');
    const pose = name => clip.targetedAnimations.find(t => t.target === w.find(name) && t.animation.targetProperty === 'rotationQuaternion')
      .animation.getKeys()[0].value;
    for (const [tool, aim] of Object.entries(ways)) for (const [what, move] of Object.entries(legs)) {
      w.person.rotation.y = 1.1; w.person.position.y = 0;
      w.frames(50, () => { move(w); aim(w); });
      for (const bone of ['LeftForeArm', 'LeftHand', 'RightForeArm', 'RightHand', 'LeftShoulder']) {
        const same = Math.abs(BABYLON.Quaternion.Dot(w.find(bone).rotationQuaternion, pose(bone)));
        assert.ok(same > 0.9995, `${tool}, ${what}: his ${bone} is as the owner posed it (${same})`);
      }
      assert.ok(off(forearm(w), heading(w)) < 4, `${tool}, ${what}: his arm points where he aims (${off(forearm(w), heading(w)).toFixed(1)} off)`);
      assert.ok(w.at('Head').y - w.at('Hips').y > 12, 'and he stands up');
      calm(w);
      w.frames(30, () => move(w));
    }
    w.dispose();
  },
  async 'his arm, and the scanner on it, follow the aim to the side, up and down, his right hand staying at that arm'() {
    const w = await real.kidWorld();
    const home = () => w.at('RightHand').subtract(w.at('LeftForeArm')).length();
    w.frames(60, () => ways.gun(w));
    const rest = home();
    calm(w);
    for (const [x, y, z] of [[0, 46, 200], [90, 46, 200], [-90, 46, 200], [0, 150, 200], [0, 0, 120], [60, 4, 150]]) {
      w.frames(60, () => { w.person.pointing = true; w.person.scanPoint = V(x, y, z); });
      const fore = forearm(w), yaw = deg(Math.atan2(fore.x, fore.z) - Math.atan2(x, z));
      assert.ok(Math.abs(yaw) < 3, `aimed at ${x},${y},${z}, he is ${yaw.toFixed(1)} degrees off to the side`);
      if (y > 60) assert.ok(fore.y > 1, 'his arm goes up for something high'); else if (y < 20) assert.ok(fore.y < -0.5, 'and down for something low');
      assert.ok(Math.abs(home() - rest) < 2.5, `his right hand stays by his left arm (${home().toFixed(1)} from ${rest.toFixed(1)})`);
      const nose = w.at('Scanner_Emitter').subtract(w.at('LeftForeArm'));
      assert.ok(BABYLON.Vector3.Dot(nose, fore.normalizeToNew()) > 5, 'the beam leaves from the front of the device');
    }
    w.dispose();
  },
  async 'he goes into the pose and out of it smoothly, with no joint jumping'() {
    const w = await real.kidWorld();
    let last = null, most = 0;
    const watch = () => { const now = held(w);
      if (last) now.forEach((q, i) => { most = Math.max(most, 2 * Math.acos(Math.min(1, Math.abs(BABYLON.Quaternion.Dot(q, last[i]))))); });
      last = now;
    };
    w.frames(30);
    const before = w.at('LeftHand');
    w.frames(25, () => { ways.gun(w); watch(); });
    assert.ok(w.at('LeftHand').y > before.y + 8, 'his arm came up');
    w.frames(60, () => { calm(w); watch(); });
    assert.ok(deg(most) < 22, `no joint turns more than a little in one frame (${deg(most).toFixed(1)} degrees)`);
    assert.ok(w.at('LeftHand').subtract(before).length() < 3, 'and it hangs at his side again');
    w.dispose();
  },
  async 'the blaster grows out of the wrist device when he aims the gun, not for the scanner, and folds away as he lowers it (S490)'() {
    const w = await real.kidWorld(), blaster = w.find('Scanner_Blaster');
    w.frames(10, () => { w.person.gunMode = true; });
    assert.equal(blaster.isEnabled(), false, 'the gun chosen, his arm down: nothing yet');
    w.frames(60, () => ways.scanner(w));
    assert.equal(blaster.isEnabled(), false, 'the scanner is the bare device');
    calm(w); w.frames(30);
    w.frames(Math.ceil(WRIST_GUN.ms / 2 / 16), () => ways.gun(w));
    assert.ok(blaster.isEnabled() && blaster.scaling.x < 1, 'growing');
    w.frames(30, () => ways.gun(w));
    assert.ok(Math.abs(blaster.scaling.x - 1) < 1e-6, 'fully out');
    calm(w); w.frames(60);
    assert.equal(blaster.isEnabled(), false, 'gone again');
    w.dispose();
  },
  async 'he fires only once his arm is up; each round leaves from the blaster\'s muzzle, and kicks him back and lets go again'() {
    const w = await real.kidWorld(), at = { x: 0, y: 0, z: 400 }, rig = { position: w.person.position, rotation: { y: 0 }, scaling: { x: 0.6 },
      turret: { position: { z: 0 }, rotation: w.person.rotation } };
    w.person.rotation.y = 0;
    const gun = createJeepGun(w.scene, rig, { gun: GUN, muzzle: () => w.explorer.muzzle(), onFire: () => w.explorer.shot() });
    const flash = w.find('Scanner_Pulse');
    let first = -1;
    gun.hold(at);
    for (let i = 0; i < 40 && first < 0; i++) { w.frames(1, () => ways.gun(w)); gun.update(16); if (gun.rounds.length) first = i; }
    assert.ok(first > 4 && first < 20, `the first round waits for his arm, but not long (${first} frames)`);
    const round = gun.rounds[0].mesh.position.clone(), muzzle = w.at('Scanner_Pulse');
    assert.ok(round.subtract(muzzle).length() < 14, 'it starts at the muzzle');
    assert.ok(Math.abs(round.y - muzzle.y) < 1.5 && Math.abs(round.x - muzzle.x) < 1.5);
    const still = w.at('LeftHand').z;
    w.frames(3, () => ways.gun(w));
    assert.ok(flash.isEnabled(), 'a flash at the muzzle');
    let back = 0;
    w.frames(6, () => { ways.gun(w); back = Math.max(back, still - w.at('LeftHand').z); });
    assert.ok(back > 0.8, `his arm is kicked back (${back.toFixed(2)})`);
    w.frames(30, () => ways.gun(w));
    assert.ok(Math.abs(w.at('LeftHand').z - still) < 0.6 && !flash.isEnabled(), 'and is steady again');
    calm(w); w.frames(2);
    w.frames(40);
    assert.equal(w.explorer.muzzle(), null, 'arm down: no firing');
    gun.dispose(); w.dispose();
  },
};
let failures = 0;
for (const [name, test] of Object.entries(cases)) {
  try { await test(); } catch (error) { failures++; console.error(`not ok: ${name}\n${error.stack}`); }
}
console.log(`${Object.keys(cases).length - failures} of ${Object.keys(cases).length} passed`);
if (failures) process.exitCode = 1;
