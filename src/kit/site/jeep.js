// The jeep in the station (S139, S164), the owner's UTV (S597): it stands on the floor; tap it and he walks over, climbs in and
// drives it (kit/jeep.js): tap a spot and it drives there, press and hold and it follows your finger, let go and it stops. In the
// jeep, a long press switches him between the wheel and the UTV's turret on the open deck (leaving the wheel while it moves lets it
// coast to a stop; on the gun taps do not steer, and with one player the gun does not shoot), and a tap gets him out beside his
// seat, on its side (S182). At the wheel with no person on the gun, the right thumbstick aims and fires the turret (S602). The
// jeep's own chicken is military, so it rides on the gun and shoots by itself at the nearest enemy, but while the stick has the gun
// (S618); it is a veteran too, so switching swaps it to the wheel and him to the gun (S183): then a tap still drives there and a
// press and hold fires the gun at the finger. Its rounds hit the place's enemies (s.enemies()). While he is in it the camera
// follows the jeep (the player node travels with it, hidden) and at the wheel every tap or hold is a steer.
// createStationJeep(scene, s, walker) gives { jeep, drive, driving, seat, switchSeat, board, leave, pilot, update }: pilot is the
// walker as the controls should see it, steering the jeep while he drives. Out of the jeep, the chicken follows him once he walks
// off (follower.js, S186), and hops back in when he comes back or gets in.
import { makeJeep, createDrive, createSteering, SIZE, DOORS } from '../jeep.js';
import { clearExit } from '../collide.js';
import { createSeats } from '../jeep-seats.js';
import { createJeepGun } from '../jeep-gun.js';
import { JEEP_CHICKEN } from '../../core/save.js';
import { chickenRank } from '../../core/chickens.js';
import { ridden } from './ridden.js';
import { TUNING } from './tuning.js';
import { TUNING as GESTURES } from '../controls/gestures.js';

