// Every place in the game, in one list. Start-up (main.js) and the smoke page (smoke.js) both read it, so a new place
// is in the game and in the smoke test the moment it is added here. first: the place the game opens into.
import voidPlace from './void.js';

export const PLACES = { void: voidPlace };
export const FIRST = 'void';

export function addAll(places) {
  for (const [name, kind] of Object.entries(PLACES)) places.add(name, kind);
}
