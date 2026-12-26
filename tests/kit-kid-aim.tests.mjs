// How he aims, on the kid's real file and real bones (src/kit/aim-pose.js, explorer.js, rifle.js, ball-pose.js): with the rifle in both
// hands and with the scanner on his arm he takes the pose whatever his legs do, the barrel or his arm points where he aims, a shot kicks
// him back, and he comes out of it smoothly; and the building ball forms in his hand and leaves it as he throws.
import fixture from './helpers/fixture.cjs';
import real from './helpers/real-kid.cjs';
const { assert } = fixture;
const { GAIT } = await import('../src/kit/gait.js');
const { createJeepGun, GUN } = await import('../src/kit/jeep-gun.js');

const V = (x, y, z) => new BABYLON.Vector3(x, y, z), deg = rad => rad * 180 / Math.PI;
const off = (a, b) => deg(Math.acos(Math.min(1, BABYLON.Vector3.Dot(a.normalizeToNew(), b.normalizeToNew()))));
const forearm = w => w.at('Hand.L').subtract(w.at('LowerArm.L'));
const barrel = w => BABYLON.Vector3.TransformNormal(BABYLON.Axis.Y, w.find('Muzzle').getWorldMatrix());
const heading = w => V(Math.sin(w.person.rotation.y), 0, Math.cos(w.person.rotation.y));
const held = w => { // the angles at the joints of his arms, as the owner posed them
  const bones = ['UpperArm.L', 'LowerArm.L', 'Hand.L', 'UpperArm.R', 'LowerArm.R', 'Hand.R', 'Shoulder.L', 'Shoulder.R'];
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
  async 'the rifle and the scanner each put him in their aiming pose, standing, running, strafing and on the jetpack'() {
    const w = await real.kidWorld();
    const pose = (tool, name) => w.explorer.state.groups.find(g => g.name === (tool === 'gun' ? 'Rifle_Aim' : 'Kid_Aim'))
      .targetedAnimations.find(t => t.target === w.find(name) && t.animation.targetProperty === 'rotationQuaternion')
      .animation.getKeys()[0].value;
    for (const [tool, aim] of Object.entries(ways)) for (const [what, move] of Object.entries(legs)) {
      w.person.rotation.y = 1.1; w.person.position.y = 0;
      w.frames(50, () => { move(w); aim(w); });
      for (const bone of ['LowerArm.L', 'Hand.L', 'LowerArm.R', 'Hand.R', 'Shoulder.L']) {
        const same = Math.abs(BABYLON.Quaternion.Dot(w.find(bone).rotationQuaternion, pose(tool, bone)));
        assert.ok(same > 0.9995, `${tool}, ${what}: his ${bone} is as posed (${same})`);
      }
      const line = tool === 'gun' ? barrel(w) : forearm(w);
      assert.ok(off(line, heading(w)) < 4, `${tool}, ${what}: it points where he aims (${off(line, heading(w)).toFixed(1)} off)`);
      assert.ok(w.at('Head').y - w.at('Hips').y > 12, 'and he stands up');
      calm(w);
      w.frames(30, () => move(w));
    }
    w.dispose();
  },
  async 'his arm, and the scanner on it, follow the aim to the side, up and down, his right hand staying at that arm'() {
    const w = await real.kidWorld();
    const home = () => w.at('Hand.R').subtract(w.at('LowerArm.L')).length();
    w.frames(60, () => ways.scanner(w));
    const rest = home();
    calm(w);
    for (const [x, y, z] of [[0, 46, 200], [90, 46, 200], [-90, 46, 200], [0, 150, 200], [0, 0, 120], [60, 4, 150]]) {
      w.frames(60, () => { w.person.pointing = true; w.person.scanPoint = V(x, y, z); });
      const fore = forearm(w), yaw = deg(Math.atan2(fore.x, fore.z) - Math.atan2(x, z));
      assert.ok(Math.abs(yaw) < 3, `aimed at ${x},${y},${z}, he is ${yaw.toFixed(1)} degrees off to the side`);
      if (y > 60) assert.ok(fore.y > 1, 'his arm goes up for something high'); else if (y < 20) assert.ok(fore.y < -0.5, 'and down for something low');
      assert.ok(Math.abs(home() - rest) < 2.5, `his right hand stays by his left arm (${home().toFixed(1)} from ${rest.toFixed(1)})`);
      const nose = w.at('Scanner_Emitter').subtract(w.at('LowerArm.L'));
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
    const before = w.at('Hand.L');
    w.frames(25, () => { ways.gun(w); watch(); });
    assert.ok(w.at('Hand.L').y > before.y + 4, 'his hands came up');
    w.frames(60, () => { calm(w); watch(); });
    assert.ok(deg(most) < 22, `no joint turns more than a little in one frame (${deg(most).toFixed(1)} degrees)`);
    assert.ok(w.at('Hand.L').subtract(before).length() < 3, 'and it hangs at his side again');
    w.dispose();
  },
  async 'the rifle grows out of the device into his hands when he aims the gun, not for the scanner, and folds away as he lowers it (S490)'() {
    const w = await real.kidWorld(), rifle = w.find('StreetRaider2_Rifle'), bone = w.find('Rifle');
    w.frames(10, () => { w.person.gunMode = true; });
    assert.equal(rifle.isEnabled(), false, 'the gun chosen, his arm down: nothing yet');
    w.frames(60, () => ways.scanner(w));
    assert.equal(rifle.isEnabled(), false, 'the scanner is the bare device');
    calm(w); w.frames(30);
    w.frames(9, () => ways.gun(w));
    assert.ok(rifle.isEnabled() && bone.scaling.x < 1, 'growing');
    w.frames(30, () => ways.gun(w));
    assert.ok(Math.abs(bone.scaling.x - 1) < 1e-3, 'fully out');
    calm(w); w.frames(60);
    assert.equal(rifle.isEnabled(), false, 'gone again');
    w.dispose();
  },
  async 'he fires only once his arm is up; each round leaves from the rifle\'s muzzle, and kicks him back and lets go again'() {
    const w = await real.kidWorld(), at = { x: 0, y: 0, z: 400 }, rig = { position: w.person.position, rotation: { y: 0 }, scaling: { x: 0.6 },
      turret: { position: { z: 0 }, rotation: w.person.rotation } };
    w.person.rotation.y = 0;
    const gun = createJeepGun(w.scene, rig, { gun: GUN, muzzle: () => w.explorer.muzzle(), onFire: () => w.explorer.shot() });
    const { flash } = w.explorer.state.rifle;
    let first = -1;
    gun.hold(at);
    for (let i = 0; i < 40 && first < 0; i++) { w.frames(1, () => ways.gun(w)); gun.update(16); if (gun.rounds.length) first = i; }
    assert.ok(first > 4 && first < 20, `the first round waits for his arm, but not long (${first} frames)`);
    const round = gun.rounds[0].mesh.position.clone(), muzzle = w.at('Muzzle');
    assert.ok(round.subtract(muzzle).length() < 14, 'it starts at the muzzle');
    assert.ok(Math.abs(round.y - muzzle.y) < 1.5 && Math.abs(round.x - muzzle.x) < 1.5);
    const still = w.at('Hand.L').z;
    w.frames(3, () => ways.gun(w));
    assert.ok(flash.isEnabled(), 'a flash at the muzzle');
    let back = 0;
    w.frames(6, () => { ways.gun(w); back = Math.max(back, still - w.at('Hand.L').z); });
    assert.ok(back > 0.5, `his arm is kicked back (${back.toFixed(2)})`);
    w.frames(30, () => ways.gun(w));
    assert.ok(Math.abs(w.at('Hand.L').z - still) < 0.6 && !flash.isEnabled(), 'and is steady again');
    calm(w); w.frames(2);
    w.frames(40);
    assert.equal(w.explorer.muzzle(), null, 'arm down: no firing');
    gun.dispose(); w.dispose();
  },
  async 'the building ball forms in his left hand, waits there while he walks, and leaves it forward and up as he throws (kit/ball-pose.js)'() {
    const w = await real.kidWorld(), ball = w.find('StreetRaider2_Ball'), walk = () => legs.running(w);
    w.person.rotation.y = 0; w.frames(20);
    assert.equal(ball.isEnabled(), false, 'no ball at first');
    w.explorer.ball.hold(); w.frames(60, walk);
    assert.ok(ball.isEnabled() && w.at('Ball').subtract(w.at('Hand.L')).length() < 8, 'in his hand');
    assert.ok(w.explorer.state.weights.Kid_Run > 0.9, 'and his legs run on');
    w.frames(20, () => legs.standing(w));
    let left = null;
    w.explorer.ball.throw(at => { left = at.clone(); });
    w.frames(14, () => legs.standing(w));
    assert.ok(left && left.y > w.person.position.y + 40 && left.z > w.person.position.z, 'it leaves in front of him, up high');
    assert.equal(ball.isEnabled(), false, 'and is gone from his hand');
    w.frames(80, () => legs.standing(w));
    assert.equal(w.explorer.state.ball.busy, false, 'he is himself again');
    left = null; w.explorer.ball.throw(at => { left = at; }); w.frames(60);
    assert.ok(left, 'thrown from nothing, it forms first');
    w.explorer.ball.hold(); w.frames(10); w.explorer.ball.drop(); w.frames(20);
    assert.equal(ball.isEnabled(), false, 'put away');
    w.dispose();
  },
};
let failures = 0;
for (const [name, test] of Object.entries(cases)) {
  try { await test(); } catch (error) { failures++; console.error(`not ok: ${name}\n${error.stack}`); }
}
console.log(`${Object.keys(cases).length - failures} of ${Object.keys(cases).length} passed`);
if (failures) process.exitCode = 1;