export function createStationJeep(scene, s, walker, jacket) {
  const own = () => s.save?.chickens?.find(c => c.id === JEEP_CHICKEN.id) ?? JEEP_CHICKEN;
  const jeep = makeJeep(scene, { chicken: own() }), at = TUNING.jeep;
  jeep.parent = s.root ?? null;
  jeep.hen.who = JEEP_CHICKEN.id;
  const half = SIZE.w / 2;
  const corners = [[-half, -SIZE.rear], [half, -SIZE.rear], [-half, SIZE.front], [half, SIZE.front]];
  const body = { half, front: SIZE.front, rear: SIZE.rear }; // (seen from above: kept off a planet's trees, S337)
  const roomAt = (x, z, heading) => s.vehicleRoom?.(x, z, heading, body) ?? true;
  const canDrive = (x, z, heading) => {
    if (s.blockers.blocked(x, z)) return false;
    const c = Math.cos(heading), t = Math.sin(heading);
    return corners.every(([u, v]) => !s.blockers.blocked(x + c * u + t * v, z - t * u + c * v))
      && roomAt(x, z, heading)
      && (s.trailer?.canTowAt(x, z, heading) ?? true);
  };
  const drive = createDrive(jeep, { canDrive }), steering = createSteering(jeep, drive, SIZE);
  let driving = false, seat = 'driver'; // (driving: he is in the jeep; seat: at the wheel or on the gun)
  let leaving = null; // (a tap asked him out: in this many ms, unless a double tap boosts instead, S362)
  let tailTap = 0; // (a tap on its back just backed it up: a double tap's first tap, if the boost comes within this many ms, B75)
  let backGoal = null, backDone = null; // (backing up with the trailer on: where the trailer is going, S360, and where it got to)
  // Backing with the trailer on, the trailer steers and the jeep follows it (S360) until it is there, or it is getting further
  // from it (pushed along a wall past it, S361), or something else drives.
  const backUp = dtMs => {
    const steady = backGoal && drive.reversing && !api.park.busy && !s.exiting && s.trailer?.towing();
    const mid = steady && s.trailer.middle, away = mid ? Math.hypot(mid.x - backGoal.x, mid.z - backGoal.z) : Infinity;
    backGoal && (backGoal.best = Math.min(backGoal.best ?? Infinity, away));
    const aim = steady && away < backGoal.best + 10 && (seat === 'driver' || chickenDrives()) ? s.trailer.backAim(backGoal, dtMs) : null;
    if (aim) return drive.goTo(aim, { reverse: true });
    if (backGoal && steady) [backDone] = [backGoal, drive.stop()];
    backGoal = null;
  };
  const seats = createSeats({ overflow: rider => s.jeepFlock?.overflow(rider) });
  const HEN = { kind: 'chicken', trained: own().soldier, rank: chickenRank(own()) };
  // Rides in the jeep (gun or passenger seat) unless following him on foot (follower.js, S186) or saved elsewhere (the pen, S187).
  const henIn = () => !s.noJeepHen && own().at === 'jeep' && !s.followers?.has(JEEP_CHICKEN.id) && !s.jeepFlock?.inTrailer(JEEP_CHICKEN.id);
  const settle = () => {
    if (henIn()) seats.board('hen', HEN);
    else if (seats.seatOf('hen')) seats.leave('hen');
    jeep.henAt(seats.seatOf('hen'));
  };
  settle();
  const gun = createJeepGun(scene, jeep, { targets: () => s.enemies?.() ?? [] });
  const chickenDrives = () => driving && seats.rider('driver')?.kind === 'chicken';
  const shooting = () => driving && seat === 'gunner' && seats.shoots(); // (he is on the gun and someone drives: a hold fires)
  // He cannot walk through the jeep, and the jeep does not stop itself while he drives it.
  const away = () => driving || api.floating || !!api.park?.busy || !!api.park?.absent; // (not in the way of itself while it moves; S343)
  s.blockers.add({ node: jeep, get x() { return jeep.position.x; }, get z() { return jeep.position.z; }, r: at.solid, h: 60, open: away });
  const api = {
    jeep,
    drive,
    roomAt,
    floating: false, // (held up by the force)
    gotOut: false, // (he has climbed out of it: from then on its chicken follows him when he walks off, S186)
    get driving() {
      return driving;
    },
    get seat() {
      return driving ? seat : null;
    },
    // He drives with no person on the gun: the right thumbstick aims and fires the UTV's turret, taking it over from a chicken (S388, S618).
    get canAim() {
      return driving && seat === 'driver' && seats.rider('gunner')?.kind !== 'person';
    },
    seats,
    gun,
    settle, // (seats the jeep's chicken, or lets it go: follower.js says when)
    get chickenDrives() {
      return chickenDrives();
    },
    // A long press on the jeep while he is in it: from the wheel to the gun (with nobody at the wheel it coasts to a stop), or back.
    // With the veteran chicken beside him, they swap: it takes the wheel (S183).
    switchSeat() {
      const next = seats.switchSeat('me');
      if (!next) return; // (the other seat is taken: with two people in it nobody switches)
      seat = next;
      if (seat === 'gunner' && !seats.rider('driver')) drive.coast();
      gun.release();
      jeep.seatAt(seat);
      jeep.henAt(seats.seatOf('hen'));
    },
    steer(point) {
      if (api.park.busy || s.exiting || (seat !== 'driver' && !chickenDrives())) return;
      steering.steer(point);
      const near = q => q && Math.hypot(point.x - q.x, point.z - q.z) < 20; // (a held finger, still: S361)
      const towing = drive.reversing && s.trailer?.towing();
      if (towing && near(backDone)) return drive.stop(); // (it got as near as it could: it stays, it does not try again)
      backGoal = towing ? { x: point.x, z: point.z, best: near(backGoal) ? backGoal.best : Infinity } : null;
      backDone = null;
    },
    reverseFromTail(point) {
      if (api.park.busy || s.exiting || seat !== 'driver' || !steering.reverseFromTail(point)) return false;
      backGoal = s.trailer?.towing() ? s.trailer.behind(SIZE.l * 0.6) : null; // (towing: the trailer backs straight, S360)
      tailTap = GESTURES.doubleMs + 20;
      return true;
    },
    // Gets out once a double tap can no longer come (S362, S363); a boost in time keeps him in.
    leaveSoon() {
      leaving = GESTURES.doubleMs + 20;
    },
    // A boost (S362): whoever drives, it goes faster for a while.
    boost() {
      leaving = null;
      if (tailTap > 0) [tailTap, backGoal] = [0, null, drive.halt()]; // (its first tap backed it up: the boost goes on ahead instead)
      if (seat === 'driver' || chickenDrives()) drive.boost();
      return true;
    },
    board() {
      api.park?.leaveSquare();
      if (s.followers?.has(JEEP_CHICKEN.id) && (s.save?.chickens?.find(c => c.id === JEEP_CHICKEN.id)?.at ?? 'jeep') === 'jeep') {
        s.followers.remove(JEEP_CHICKEN.id); // (following him, it hops back in with him, S186)
      }
      settle();
      driving = true;
      seat = seats.board('me') ?? 'driver';
      jeep.seatAt(seat);
      jeep.henAt(seats.seatOf('hen'));
      walker.stop();
      s.player.setEnabled(false);
      jeep.setDriver(jacket());
    },
    // Climbs out beside his seat, on its side (S182): the wheel is on the left, the gun climbs down on the right. Or at `spot`
    // ({ x, z }) when the jeep is going into the ship. The jeep's chicken stays in its seat.
    leave(spot = null) {
      const door = DOORS[seat] ?? DOORS.driver, yaw = jeep.rotation.y;
      const exit = spot ?? clearExit(s.blockers, jeep.position, yaw, door.side * at.exit, door.along);
      if (!exit) return;
      seats.leave('me');
      settle();
      api.gotOut = true;
      driving = false;
      drive.stop();
      gun.release();
      jeep.setDriver(null);
      s.player.position.set(exit.x, s.footAt?.(exit.x, exit.z) ?? 0, exit.z);
      s.player.setEnabled(true);
    },
    update(dtMs) {
      const before = { x: jeep.position.x, z: jeep.position.z };
      tailTap = Math.max(0, tailTap - dtMs);
      if (leaving !== null && (leaving -= dtMs) <= 0) [leaving] = [null, driving && !api.park.busy && !s.exiting && api.leave()];
      if (drive.reversing && s.trailer?.jackknifed) drive.halt(); // (the trailer jackknifed: it stops backing up, S332)
      backUp(dtMs);
      drive.update(dtMs);
      gun.auto = seats.rider('gunner')?.kind === 'chicken' && seats.shoots(); // (S618)
      gun.update(dtMs);
      if (jeep.henSeat) jeep.hen.rotation.y = jeep.henSeat === 'gunner' ? jeep.turret.rotation.y : 0; // (it looks where the gun aims)
      if (driving) {
        api.park.tryRamp(before);
        const { x, y, z } = jeep.position;
        s.player.position.set(x, y + (s.footAt?.(x, z) ?? 0), z); // (the camera follows the player node)
      }
    },
  };
  // The walker as the controls see it: while he drives, a place to go and a finger held both steer the jeep (or the tractor or cruiser, S331); on the gun with
  // the chicken driving, a finger held fires the gun at it instead (S183), until it lets go.
  const pilot = Object.create(walker);
  Object.assign(pilot, {
    goTo: (point, arrive, via) => {
      if (shooting()) return gun.hold(point);
      if (ridden(s)) return ridden(s).steer(point); // (the tractor and the cruiser steer the jeep's way, S331)
      return driving ? api.steer(point) : walker.goTo(point, arrive, via);
    },
    jetpack: on => (driving ? null : walker.jetpack(on)),
    release: () => gun.release(),
  });
  const tractorMoving = () => (ridden(s) ? ridden(s).drive.moving : walker.walking);
  Object.defineProperty(pilot, 'walking', { get: () => (driving ? drive.moving : tractorMoving()) });
  api.pilot = pilot;
  return api;
}

// What a tap on the jeep does: walk to it and climb in; tap it while he is in it and he gets out (S363), a moment later so a double
// tap can boost it instead (S362); a tap on its back backs it up (S161). A press and hold switches seats while he is in it (S363),
// and otherwise lifts it with the force (never while it is going into the ship).
export function addJeepTaps({ s, walker, on, force }) {
  const kit = s.jeepKit;
  const tap = ({ point }) => {
    if (kit.park.busy || kit.park.absent || s.exiting) return;
    if (!kit.driving) return walker.goTo(kit.jeep.position, () => kit.board());
    if (kit.seat === 'driver' && kit.reverseFromTail(point)) return undefined; // (the back of the jeep backs it up, S161)
    return kit.leaveSoon();
  };
  on('jeep', {
    tap,
    doubleTap: target => (kit.driving && !kit.park.busy && !s.exiting ? kit.boost() : tap(target)),
    hold: ({ gesture }) => {
      if (kit.driving) return kit.park.busy || s.exiting ? undefined : kit.switchSeat();
      return !kit.park.busy && !kit.park.inside && force.begin({ kind: 'jeep', node: kit.jeep }, gesture);
    },
  });
}
