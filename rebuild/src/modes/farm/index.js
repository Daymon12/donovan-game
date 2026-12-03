// Chicken planet (S211), the first of the old levels moved into the new game, through its door on the station's left wall (S210).
// Its land (land.js): the dirt yard, the stream, the forest and its rocks. On the yard stands a dock (S212), a landing site like the
// station's (kit/site/site.js, S213): he arrives flying his own ship over the land (arrival.js: the trip there and home, and the
// dock kept in the save with what he leaves on it, S217), flies it with the same
// taps as at the station and, flown to the dock, it docks, lands and unloads as it does there. Back takes him home. Replaces the
// land of the old src/chickenfarm.js; the rest of the farm comes in later pieces.
import { createSite, updateSite } from '../../kit/site/site.js';
import { buildSpots } from '../../kit/site/spots.js';
import { landPlan, buildLand, landSolids } from './land.js';
import { arrive } from './arrival.js';
import { TUNING } from './tuning.js';

export default {
  make() {
    let s = null, follow = null, land = null, trip = null;
    return {
      enter(world) {
        const plan = landPlan();
        trip = arrive(world.game);
        const { game } = trip;
        const ground = layout => {
          land = buildLand(world.scene, plan);
          return { rooms: { floor: buildSpots(world.scene, game.save.stations[0], layout) } };
        };
        ({ s, follow } = createSite({ ...world, game }, { ground, site: { ids: ['ship'], bounds: plan.limits, spotsAt: TUNING.spots }, solids: landSolids(plan),
          targets: [], addOns: () => [land], hensHop: true }));
        Object.assign(s, { plan, land });
        s.flight.arrive(TUNING.dock.arrive);
      },
      update(dtMs) {
        if (s) updateSite(s, follow, dtMs);
      },
      exit() {
        trip?.leave(); // (home: what he left here stays, the rest comes with him, S217)
        s = follow = land = trip = null;
      },
      get camera() {
        return follow;
      },
      // For tests: the farm's parts (the landing site's, with its land plan).
      get parts() {
        return s;
      },
    };
  },
};
