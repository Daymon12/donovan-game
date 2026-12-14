// The station's own numbers, on top of the landing site's (kit/site/tuning.js): the doors to the levels along its walls and the
// stars outside. Change them here, never in the code.
import { TUNING as SITE } from '../../kit/site/tuning.js';

export const TUNING = Object.freeze({
  ...SITE,
  doors: { from: -660, gap: 100, w: 64, h: 124, fresh: 140 }, // (S208: along the back wall, left of the middle; fresh: the first new level's
  // door, on the back wall too, right of the changing booth, S210, S328)
  stars: 70,
  // The lab beside the station (lab.js, S454): door, the doorway's half width in the station's right wall; arena, the gridded area
  // (x0, x1 across, z0 front to z1 back), with grid lines every square; deck, the catwalk's floor height; ladderZ, where both
  // ladders stand; glass, how see-through the glass is; high, how high the walls and glass stop things.
  lab: { door: 200, arena: { x0: 1560, x1: 2090, z0: -380, z1: 550 }, square: 53, deck: 116, ladderZ: -150, glass: 0.25, high: 1000,
    lintel: 300 }, // (lintel: how high the doorway is)
  bounds: { minX: -750, maxX: 2250, minZ: -550, maxZ: 550 }, // (the station and the lab, one floor to go about on; buildings stay
  // in the station)
});
