// The cruiser (S494), his hover bike, a vehicle of its own in the station. A tap on it walks him round to its left side and he gets on as
// in the owner's animation; he drives it like the jeep (kit/jeep.js createSteering and createDrive), and it leans into each turn with
// him, his head turned that way. Driving, a tap on it gets him off (the animation backward), a double tap boosts it; on foot a long
// press lifts it with the Force. Where it stands is the save's (core/cruiser.js). createSiteCruiser(scene, s, game, walker) gives its kit.
import { createDrive, createSteering } from '../jeep.js';
import { CRUISER, leanOf, makeCruiser } from '../cruiser.js';
import { clearExit } from '../collide.js';
import { placeCruiser } from '../../core/cruiser.js';
import { createGrid } from '../grid.js';
import { TUNING as GESTURES } from '../controls/gestures.js';
import { TUNING } from './tuning.js';

const T = TUNING.cruiser, body = { half: CRUISER.half, front: CRUISER.front, rear: CRUISER.rear };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export function createSiteCruiser(scene, s, game, walker) {
  const { save, station, player } = s, node = makeCruiser(scene), outline = createGrid(scene, 'cruiserSquare', s.root ?? null);
  node.parent = s.root ?? null;
  const pad = () => s.layout.parkingOf('cruiser'), here = () => !!station.cruiser;
  let state = 'parked', at = 0, lean = 0, clock = 0, heading = 0, leaving = null, slide = null; // (state: parked, on, riding or off)
  let nose = 0, pace = 0; // (how far its nose is up, and how fast it was going)
  let floating = false, checking = false, homing = 0;
  const driving = () => state !== 'parked';
  const steers = () => state === 'riding' || (state === 'on' && at >= T.drivesAt); // (from his foot on the peg on)
  const nearPad = (x, z, reach) => { const to = pad(); return Math.hypot(x - to.x, z - to.z) <= reach; };
  // A place in the bike's own frame (x to its right, z ahead) on the floor.
  const beside = ([x, z]) => {
    const c = Math.cos(node.rotation.y), t = Math.sin(node.rotation.y);
    return { x: node.position.x + x * c + z * t, z: node.position.z - x * t + z * c };
  };
  const corners = [-1, 1].flatMap(u => [[u * body.half, body.front], [u * body.half, 0], [u * body.half, -body.rear]]);
  const clear = test => { checking = true; const ok = test(); checking = false; return ok; }; // (its own solid lets it through)
  function fits(x, z, turn) {
    if (s.vehicleRoom?.(x, z, turn, body) === false) return false;
    const c = Math.cos(turn), t = Math.sin(turn);
    return clear(() => corners.every(([u, v]) => !s.blockers.blocked(x + c * u + t * v, z - t * u + c * v)));
  }
  const drive = createDrive(node, { canDrive: fits, tuning: { speed: T.speed, boost: T.boost, turn: T.turn, accel: T.accel, brake: T.brake } });
  const steering = createSteering(node, drive, { rear: body.rear, l: body.front + body.rear });
  function pose() {
    node.setEnabled(here());
    if (!here() || driving() || floating || homing) return;
    const to = station.cruiser.at ?? pad();
    drive.place(to.x, to.z, to.turn);
    node.position.y = 0;
  }
  // He sits on it: the player himself, at its middle, shown by the owner's clips (kit/ride-pose.js).
  function carry() {
    player.position.set(node.position.x, 0, node.position.z);
    player.rotation.y = node.rotation.y;
    const tip = leanOf(lean, nose), k = Math.max(0, 1 - at * T.onMs / T.slideMs);
    player.riding = { at, lean, tip: { ...tip, y: tip.y + bob() }, slide: slide && { ...slide, k } };
  }
  const bob = () => Math.sin(clock / T.bobMs) * T.bob;
  function getOff() {
    state = 'parked';
    Object.assign(player, { riding: null, seated: false, rider: false, carrier: null });
    const to = beside(T.stand), shut = s.blockers.blocked(to.x, to.z);
    const exit = shut ? clearExit(s.blockers, node.position, node.rotation.y, -T.solid * 1.6, 0) : to;
    if (exit) player.position.set(exit.x, s.footAt?.(exit.x, exit.z) ?? 0, exit.z);
    const { x, z } = node.position, onPad = nearPad(x, z, Math.max(pad().w, pad().d) / 2);
    placeCruiser(save, station, onPad ? null : { x, z, turn: node.rotation.y });
    game.keep();
    pose();
  }
  // Getting on or off, at the owner's pace.
  function step(dtMs) {
    if (state === 'on') { at = Math.min(1, at + dtMs / T.onMs); if (at === 1) [state, slide] = ['riding', null]; }
    if (state === 'off') { at = Math.max(0, at - dtMs / T.offMs); if (at === 0) getOff(); }
    if (leaving !== null && (leaving -= dtMs) <= 0) { leaving = null; api.leave(); }
  }
  // It leans as hard as it turns, at speed, easing there as in the owner's animation (half a second to the peak), and its nose lifts
  // while it speeds up.
  function tilt(dtMs) {
    const turned = wrap(node.rotation.y - heading) / Math.max(1, dtMs) * 1000;
    heading = node.rotation.y;
    const quick = Math.min(1, drive.speed / (T.speed * 0.3)) * (drive.reversing ? -1 : 1);
    const want = steers() ? Math.max(-1, Math.min(1, turned / T.leanAt)) * quick : 0;
    const gas = steers() && !drive.reversing ? (drive.speed - pace) / Math.max(1, dtMs) * 1000 / T.accel : 0; // (1: speeding up all it can)
    const up = Math.max(0, Math.min(drive.boosting ? T.noseBoost : 1, gas)) * T.nose, rise = dtMs / T.noseMs * T.nose;
    pace = drive.speed;
    nose += Math.max(-rise / 2, Math.min(rise, up - nose)); // (it comes down more gently than it goes up)
    lean += Math.max(-dtMs / T.leanMs, Math.min(dtMs / T.leanMs, want - lean));
    node.lean(lean, bob(), nose);
  }
  function home(dtMs) {
    if (!driving()) drive.update(dtMs);
    homing = Math.max(0, homing - dtMs);
    if (drive.moving && homing) return;
    homing = 0;
    const to = pad();
    drive.place(to.x, to.z, to.turn);
    placeCruiser(save, station, null);
    game.keep();
  }
  s.blockers.add({ node, get x() { return node.position.x; }, get z() { return node.position.z; }, r: T.solid, h: 30,
    open: () => checking || floating || driving() || !here() });

  const api = {
    node, drive,
    position: () => ({ x: node.position.x, z: node.position.z, turn: node.rotation.y }),
    get driving() { return driving(); },
    get riding() { return state === 'riding'; },
    get floating() { return floating; },
    get lean() { return lean; },
    // He walks round to its left side (behind it, from the right) and gets on there.
    walkTo() {
      const side = beside(T.beside), behind = beside(T.behind), p = player.position;
      const right = (p.x - node.position.x) * Math.cos(node.rotation.y) - (p.z - node.position.z) * Math.sin(node.rotation.y) > 0;
      const shut = [side, ...(right ? [behind] : [])].some(q => s.blockers.blocked(q.x, q.z));
      return walker.goTo(shut ? node.position : side, () => api.board(), right && !shut ? [behind] : []);
    },
    board() {
      if (driving() || floating || homing || !here() || save.hands || s.jeepKit.driving || s.tractor.driving) return false;
      const to = beside(T.stand), p = player.position, dx = p.x - to.x, dz = p.z - to.z, c = Math.cos(node.rotation.y), t = Math.sin(node.rotation.y);
      slide = { x: dx * c - dz * t, z: dx * t + dz * c, turn: wrap(player.rotation.y - node.rotation.y) };
      [state, at, lean, heading, leaving] = ['on', 0, 0, node.rotation.y, null];
      walker.stop();
      Object.assign(player, { seated: true, rider: true, carrier: node }); // (a tap on him is a tap on the bike, B75)
      carry();
      return true;
    },
    steer(point) { if (steers() && leaving === null) steering.steer(point); },
    reverseFromTail: point => steers() && steering.reverseFromTail(point),
    boost() { leaving = null; if (steers()) drive.boost(); return true; },
    // Off once a double tap (a boost) can no longer come, as from the jeep.
    leaveSoon() { if (steers()) leaving = GESTURES.doubleMs + 20; },
    leave() {
      if (!steers()) return;
      drive.halt();
      state = 'off';
    },
    lift() {
      if (driving() || save.hands || !here() || homing) return null;
      floating = true;
      return { node, from: { x: node.position.x, z: node.position.z }, scale: 1, reach: body.front };
    },
    size: [body.half * 2, body.front + body.rear],
    // Where it would stand, let go at pt: { x, z, turn } (snaps: on its own space), or null.
    landing(pt) {
      if (nearPad(pt.x, pt.z, T.snap)) return { ...pad(), snaps: true };
      return fits(pt.x, pt.z, node.rotation.y) ? { x: pt.x, z: pt.z, turn: node.rotation.y } : null;
    },
    placeLifted(pt) {
      const at = api.landing(pt);
      return !!at && placeCruiser(save, station, at.snaps ? null : at);
    },
    finishLift() { floating = false; pose(); },
    // A tap on its parking space: it drives itself there, with him on it if he is, and parks.
    toPad() {
      if (floating || !here() || (driving() && !steers())) return false;
      const to = pad();
      homing = 2000 + (1000 * Math.hypot(to.x - node.position.x, to.z - node.position.z)) / T.speed;
      drive.goTo(to);
      return true;
    },
    update(dtMs) {
      clock += dtMs;
      if (homing) home(dtMs);
      if (!here() || s.parkingPads?.moving('station-cruiser-parking')) outline.hide();
      else outline.show([{ ...pad(), bad: false }]);
      if (steers()) drive.update(dtMs);
      tilt(dtMs);
      step(dtMs);
      if (driving()) carry();
      pose();
    },
  };
  pose();
  return api;
}

// A tap on the cruiser: he walks over and gets on; riding, he gets off (its back backs it up); a double tap boosts it; a long press on
// foot lifts it with the Force.
export function addCruiserTaps({ s, on, force }) {
  const kit = s.cruiser;
  const tap = ({ point }) => {
    if (kit.driving) return kit.reverseFromTail(point) || kit.leaveSoon();
    return s.jeepKit.driving || s.tractor.driving ? undefined : kit.walkTo();
  };
  on('cruiser', {
    tap,
    doubleTap: target => (kit.driving ? kit.boost() : tap(target)),
    hold: ({ gesture }) => (kit.driving ? undefined : force.begin({ kind: 'cruiser', node: kit.node }, gesture)),
  });
}
