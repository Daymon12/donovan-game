// Tests the jeep's chicken following him on foot (src/kit/site/follower.js, S186) from a new save: near the jeep it stays in
// its seat beside the wheel (never on the gun, S602); once he walks off it hops down and follows a little way behind; back at the
// jeep it hops in again, and if he gets in while it follows it hops in with him. The flocks are in src/kit/site/flock.js and src/kit/site/jeep-flock.js.
import { run, assert, TUNING, enter, newSave, home } from './helpers/station-world.mjs';

const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const steps = (place, n) => { for (let i = 0; i < n; i++) place.update(16); };
const own = save => save.chickens.find(c => c.id === 'jeep');
// He gets in and straight out again, beside the jeep.
function outBesideJeep() {
  const world = enter(), { s, place } = world, kit = s.jeepKit;
  kit.board();
  steps(place, 2);
  kit.leave();
  steps(place, 30);
  return { ...world, kit, jeep: kit.jeep };
}
const walkTo = ({ s, place }, x, z, n = 300) => { s.walker.goTo({ x, z }); steps(place, n); };

run({
  'a new save keeps the jeep\'s chicken in its seat, saved as the jeep\'s, until he has ridden in it (S186, G9)': () => {
    const { save, s, place } = enter();
    assert.equal(own(save).at, 'jeep');
    steps(place, 200);
    assert.ok(far(s.player.position, s.jeepKit.jeep.position) > TUNING.follow.leave, 'he starts away from the jeep');
    assert.equal(s.jeepKit.jeep.henSeat, 'passenger', 'and it waits in its seat');
  },
  'young hens chase their own rank-five leader while the Force moves it': () => {
    const save = newSave(), station = home.homeOf(save);
    const roam = { station: station.id, x: -80, z: -155 };
    save.chickens.push({ id: 'leader', xp: 18, at: 'station', roam },
      { id: 'young', xp: 1, at: 'station', roam: { ...roam, leader: 'leader', x: -105 } });
    const { s, gesture, moveTo, place } = enter(save);
    const young = s.followers.node('young'), player = { x: s.player.position.x, z: s.player.position.z };
    gesture('hold', s.followers.node('leader'));
    assert.equal(s.force.active, true);
    assert.equal(save.hands?.who, 'leader');
    const floating = s.cargo.nodes().find(n => n.kind === 'held'), goal = { x: 205, z: -340 };
    const before = far(young.position, goal);
    moveTo(floating, goal.x, goal.z);
    steps(place, 160);
    assert.ok(floating.position.y > 45 && far(floating.position, goal) < 3);
    assert.equal(far(s.player.position, player), 0);
    assert.ok(far(young.position, goal) < before - 120, 'the flock follows the floating leader while the player stands still');
  },
  'near the jeep it stays in its seat; when he walks off it hops down and follows him a little way behind (S186)': () => {
    const world = outBesideJeep(), { s, place, kit, jeep, save } = world;
    assert.equal(jeep.henSeat, 'passenger', 'out beside the jeep: the chicken stays in');
    assert.equal(s.followers.has('jeep'), false);
    steps(place, 100);
    assert.equal(jeep.henSeat, 'passenger', 'still there while he stays close');
    const { x, z } = jeep.position;
    walkTo(world, x - 350, z - 200);
    assert.equal(jeep.henSeat, null, 'he walked off: it is out');
    assert.equal(s.followers.has('jeep'), true, 'and follows him');
    const hen = s.followers.nodes()[0];
    assert.ok(far(hen.position, s.player.position) < TUNING.follow.roamR + TUNING.follow.gap);
    const at = { x: hen.position.x, z: hen.position.z };
    let roamed = false;
    for (let i = 0; i < 6; i++) {
      steps(place, 120);
      roamed ||= far(at, hen.position) > 5;
    }
    assert.ok(roamed, 'the veteran wanders once the player stands still');
    assert.equal(own(save).at, 'jeep', 'still saved as the jeep\'s chicken');
  },
  'a chicken left behind catches up before it wanders: he stops while it is still far, and it comes on at its follow pace (S186, B52)': () => {
    const world = outBesideJeep(), { s, place, jeep } = world, to = { x: jeep.position.x - 350, z: jeep.position.z - 200 }, T = TUNING.follow;
    s.walker.goTo(to);
    for (let i = 0; i < 600 && far(s.player.position, to) > 2; i++) place.update(16);
    const blocked = s.blockers.blocked;
    s.blockers.blocked = (x, z) => far({ x, z }, s.player.position) < T.roamR + 1 || blocked(x, z); // (every wander spot is taken)
    steps(place, Math.ceil(T.settleMs / 16) + 2); // (he has stood long enough for a chicken beside him to start wandering)
    const hen = s.followers.nodes()[0], d = far(hen.position, s.player.position), p = s.player.position;
    hen.position.x = p.x + (hen.position.x - p.x) * (T.roamR + T.gap + 20) / d; // (it hopped off later still)
    hen.position.z = p.z + (hen.position.z - p.z) * (T.roamR + T.gap + 20) / d;
    assert.ok(far(hen.position, p) > T.roamR + T.gap, 'it hopped off late and is still behind');
    steps(place, 60);
    assert.ok(far(hen.position, s.player.position) < T.roamR + T.gap, 'it caught up instead of strolling off from back there');
  },
  'back at the jeep it hops in again (S186)': () => {
    const world = outBesideJeep(), { s, place, jeep } = world, { x, z } = jeep.position;
    walkTo(world, x - 350, z - 200);
    assert.equal(s.followers.has('jeep'), true);
    walkTo(world, x - 58, z, 500);
    assert.ok(far(s.player.position, jeep.position) < TUNING.follow.back, 'he is back by the jeep');
    steps(place, 300);
    assert.equal(s.followers.has('jeep'), false, 'it is not following any more');
    assert.equal(jeep.henSeat, 'passenger', 'it is back in its seat');
  },
  'he gets in while it follows: it hops in with him, beside him and never on the gun (S186, S602)': () => {
    const world = outBesideJeep(), { s, kit, jeep, tap } = world, { x, z } = jeep.position;
    walkTo(world, x - 350, z - 200);
    assert.equal(s.followers.has('jeep'), true);
    tap(jeep);
    assert.equal(kit.driving, true, 'he is in');
    assert.equal(s.followers.has('jeep'), false);
    assert.equal(jeep.henSeat, 'passenger', 'the chicken sits beside him');
    assert.equal(kit.seats.rider('gunner'), null, 'nobody on the gun');
    assert.equal(kit.gun.firing, false, 'which never fires by itself');
  },
  'two rank-five chickens with the driver: one sits beside him, the other rides in the trailer, and a second player takes the gun': () => {
    const save = newSave(), station = home.homeOf(save), parked = enter(save).s.jeepKit.jeep.position;
    const roam = { station: station.id, x: parked.x - 95, z: parked.z };
    save.chickens.push({ id: 'ace', xp: 18, at: 'station', roam });
    const { s, place } = enter(save), kit = s.jeepKit;
    kit.board();
    const spot = TUNING.trailerParking;
    kit.drive.place(spot.x, spot.z + 90, spot.turn);
    assert.ok(s.trailer.hitch());
    s.followers.node('ace').position.set(spot.x - 80, 0, spot.z + 85);
    steps(place, 3);
    assert.equal(kit.seats.seatOf('hen'), 'passenger');
    assert.equal(kit.seats.seatOf('ace'), null, 'no seat for the second');
    assert.equal(s.jeepFlock.inTrailer('ace'), true, 'it rides in the trailer');
    assert.equal(kit.seats.board('guest'), 'gunner');
    steps(place, 3);
    assert.equal(kit.seats.seatOf('hen'), 'passenger');
    assert.equal(s.jeepFlock.inTrailer('ace'), true);
  },
  'a close young hen can hop into the stopped trailer, and a far one gives up after a long drive': () => {
    const save = newSave(), station = home.homeOf(save), start = enter(save).s.jeepKit.jeep.position;
    const roam = { station: station.id, x: start.x - 700, z: start.z, leader: 'jeep' };
    save.chickens.push({ id: 'close', xp: 0, at: 'station', roam: { ...roam } }, { id: 'far', xp: 0, at: 'station', roam: { ...roam } });
    const { s, place } = enter(save), kit = s.jeepKit;
    kit.board();
    const spot = TUNING.trailerParking;
    kit.drive.place(spot.x, spot.z + 90, spot.turn);
    assert.ok(s.trailer.hitch());
    const close = s.trailer.towPoint(21);
    s.followers.node('close').position.set(close.x, 0, close.z);
    steps(place, 2);
    assert.equal(s.jeepFlock.inTrailer('close'), true);
    assert.equal(s.jeepFlock.inTrailer('far'), false);
    for (let i = 0; i < 70; i++) {
      kit.jeep.position.x += 12;
      s.jeepFlock.update(100);
    }
    assert.equal(save.chickens.find(c => c.id === 'far').roam.leader, undefined);
    assert.ok(s.followers.has('far'), 'the escaped chicken stays in the world');
  },
});
