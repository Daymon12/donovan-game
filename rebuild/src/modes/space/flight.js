// Top-down navigation uses the shared vehicle drive. A chosen approach locks its destination and dock until arrival.
import { createDrive, createSteering } from '../../kit/jeep.js';
import { TUNING } from './tuning.js';

export function createSpaceFlight({ ship, origin, towards, planet, heading, land }) {
  const yaw = Number.isFinite(heading) ? heading : Math.atan2(towards.x - origin.x, towards.z - origin.z);
  const ahead = distance => ({ x: origin.x + Math.sin(yaw) * distance, z: origin.z + Math.cos(yaw) * distance });
  const start = ahead(TUNING.departure);
  ship.wheels ??= [];
  const drive = createDrive(ship, { tuning: TUNING.drive });
  const steering = createSteering(ship, drive, { rear: ship.size.h / 2 });
  drive.place(start.x, start.z, yaw);
  drive.goTo(ahead(TUNING.coast));
  drive.update(145);
  let approach = null;
  return {
    get approaching() { return approach !== null; },
    get speed() { return drive.speed; },
    steer(point) {
      if (approach) return;
      const bound = n => Math.max(-TUNING.bounds, Math.min(TUNING.bounds, n));
      steering.steer({ x: bound(point.x), z: bound(point.z) });
    },
    // A double tap on the ship (S362), or the thumbstick's full reach (S382): it boosts for a while, then slows back down.
    boost: () => !approach && drive.boost(),
    // The thumbstick (S382): let go and it slows to a stop; its push sets the pace, up to top speed.
    stop: () => !approach && drive.stop(),
    throttle: k => drive.throttle(k),
    approach(destination, dock) {
      if (approach || !dock) return false;
      approach = { destination, dock };
      drive.goTo(destination);
      return true;
    },
    update(dtMs) {
      drive.update(dtMs);
      const destination = approach?.destination ?? planet;
      const dock = approach?.dock ?? planet?.docks[0];
      if (!destination || !dock) return;
      const { x, z } = ship.position;
      const reach = approach ? TUNING.arrival : TUNING.planetRadius;
      if (Math.hypot(x - destination.x, z - destination.z) > reach) return;
      if (!land(destination.id, dock.id)) approach = null;
    },
  };
}
