// Tests the jeep's chicken following him on foot (src/modes/station/follower.js, S186) from a new save: near the jeep it stays on
// the gun; once he walks off it hops down and follows a little way behind; back at the jeep it hops onto the gun again, and if he
// gets in while it follows it hops in with him. Wherever it goes it stays saved as the jeep's (G9).
import { run, assert, TUNING, enter } from './helpers/station-world.mjs';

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
  'a new save keeps the jeep\'s chicken on the gun, saved as the jeep\'s, until he has ridden in it (S186, G9)': () => {
    const { save, s, place } = enter();
    assert.equal(own(save).at, 'jeep');
    steps(place, 200);
    assert.ok(far(s.player.position, s.jeepKit.jeep.position) > TUNING.follow.leave, 'he starts away from the jeep');
    assert.equal(s.jeepKit.jeep.henSeat, 'gunner', 'and it waits on the gun');
  },
  'near the jeep it stays on the gun; when he walks off it hops down and follows him a little way behind (S186)': () => {
    const world = outBesideJeep(), { s, place, kit, jeep, save } = world;
    assert.equal(jeep.henSeat, 'gunner', 'out beside the jeep: the chicken stays on the gun');
    assert.equal(s.followers.has('jeep'), false);
    steps(place, 100);
    assert.equal(jeep.henSeat, 'gunner', 'still there while he stays close');
    const { x, z } = jeep.position;
    walkTo(world, x - 350, z - 200);
    assert.equal(jeep.henSeat, null, 'he walked off: it is off the gun');
    assert.equal(s.followers.has('jeep'), true, 'and follows him');
    steps(place, 300);
    const hen = s.followers.nodes()[0];
    const d = far(hen.position, s.player.position);
    assert.ok(d < TUNING.follow.gap + TUNING.follow.slack + 5 && d > 10, `a little way behind him (${d | 0})`);
    assert.equal(own(save).at, 'jeep', 'still saved as the jeep\'s chicken');
    assert.equal(kit.gun.auto, false, 'nobody on the gun');
  },
  'back at the jeep it hops onto the gun again (S186)': () => {
    const world = outBesideJeep(), { s, place, jeep } = world, { x, z } = jeep.position;
    walkTo(world, x - 350, z - 200);
    assert.equal(s.followers.has('jeep'), true);
    walkTo(world, x - 58, z, 500);
    assert.ok(far(s.player.position, jeep.position) < TUNING.follow.back, 'he is back by the jeep');
    steps(place, 300);
    assert.equal(s.followers.has('jeep'), false, 'it is not following any more');
    assert.equal(jeep.henSeat, 'gunner', 'it is back on the gun');
  },
  'he gets in while it follows: it hops in with him and takes the gun (S186)': () => {
    const world = outBesideJeep(), { s, kit, jeep, tap } = world, { x, z } = jeep.position;
    walkTo(world, x - 350, z - 200);
    assert.equal(s.followers.has('jeep'), true);
    tap(jeep);
    assert.equal(kit.driving, true, 'he is in');
    assert.equal(s.followers.has('jeep'), false);
    assert.equal(jeep.henSeat, 'gunner', 'the chicken is on the gun');
    assert.equal(kit.gun.auto, true, 'and shoots by itself');
  },
});
