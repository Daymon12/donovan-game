// Tests the station jeep's seats (src/kit/site/jeep.js) with the station test world: he climbs out on the side of the seat
// he is in (S182), on a tap on the jeep (S363); the jeep's own chicken is a military veteran on the gun (S618), so a
// long press on the jeep (S363) swaps it to the wheel and him to the gun, where a tap still drives and a hold fires the gun at the
// finger, and another long press swaps them back (S183). At the wheel in gun mode the right thumbstick fires the UTV's turret (S388, S602).
import { run, assert, TUNING, enter } from './helpers/site-world.mjs';

// Where he stands in the jeep's own frame: x to its right, z ahead.
const local = (jeep, p) => {
  const dx = p.x - jeep.position.x, dz = p.z - jeep.position.z, yaw = jeep.rotation.y;
  return { x: Math.cos(yaw) * dx - Math.sin(yaw) * dz, z: Math.sin(yaw) * dx + Math.cos(yaw) * dz };
};

run({
  'he climbs out on the side of his seat: from the wheel on the left, from the gun on the right by the gun (S182)': () => {
    const { s, tap, gesture } = enter();
    const kit = s.jeepKit, jeep = kit.jeep;
    tap(jeep);
    assert.equal(kit.seat, 'driver');
    gesture('tap', jeep); // (a tap on the jeep gets him out, S363; one tap, not two quick ones, which boost it)
    const out = local(jeep, s.player.position);
    assert.ok(out.x < -TUNING.jeep.solid, 'out of the driver seat on the left');
    assert.ok(out.z > 0, 'beside the seat, ahead of the middle');
    kit.seats.rider('gunner').rank = 0; // (a young chicken: he goes on the gun alone)
    tap(jeep);
    kit.switchSeat();
    assert.equal(kit.seat, 'gunner');
    gesture('tap', jeep);
    const down = local(jeep, s.player.position);
    assert.ok(down.x > TUNING.jeep.solid, 'off the gun on the right');
    assert.ok(down.z < -20, 'back by the gun');
  },
  'a veteran chicken swaps to the wheel: a tap drives, a hold fires the gun at the finger; a long press on the jeep swaps back (S183, S363)': () => {
    const { s, scene, place, tap, gesture } = enter();
    const kit = s.jeepKit, jeep = kit.jeep, floor = scene.meshes.find(m => m.name === 'floor');
    const step = n => { for (let i = 0; i < n; i++) place.update(16); };
    const point = at => { scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x: at.x, y: 0, z: at.z } }; };
    assert.equal(jeep.henSeat, 'gunner', 'the chicken rides on the gun');
    tap(jeep);
    gesture('hold', jeep);
    assert.equal(kit.seat, 'gunner', 'a long press on the jeep: he takes the gun');
    assert.equal(jeep.henSeat, 'driver', 'and the chicken takes the wheel');
    assert.equal(kit.chickenDrives, true);
    const start = { x: jeep.position.x, z: jeep.position.z }, to = { x: start.x - 150, z: start.z - 120 };
    point(to);
    s.actions.handle({ type: 'tap', x: 5, y: 5 });
    step(600);
    assert.ok(Math.hypot(jeep.position.x - to.x, jeep.position.z - to.z) < 40, 'a tap on the floor: the chicken drives there');
    const parked = { x: jeep.position.x, z: jeep.position.z };
    point({ x: parked.x + 300, z: parked.z });
    s.actions.handle({ type: 'hold', x: 5, y: 5 });
    step(60);
    assert.ok(Math.hypot(jeep.position.x - parked.x, jeep.position.z - parked.z) < 2, 'a hold does not drive it');
    assert.equal(kit.gun.firing, true, 'it fires the gun');
    assert.ok(kit.gun.rounds.length >= 1, 'rounds fly');
    s.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    step(2);
    assert.equal(kit.gun.firing, false, 'let go: the gun stops');
    gesture('hold', jeep);
    assert.equal(kit.seat, 'driver', 'a long press on the jeep swaps them back: he drives');
    assert.equal(jeep.henSeat, 'gunner', 'the chicken is back on the gun');
    assert.equal(kit.gun.firing, false, 'and with no enemy near it holds fire');
  },
  'the military chicken on the gun shoots an enemy near by itself, and looks where it aims; moved off the gun, it does not (S618)': () => {
    const { s, place, tap } = enter(), kit = s.jeepKit, jeep = kit.jeep, hits = [];
    s.enemies = () => [{ x: jeep.position.x + 200, z: jeep.position.z, r: 30, hit: () => hits.push(1) }];
    tap(jeep);
    for (let i = 0; i < 150; i++) place.update(16);
    assert.ok(hits.length >= 1, 'it hit the enemy with nobody holding the gun');
    assert.ok(Math.abs(jeep.hen.rotation.y - jeep.turret.rotation.y) < 1e-6, 'it looks where the gun aims');
    kit.seats.board('guest'); // (a second player takes the gun: the chicken sits beside the driver)
    place.update(16);
    assert.equal(kit.seats.seatOf('hen'), 'passenger');
    assert.equal(kit.gun.firing, false, 'the gun is his now');
  },
  'at the wheel in gun mode, the right thumbstick fires the UTV’s turret; not on foot, not in probe mode, nor with a person on it (S388, S602)': () => {
    const { s, tap } = enter();
    const kit = s.jeepKit, jeep = kit.jeep, pad = name => s.hands.pads.find(p => p.name === name);
    pad('gun').down();
    assert.equal(s.gunStick.ready(), false, 'on foot: no turret stick');
    tap(jeep);
    assert.equal(kit.seat, 'driver');
    assert.equal(s.gunStick.ready(), true, 'at the wheel: the right stick aims the turret');
    assert.equal(s.forceStick.ready(), false, 'and the Force stick stays down');
    pad('probe').down();
    assert.equal(s.gunStick.ready(), false, 'probe mode: the right stick is the scanner');
    pad('gun').down();
    kit.seats.board('guest');
    assert.equal(s.gunStick.ready(), false, 'a second player on the gun fires it instead');
  },
});
