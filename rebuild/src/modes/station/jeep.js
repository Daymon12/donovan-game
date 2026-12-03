// The jeep in the station (S139): it stands on the floor; tap it and he walks over, climbs in and drives it the way the old
// Zombie Jeep does (kit/jeep.js): tap a spot and it drives there, press and hold and it follows your finger, let go and it
// stops. Tap the jeep again to climb out beside it. While he drives, the camera follows the jeep (the player node travels
// with it, hidden) and every tap or hold is a steer. createStationJeep(scene, s, walker) gives { jeep, drive, driving, board,
// leave, pilot, update }: pilot is the walker as the controls should see it, steering the jeep while he drives.
import { makeJeep, createDrive, SIZE } from '../../kit/jeep.js';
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
  let driving = false;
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
    steer(point) {
      if (api.park.busy || s.exiting) return;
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
      walker.stop();
      s.player.setEnabled(false);
      jeep.setDriver(jacket());
    },
    // Climbs out: beside the driver's door, or at `spot` ({ x, z }) when the jeep is going into the ship.
    leave(spot = null) {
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

// What a tap on the jeep does: walk to it and climb in; tap it again while he drives and he climbs out.
// A press and hold lifts it with the force (never while he drives it, or while it is going into the ship).
export function addJeepTaps({ s, walker, on, force }) {
  const kit = s.jeepKit;
  on('jeep', {
    tap: ({ point }) => {
      if (kit.park.busy || s.exiting) return;
      if (!kit.driving) return walker.goTo(kit.jeep.position, () => kit.board());
      if (!kit.reverseFromTail(point)) kit.leave();
    },
    hold: ({ gesture }) => !kit.driving && !kit.park.busy && !kit.park.inside && force.begin({ kind: 'jeep', node: kit.jeep }, gesture),
  });
}
