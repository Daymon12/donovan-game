// Trips (guardrail G11): leaving home starts a trip. While away, stars earned and things picked up live in the trip,
// never in the save; coming home writes them in (and only then is the game saved, S21). The rules decide the rest:
// quitting while away throws the trip away (S22), the ship exploding empties its slots, chickens included (S36),
// and dying on a planet changes nothing (S37). Chickens lost are recorded by name so none vanishes unseen (G9).
import { empty } from './inventory.js';
import { earn } from './wallet.js';

// A trip carries a copy of the ship's slots, so whatever happens away cannot touch the saved ship until home.
export function startTrip(save) {
  if (save.trip) throw Error('already away: finish the trip first');
  save.trip = { stars: 0, ship: structuredClone(save.ship), lost: [], startedAt: Date.now() };
  return save.trip;
}

export function earnAway(save, n) {
  if (!save.trip) throw Error('earnAway is for trips; at home use the wallet');
  if (!Number.isInteger(n) || n < 0) throw Error(`stars are whole numbers, 0 or more (got ${n})`);
  save.trip.stars += n;
}

// The ship blew up: every slot is lost; each chicken in it is marked lost in the save's chicken list.
export function explode(save) {
  const trip = save.trip;
  if (!trip) throw Error('only a ship that is away can explode');
  const events = e => trip.lost.push(e);
  const lost = empty(trip.ship, { events, why: 'exploded' });
  for (const slot of lost) if (slot.who) markChicken(save, slot.who, 'lost');
  return lost;
}

// Dying on a planet: the planet restarts you its own way; your cargo is untouched.
export const dieOnPlanet = save => save.trip;

// Home: the trip's ship and stars become the save's. Returns what came home.
export function comeHome(save) {
  const trip = save.trip;
  if (!trip) return null;
  save.ship = trip.ship;
  earn(save, trip.stars);
  save.trip = null;
  return trip;
}

// Quitting while away (or the game closing): the trip is thrown away; the save is as it was when you left.
export function quitAway(save) {
  save.trip = null;
}

function markChicken(save, who, where) {
  const hen = save.chickens.find(c => c.id === who);
  if (hen) hen.at = where;
}
