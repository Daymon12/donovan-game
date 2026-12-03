// The jeep in the station (S139): it stands on the floor; tap it and he walks over, climbs in and drives it the way the old
// Zombie Jeep does (kit/jeep.js): tap a spot and it drives there, press and hold and it follows your finger, let go and it
// stops. Tap the jeep again to climb out beside it. While he drives, the camera follows the jeep (the player node travels
// with it, hidden) and every tap or hold is a steer. createStationJeep(scene, s, walker) gives { jeep, drive, driving, board,
// leave, pilot, update }: pilot is the walker as the controls should see it, steering the jeep while he drives.
import { makeJeep, createDrive } from '../../kit/jeep.js';
import { TUNING } from './tuning.js';

export function createStationJeep(scene, s, walker, jacket) {
  const jeep = makeJeep(scene), at = TUNING.jeep;
  jeep.scaling.setAll(at.scale); // (a little smaller than in the games, so it fits the ship's hold with the cargo stacked)
  const drive = createDrive(jeep, { blockers: s.blockers });
  let driving = false;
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
      drive.update(dtMs);
      if (driving) s.player.position.set(jeep.position.x, 0, jeep.position.z); // (the camera follows the player node)
    },
  };
  // The walker as the controls see it: while he drives, a place to go and a finger held both steer the jeep.
  const pilot = Object.create(walker);
  Object.assign(pilot, {
    goTo: (point, arrive, via) => (driving ? drive.goTo(point) : walker.goTo(point, arrive, via)),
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
    tap: () => (kit.driving ? kit.leave() : walker.goTo(kit.jeep.position, () => kit.board())),
    hold: ({ gesture }) => !kit.driving && !kit.park.busy && !kit.park.inside && force.begin({ kind: 'jeep', node: kit.jeep }, gesture),
  });
}
