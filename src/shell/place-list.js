// Every place in the game, in one list. Start-up (main.js) and the smoke page (smoke.js) both read it, so a new place
// is in the game and in the smoke test the moment it is added here. first: the place the game opens into.
import station from '../modes/station/index.js';
import farm from '../modes/farm/index.js';
import space from '../modes/space/index.js';

export const PLACES = { station, farm, space };
export const FIRST = 'station';

export function addAll(places) {
  for (const [name, kind] of Object.entries(PLACES)) places.add(name, kind);
}
