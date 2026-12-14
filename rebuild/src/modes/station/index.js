// The space station (R6): the place the game opens into, with no title screen (S2, S49). It is the first landing site
// (kit/site/site.js, S213): the player runs around it with the same taps as everywhere: their ship is parked here with its slots
// in view in front of it (tap a slot to take out a crate, S52; crates are set down on the floor or kept in storages, S250; the pen keeps
// up to five chickens (pick one up, put it down and it walks home, S6, S35), the changing room changes their look
// (S55) and the co-op dock waits empty with its gate sliding open as you come up (S50, S95).
// Three practice targets stand on the floor for the jeep's chicken to shoot
// (S189). Every move goes through core/home.js and is saved at once (home saves by itself,
// S21). Replaces the old game's title and lobby screens (src/screens.js); each planet's route there comes back as
// its place. What each tap does is in kit/site/taps.js. The station's own parts: its room (room.js), the doors to the levels
// (doors.js), the lab beside it (lab.js). Launch is shared with the farm through the landing-site kit.
import { homeOf } from '../../core/home.js';
import { dockWaypoint } from '../../core/docks.js';
import { createSite, updateSite } from '../../kit/site/site.js';
import { buildRoom } from './room.js';
import { createDoors } from './doors.js';
import { addLab } from './lab.js';
import { TUNING } from './tuning.js';

export default {
  make() {
    let s = null, follow = null;
    return {
      enter(world) {
        const { scene, game, args } = world;
        const ground = layout => buildRoom(scene, game.lists, homeOf(game.save), layout);
        const addOns = site => (addLab(site), [site.doors = createDoors(scene, game)]); // (to the levels, S208; the lab beside it, S454)
        ({ s, follow } = createSite(world, { ground, addOns, origin: 'station', reach: TUNING.bounds }));
        if (args?.dock) {
          const landed = () => { game.travel.reachedHome(); game.keep(); };
          if (!s.flight.arriveAtDock(args.dock, landed)) s.flight.arriveAtDock(dockWaypoint(s.layout.get('ship')), landed);
        }
      },
      update(dtMs) {
        if (s) updateSite(s, follow, dtMs);
      },
      exit() {
        s = follow = null;
      },
      // For tests and the smoke page: the station's parts.
      get camera() {
        return follow;
      },
      get parts() {
        return s;
      },
    };
  },
};
