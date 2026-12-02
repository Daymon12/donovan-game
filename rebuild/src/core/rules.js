// The universe rules, as data (guardrail G10): what a ship holds, what is lost and when, where saving happens. Game
// code reads these numbers and never writes its own, so a rule can change by editing one entry. Owner decisions are
// noted beside each rule with their spec idea; a rule the owner has not settled says so in its note.

export const RULES = Object.freeze({
  // Slots (S28, S30, S31): a ship holds this many slots when its hull is not known yet; each hull square adds one
  // (one slot per hull square is the working guess for S30's open question).
  shipSlotsDefault: 4,
  slotsPerHullSquare: 1,
  stationSpotsAtFirst: 8,     // floor spots in a new station (S52)
  penAtFirst: 5,              // chickens the station pen holds at first (S6)

  // Losing things (S22, S36, S37): the ship exploding empties its slots, chickens included, in any galaxy;
  // dying on a planet costs nothing; quitting while away throws away that trip's gains.
  explodeLoses: 'ship slots',
  dyingOnAPlanetLoses: 'nothing',
  quittingAwayLoses: 'the trip',

  // Saving (S21): only at home, automatically.
  saveOnlyAtHome: true,

  // Money (S44): one currency everywhere; a new save starts with a few stars to try things (as the old game did).
  currency: 'stars',
  startingStars: 30,
});
