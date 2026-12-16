// Trips (guardrail G11): leaving home starts a trip. While away, stars earned and things picked up live in the trip,
// never in the save; coming home writes them in (and only then is the game saved, S21). The rules decide the rest:
// quitting while away throws the trip away (S22), the ship exploding empties its slots, chickens included (S36),
// and dying on a planet changes nothing (S37). Chickens lost are recorded by name so none vanishes unseen (G9).
import { aboardChickenIds, empty } from './inventory.js';
import { earn } from './wallet.js';
import { RULES, LOSSES } from './rules.js';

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

// Applies a loss rule (one of LOSSES) to the trip. why: what happened. Returns the slots lost (none for the trip).
function lose(save, what, why) {
  if (!LOSSES.includes(what)) throw Error(`"${what}" is not a loss rule (${LOSSES.join(', ')})`);
  const trip = save.trip;
  if (what === 'the trip') save.trip = null;
  if (what !== 'ship slots') return [];
  const chickens = aboardChickenIds(trip.ship);
  const lost = empty(trip.ship, { events: e => trip.lost.push(e), why });
  if (trip.ship.trailer) empty(trip.ship.trailer, { events: e => trip.lost.push(e), why });
  for (const who of trip.ship.jeep?.crew ?? []) trip.lost.push({ type: 'lost', why, item: 'chicken', count: 1, who });
  delete trip.ship.trailer;
  if (trip.ship.jeep) delete trip.ship.jeep.crew;
  for (const who of chickens) markChicken(save, who, 'lost');
  return lost;
}

// The ship blew up (S36): by the rules, every slot is lost and each chicken in it is marked lost in the chicken list.
export function explode(save, rules = RULES) {
  if (!save.trip) throw Error('only a ship that is away can explode');
  return lose(save, rules.explodeLoses, 'exploded');
}

// Dying on a planet (S37): the planet restarts you its own way; by the rules your cargo is untouched.
export function dieOnPlanet(save, rules = RULES) {
  if (save.trip) lose(save, rules.dyingOnAPlanetLoses, 'died');
  return save.trip;
}

// Home: the trip's ship and stars become the save's. Returns what came home.
export function comeHome(save) {
  const trip = save.trip;
  if (!trip) return null;
  save.ship = trip.ship;
  if (trip.site) save.sites = { ...save.sites, [trip.site.id]: trip.site };
  if (trip.chickens) save.chickens = trip.chickens;
  if (Object.hasOwn(trip, 'hands')) save.hands = trip.hands;
  earn(save, trip.stars);
  save.trip = null;
  return trip;
}

// Quitting while away (or the game closing, S22): by the rules the trip is thrown away, and the save is as it was when
// you left; a rule that loses less brings the rest home.
export function quitAway(save, rules = RULES) {
  if (!save.trip) return;
  lose(save, rules.quittingAwayLoses, 'quit');
  comeHome(save);
}

function markChicken(save, who, where) {
  const hen = save.chickens.find(c => c.id === who);
  if (hen) hen.at = where;
}
