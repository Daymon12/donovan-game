// Tests the cruiser in the station (src/kit/site/cruiser.js, src/kit/cruiser.js, src/kit/site/ridden.js, S494): he walks round to its
// left and gets on as in the owner's animation, it leans into its turns, a tap gets him off, and it stays where it was left.
import { run, assert, enter, home, TUNING } from './helpers/station-world.mjs';
import { CRUISER, leanOf } from '../src/kit/cruiser.js';
import { ridden, rides } from '../src/kit/site/ridden.js';

const T = TUNING.cruiser, step = (place, n, each = () => {}) => { for (let i = 0; i < n; i++) { each(i); place.update(16); } };
const until = (place, test, most = 900) => { let n = 0; while (!test() && n++ < most) place.update(16); return test(); };
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function riding() {
  const world = enter(), { s, place } = world;
  assert.ok(s.cruiser.board());
  assert.ok(until(place, () => s.cruiser.riding));
  return { ...world, kit: s.cruiser };
}

run({
  'a tap with his leg half over gets him off again from there, not once he has sat down': () => {
    const { s, place, gesture } = enter(), kit = s.cruiser;
    kit.board();
    until(place, () => s.player.riding.at > 0.5);
    gesture('tap', kit.node);
    let most = 0;
    for (let i = 0; i < 300 && kit.driving; i++) { most = Math.max(most, s.player.riding.at); place.update(16); }
    assert.ok(!kit.driving && most < 1, `it runs back from where he was (${most.toFixed(2)})`);
  },
  'a tap walks him to it, from either side, and he gets on at the pace of the animation': () => {
    for (const side of [-1, 1]) {
      const { s, tap, place } = enter(), kit = s.cruiser, { x, z } = kit.node.position;
      s.player.position.set(x + side * 90, 0, z + 20);
      place.update(16);
      kit.walkTo();
      assert.ok(until(place, () => kit.driving), `from ${side < 0 ? 'the left' : 'the right'}: he gets on`);
      assert.equal(ridden(s), kit);
      assert.ok(s.player.isEnabled(), 'it is him on it, no stand-in');
      assert.deepEqual([s.player.position.x, s.player.position.z], [x, z], 'at the bike\'s middle: the animation brings him onto the seat');
      const { slide } = s.player.riding;
      assert.ok(Math.hypot(slide.x, slide.z) < 40, `he starts near where he walked up (${Math.hypot(slide.x, slide.z).toFixed(0)})`);
      let frames = 0, last = s.player.riding.at;
      while (!kit.riding && frames++ < 400) { place.update(16); assert.ok(s.player.riding.at >= last); last = s.player.riding.at; }
      assert.ok(Math.abs(frames * 16 - T.onMs) < 120, `${frames * 16} ms`);
      tap(kit.node, { x, y: 20, z: z + 10 });
      assert.ok(!kit.driving, 'a tap on it and he is off again');
    }
  },
  'it stays put until his foot is on the peg; from then the stick drives it, and he finishes getting on as it goes': () => {
    const { s, place, scene } = enter(), kit = s.cruiser, { x, z } = kit.node.position;
    scene.activeCamera = { getTarget: () => ({ x: 0, y: 0, z: 0 }), position: { x: 0, y: 500, z: -500 } };
    kit.board();
    s.stick.down(0, 0); s.stick.move(0, -60);
    while (s.player.riding.at < T.drivesAt - 0.02) { place.update(16); assert.equal(flat(kit.node.position, { x, z }), 0, 'his foot is still on the floor'); }
    assert.ok(Math.abs(T.drivesAt - 16 / 55) < 0.01, 'the owner\'s Plant marker: frame 17 of 1 to 56');
    step(place, 25);
    assert.ok(kit.node.position.z > z + 5 && !kit.riding, 'under way with him half on');
    assert.ok(s.player.riding.at > T.drivesAt && flat(s.player.position, kit.node.position) < 1e-9, 'he goes with it, still getting on');
    assert.ok(until(place, () => kit.riding), 'and sits down on the way');
    step(place, 20);
    assert.ok(kit.node.position.z > z + 40, 'away from the camera, the way the stick is pushed');
    assert.ok(flat(s.player.position, kit.node.position) < 1e-9);
    s.stick.up();
    assert.equal(s.scannerStick.ready(), true, 'the scanner works from the seat');
  },
  'it leans into a turn, left and right, up to the owner\'s lean, and stands up again going straight': () => {
    for (const side of [-1, 1]) {
      const { place, kit, s } = riding(), node = kit.node;
      kit.drive.place(0, -380, 0);
      step(place, 50, () => kit.steer({ x: node.position.x, z: node.position.z + 400 }));
      assert.ok(Math.abs(kit.lean) < 0.02, 'straight on: upright');
      let most = 0;
      step(place, 45, () => { const a = node.rotation.y + side * 1.2;
        kit.steer({ x: node.position.x + Math.sin(a) * 400, z: node.position.z + Math.cos(a) * 400 }); most = Math.max(most, side * kit.lean); });
      assert.ok(most > 0.7 && most <= 1, `turning ${side < 0 ? 'left' : 'right'} it leans that way (${most.toFixed(2)})`);
      assert.equal(Math.sign(s.player.riding.lean), side, 'and he looks that way');
      assert.ok(side * node.bank.rotation.z < -0.2, 'the bike tips to that side');
      assert.ok(Math.abs(s.player.riding.tip.turn - node.bank.rotation.z) < 1e-9, 'he tips exactly with it');
      const ahead = { x: node.position.x + Math.sin(node.rotation.y) * 200, z: node.position.z + Math.cos(node.rotation.y) * 200 };
      step(place, 90, () => kit.steer(ahead));
      assert.ok(Math.abs(kit.lean) < 0.1, 'and comes upright');
    }
    assert.ok(Math.abs(leanOf(1).turn + CRUISER.lean) < 1e-9 && leanOf(0).y === 0);
  },
  'its nose lifts a little as he speeds up, with him on it, more on a boost, and settles again at a steady speed': () => {
    const { place, kit, s } = riding(), node = kit.node;
    kit.drive.place(0, -380, 0);
    const go = (n, each = () => {}) => step(place, n, () => { kit.steer({ x: 0, z: node.position.z + 400 }); each(); });
    let most = 0;
    go(28, () => { most = Math.max(most, -node.bank.rotation.x); });
    assert.ok(most > T.nose * 0.6 && most <= T.nose * T.noseBoost + 1e-9, `up by ${(most * 180 / Math.PI).toFixed(1)} degrees`);
    assert.ok(Math.abs(s.player.riding.tip.pitch - node.bank.rotation.x) < 1e-9, 'he tips with it');
    const front = leanOf(0, T.nose), y = z => front.y + CRUISER.pivot * Math.cos(T.nose) + z * Math.sin(T.nose) - CRUISER.pivot;
    assert.ok(y(40) > 4 && Math.abs(y(-CRUISER.back)) < 0.6, 'the front goes up, the back stays where it is');
    go(60);
    assert.ok(-node.bank.rotation.x < T.nose * 0.15, 'level again once he is at speed');
    step(place, 120);
    assert.ok(Math.abs(node.bank.rotation.x) < 0.01, 'and it does not dip when he lets go');
  },
  'a tap on it or on him gets him off at its side, and it is kept where it stands; a double tap boosts instead': () => {
    const { s, save, place, gesture, kit } = riding();
    kit.drive.place(-150, -330, 0.5);
    gesture('doubleTap', s.player);
    assert.ok(kit.riding && kit.drive.boosting, 'boosted, still on');
    step(place, 250);
    const { x, z } = kit.node.position, turn = kit.node.rotation.y;
    gesture('tap', s.player);
    assert.ok(until(place, () => !kit.driving));
    assert.equal(s.player.riding, null);
    assert.ok(!s.player.seated && flat(s.player.position, { x, z }) > T.solid, 'beside it, not in it');
    assert.deepEqual(home.homeOf(save).cruiser.at, { x, z, turn });
    step(place, 30);
    assert.ok(flat(kit.node.position, { x, z }) < 1e-6);
    const before = { ...s.player.position };
    s.walker.goTo({ x: before.x - 60, z: before.z });
    step(place, 60);
    assert.ok(flat(s.player.position, before) > 30, 'and he can walk off');
  },
  'a tap on its parking space brings it home, and the Force snaps it square onto it': () => {
    const { s, save, tap, place, gesture, moveTo, setDown } = enter(), pad = s.layout.parkingOf('cruiser'), kit = s.cruiser;
    s.station.cruiser.at = { x: pad.x - 200, z: pad.z + 120, turn: 1 };
    step(place, 1);
    tap(s.parkingPads.nodeOf('cruiser'), { x: pad.x, y: 0, z: pad.z });
    step(place, 500);
    assert.ok(flat(kit.node.position, pad) < 1);
    assert.deepEqual(home.homeOf(save).cruiser, { at: null });
    s.station.cruiser.at = { x: pad.x - 200, z: pad.z + 120, turn: 1 };
    step(place, 1);
    gesture('hold', kit.node);
    assert.ok(kit.floating && !kit.board(), 'in the air he cannot get on');
    moveTo(kit.node, pad.x + 30, pad.z + 20);
    setDown();
    step(place, 5);
    assert.deepEqual(home.homeOf(save).cruiser, { at: null });
  },
  'one vehicle at a time: on the cruiser he cannot get on the tractor, nor the other way round': () => {
    const { s } = riding();
    assert.equal(s.tractor.board(), false);
    const other = enter();
    other.s.tractor.board();
    assert.equal(other.s.cruiser.board(), false);
    assert.equal(rides(other.s).length, 2);
  },
});
