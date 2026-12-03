// The jeep in the station (S139, S164): it stands on the floor; tap it and he walks over, climbs in and drives it the way the old
// Zombie Jeep does (kit/jeep.js): tap a spot and it drives there, press and hold and it follows your finger, let go and it
// stops. In the jeep, a tap on it switches seats between the wheel and the gun (leaving the wheel while it moves lets it coast to
// a stop; on the gun taps do not steer, and with one player the gun does not shoot), and a long press jumps out beside it.
// While he is in it the camera follows the jeep (the player node travels with it, hidden) and at the wheel every tap or hold is a
// steer. createStationJeep(scene, s, walker) gives { jeep, drive, driving, seat, switchSeat, board, leave, pilot, update }: pilot
// is the walker as the controls should see it, steering the jeep while he drives.
import { makeJeep, createDrive, SIZE } from '../../kit/jeep.js';
import { createSeats } from '../../kit/jeep-seats.js';
import { TUNING } from './tuning.js';

export function createStationJeep(scene, s, walker, jacket) {
  const jeep = makeJeep(scene), at = TUNING.jeep;
  const half = SIZE.w / 2;
  const corners = [[-half, -SIZE.rear], [half, -SIZE.rear], [-half, SIZE.front], [half, SIZE.front]];
  const canDrive = (x, z, heading) => {
    if (s.blockers.blocked(x, z)) return false;
    const c = Math.cos(heading), t = Math.sin(heading);
    return corners.every(([u, v]) => !s.blockers.blocked(x + c * u + t * v, z - t * u + c * v));
  };
  const drive = createDrive(jeep, { canDrive });
  let driving = false, seat = 'driver'; // (driving: he is in the jeep; seat: at the wheel or on the gun)
  const seats = createSeats(); // (the kit's seat rules: with a second person or a chicken in, they decide who sits where, S167)
  const forward = point => {
    const { x, z } = jeep.position, heading = jeep.rotation.y;
    return (point.x - x) * Math.sin(heading) + (point.z - z) * Math.cos(heading);
  };
  // He cannot walk through the jeep, and the jeep does not stop itself while he drives it.
  const away = () => driving || api.floating || !!api.park?.busy; // (it is not in the way of itself while it moves)
  s.blockers.add({ get x() { return jeep.position.x; }, get z() { return jeep.position.z; }, r: at.solid, h: 60, open: away });
  const api = {
    jeep,
    drive,
    floating: false, // (held up by the force)
    get driving() {
      return driving;
    },
    get seat() {
      return driving ? seat : null;
    },
    seats,
    // A tap on the jeep while he is in it: from the wheel to the gun (it coasts to a stop), or back to the wheel.
    switchSeat() {
      const next = seats.switchSeat('me');
      if (!next) return; // (the other seat is taken: with two people in it nobody switches)
      seat = next;
      if (seat === 'gunner') drive.coast();
      jeep.seatAt(seat);
    },
    steer(point) {
      if (api.park.busy || s.exiting || seat !== 'driver') return;
      drive.goTo(point, { reverse: forward(point) < -8 });
    },
    reverseFromTail(point) {
      if (!point || forward(point) > -SIZE.rear * 0.4) return false;
      const { x, z } = jeep.position, yaw = jeep.rotation.y, distance = SIZE.l * 0.6;
      api.steer({ x: x - Math.sin(yaw) * distance, z: z - Math.cos(yaw) * distance });
      return true;
    },
    board() {
      api.park?.leaveSquare();
      driving = true;
      seat = seats.board('me') ?? 'driver';
      jeep.seatAt(seat);
      walker.stop();
      s.player.setEnabled(false);
      jeep.setDriver(jacket());
    },
    // Climbs out: beside the driver's door, or at `spot` ({ x, z }) when the jeep is going into the ship.
    leave(spot = null) {
      seats.leave('me');
      driving = false;
      drive.stop();
      jeep.setDriver(null);
      const side = Math.cos(jeep.rotation.y), back = -Math.sin(jeep.rotation.y);
      s.player.position.set(spot ? spot.x : jeep.position.x + side * at.exit, 0, spot ? spot.z : jeep.position.z + back * at.exit);
      s.player.setEnabled(true);
    },
    update(dtMs) {
      const before = { x: jeep.position.x, z: jeep.position.z };
      drive.update(dtMs);
      if (driving) {
        api.park.tryRamp(before);
        s.player.position.set(jeep.position.x, jeep.position.y, jeep.position.z); // (the camera follows the player node)
      }
    },
  };
  // The walker as the controls see it: while he drives, a place to go and a finger held both steer the jeep.
  const pilot = Object.create(walker);
  Object.assign(pilot, {
    goTo: (point, arrive, via) => (driving ? api.steer(point) : walker.goTo(point, arrive, via)),
    jetpack: on => (driving ? null : walker.jetpack(on)),
  });
  Object.defineProperty(pilot, 'walking', { get: () => (driving ? drive.moving : walker.walking) });
  api.pilot = pilot;
  return api;
}

// What a tap on the jeep does: walk to it and climb in; tap it again while he is in it and he switches seats. A press and hold
// jumps out while he is in it, and otherwise lifts it with the force (never while it is going into the ship).
export function addJeepTaps({ s, walker, on, force }) {
  const kit = s.jeepKit;
  on('jeep', {
    tap: ({ point }) => {
      if (kit.park.busy || s.exiting) return;
      if (!kit.driving) return walker.goTo(kit.jeep.position, () => kit.board());
      if (kit.seat === 'driver' && kit.reverseFromTail(point)) return undefined; // (the back of the jeep backs it up, S161)
      return kit.switchSeat();
    },
    // In the jeep a long press jumps out; on foot it lifts the jeep with the force.
    hold: ({ gesture }) => {
      if (kit.driving) return kit.park.busy || s.exiting ? undefined : kit.leave();
      return !kit.park.busy && !kit.park.inside && force.begin({ kind: 'jeep', node: kit.jeep }, gesture);
    },
  });
}
