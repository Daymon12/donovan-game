// The station's own numbers, on top of the landing site's (kit/site/tuning.js): the doors to the levels along its walls and the
// stars outside. Change them here, never in the code.
import { TUNING as SITE } from '../../kit/site/tuning.js';

export const TUNING = Object.freeze({
  ...SITE,
  doors: { from: -660, gap: 100, w: 64, h: 124, fresh: 140 }, // (S208: along the back wall, left of the middle; fresh: the first new level's
  // door, on the back wall too, right of the changing booth, S210, S328)
  stars: 70,
});
