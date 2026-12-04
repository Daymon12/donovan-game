// The universe rules, as data (guardrail G10): what a ship holds, what is lost and when, where saving happens. Game
// code reads these and never writes its own, so a rule changes by editing one entry; every rule has a test named after
// it (tests/core-rules.tests.mjs), and a rule nothing reads yet waits outside this list until its step (slots per hull
// square, S30, comes with the ship builder in R7). Owner decisions are noted beside each rule with their spec idea.

import { CRATES_PER_SIDE } from './shuttle.js';

export const RULES = Object.freeze({
  // Slots (S28, S31): a ship holds this many slots when its hull is not known yet.
  shipSlotsDefault: 2 * CRATES_PER_SIDE,
  shipChickenPerSlot: 5,
  shipLeaderLimit: 2,
  shipOtherChickenLimit: 10,
  trailerBoxes: 4,
  trailerChickenBoxes: 2,
  // A new ship comes with a little cargo, so there is something to carry around the station from the start (S94).
  startingCargo: Object.freeze([{ item: 'rock', count: 5 }, { item: 'rock', count: 3 }]),
  stationSpotsAtFirst: 8,     // floor spots in a new station (S52)
  penAtFirst: 5,              // chickens the station pen holds at first (S6)
  looseAtFirst: 8,            // crates that can sit on the open floor beside the spots at first (S111)
  // Wood (S222, S230, S234): a chopped tree drops this many logs; a storage holds this many things, one kind at a time (double a
  // crate's 5); building one at the workbench costs this many logs from the planet's storages, the first one at each dock free; an
  // empty crate costs this many (S231), a fence section this many (S229).
  logsPerTree: 2,
  storageSlots: 10,
  storageLogs: 50,
  crateLogs: 5,
  fenceLogs: 1,
  // Rock (S242, S245): a broken rock leaves this many rocks; a metal fence section (one touching grey ground) costs this many.
  rocksPerRock: 2,
  metalFenceRocks: 5,
  // His backpack (S236): this many rings, one tool in each; it is his, so it goes everywhere with him.
  backpackRings: 5,

  // The Force (S249, S247, owner 2026-12-03): a full Force bar holds a building up this many seconds; the ship and smaller things cost
  // their weight times as much (painting with the shovel or laying fences half a building); empty, the Force lets go; the bar fills
  // again this many times slower than a building runs it down (at first: it can get better later).
  forceSeconds: 10,
  forceWeights: Object.freeze({ ship: 2, building: 1, storage: 0.5, painting: 0.5, small: 0.25 }),
  forceRefillSlower: 5,

  // Losing things (S22, S36, S37): the ship exploding empties its slots, chickens included, in any galaxy;
  // dying on a planet costs nothing; quitting while away throws away that trip's gains. Each one is one of LOSSES.
  explodeLoses: 'ship slots',
  dyingOnAPlanetLoses: 'nothing',
  quittingAwayLoses: 'the trip',

  // Saving (S21): only at home, automatically.
  saveOnlyAtHome: true,

  // Money (S44): one currency, stars, kept by core/wallet.js; a new save starts with a few to try things (as the old game did).
  startingStars: 30,
});

// What a loss rule may say: nothing, the ship's slots (chickens included), or the whole trip's gains.
export const LOSSES = Object.freeze(['nothing', 'ship slots', 'the trip']);
