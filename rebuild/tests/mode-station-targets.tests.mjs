// Tests the station's practice targets (src/modes/station/targets.js) with the jeep's chicken gunner, from a new save: three targets
// stand on the floor and are solid (S189); in the jeep the chicken shoots the nearest, a tap on another makes it shoot that one and
// never steers the jeep there (S185); a few hits break a target and it comes back after a while.
import { run, assert, TUNING, enter } from './helpers/station-world.mjs';

const steps = (place, n) => { for (let i = 0; i < n; i++) place.update(16); };
// Into the jeep, parked a little way from target i (the jeep faces +z, the targets stand near the front wall).
function drive(world, i) {
  const { s } = world, kit = s.jeepKit, jeep = kit.jeep;
  kit.board();
  world.place.update(16); // (straight in: walking over takes long enough for the chicken to shoot a target from the parking square)
  assert.equal(kit.driving, true, 'in the jeep');
  const t = s.targets.list()[i];
  jeep.position.set(t.x, 0, t.z + 200);
  kit.drive.stop();
  return { kit, jeep, t };
}

run({
  'three targets stand on the station floor, and he cannot walk through one (S189)': () => {
    const { s, byKind } = enter();
    assert.equal(s.targets.list().length, 3);
    assert.equal(byKind('target').length, 3, 'three of them in the scene');
    const [x, z] = TUNING.targets.at[0];
    assert.ok(s.blockers.blocked(x, z), 'solid');
    assert.ok(!s.blockers.blocked(x + TUNING.targets.r + 30, z), 'only where it stands');
  },
  'in the jeep the chicken shoots the nearest target; a few hits break it and it comes back after a while (S189)': () => {
    const world = enter(), { s, place } = world, { kit, t } = drive(world, 1);
    assert.equal(kit.gun.auto, true, 'the chicken is on the gun');
    steps(place, 400);
    assert.equal(s.targets.list().includes(t), false, 'shot until it broke');
    assert.equal(t.node.enabled, false, 'and it is gone');
    const [x, z] = TUNING.targets.at[1];
    assert.ok(!s.blockers.blocked(x, z), 'nothing solid left where it stood');
    let waited = 0;
    while (!t.node.enabled && waited < TUNING.targets.backMs * 2) { place.update(16); waited += 16; }
    assert.ok(waited > TUNING.targets.backMs / 2, 'gone for a while');
    assert.equal(s.targets.list().includes(t), true, 'then it comes back');
    assert.equal(t.node.enabled, true);
  },
  'a tap on a target in the jeep: the chicken shoots that one, and the jeep does not drive there (S185)': () => {
    const world = enter(), { s, place, scene } = world, { kit, jeep } = drive(world, 0);
    const [near, , far] = s.targets.list(); // (the jeep is by the first; the third is across the room)
    jeep.position.set(near.x + 150, 0, near.z + 120); // (between the first two, nearest the first)
    const parked = { x: jeep.position.x, z: jeep.position.z };
    const second = s.targets.list()[1];
    const mesh = scene.meshes.find(m => m.parent === second.node);
    scene.pickResult = { hit: true, pickedMesh: mesh, pickedPoint: { x: second.x, y: 30, z: second.z } };
    s.actions.handle({ type: 'tap', x: 5, y: 5 });
    steps(place, 30);
    assert.ok(kit.gun.focused === second, 'the chicken takes aim at the one tapped');
    assert.ok(Math.hypot(jeep.position.x - parked.x, jeep.position.z - parked.z) < 2, 'the jeep stays where it is');
    assert.equal(kit.driving, true, 'he is still driving');
    for (let i = 0; i < 300 && s.targets.list().includes(second); i++) place.update(16);
    assert.ok(!s.targets.list().includes(second), 'it shoots the one tapped until it breaks');
    assert.equal(near.hits, 0, 'not the nearest meanwhile');
    assert.equal(far.hits, 0, 'nor one out of range');
    steps(place, 200);
    assert.ok(near.hits > 0, 'then back to the nearest');
  },
});
