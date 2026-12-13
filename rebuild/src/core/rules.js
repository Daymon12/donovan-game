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
  penAtFirst: 5,              // chickens the station pen holds at first (S6)
  looseAtFirst: 8,            // crates that can sit on the open floor at first (S111)
  // Wood (S222, S230, S234): a chopped tree drops this many logs; a storage holds this many things, one kind at a time (double a
  // crate's 5); building one at the workbench costs this many logs from the planet's storages, the first one at each dock free; an
  // empty crate costs this many (S231), a fence section this many (S229).
  logsPerTree: 2,
  storageSlots: 10,
  storageLogs: 50,
  // The ship builds a dock (S294) for this many logs from its own cargo slots: none yet (S305, owner 2026-12-04: nothing on
  // the ship costs anything yet; its 6 crates of 5 logs could not pay the 50 first asked).
  dockLogs: 0,
  crateLogs: 5,
  // Chicken planet's farm buildings (S309-S325): the barn is built at the dock's workbench for this many logs (S325); the pen, the
  // school and the military are built from the barn, the pen for this many (S320; the school and military the same until the owner
  // says otherwise).
  barnLogs: 50,
  penLogs: 20,
  schoolLogs: 20,
  militaryLogs: 20,
  fenceLogs: 1,
  // A gate (S260): always wood, paid in logs; a double gate is two gates wide (owner 2026-12-04: a gate costs 2 logs).
  gateLogs: 2,
  doubleGateLogs: 4,
  // Rock (S242, S245): a broken rock leaves this many rocks; a metal fence section costs this many.
  rocksPerRock: 2,
  metalFenceRocks: 5,
  // His backpack (S236): this many rings, one tool in each; it is his, so it goes everywhere with him.
  backpackRings: 5,

  // The Force (S249, S247, owner 2026-12-03): a full Force bar holds a building up this many seconds; the ship and smaller things cost
  // their weight times as much (painting with the shovel the same as a building, S255; laying fences half); empty, the Force lets go; the bar fills
  // again this many times slower than a building runs it down (at first: it can get better later).
  forceSeconds: 10,
  forceWeights: Object.freeze({ ship: 2, building: 1, painting: 1, storage: 0.5, fencing: 0.5, small: 0.25 }),
  forceRefillSlower: 5,
  // The Force's levels (S264): each scales what holding costs (the top one, max, costs nothing: lift anything as long as he likes).
  // He gets better by working it (later); every player starts at forceLevel, the top one (owner 2026-12-04).
  forceLevels: Object.freeze({ 1: 1, max: 0 }),
  forceLevel: 'max',
  // The Force carries a bundle of logs or rocks (S262): at most this many, one kind, each costing its weight.
  bundleMax: 15,
  // The scanner (S441-S446, owner 2026-12-13): the Force lifts only kinds that have been scanned (core/known.js). A new save knows
  // these; a scan takes this long of aiming, by the thing's group (an enemy 10 s, a vehicle 5 s, anything else 'any', S453). Anything
  // can be scanned, the boss zombie too (S452).
  knownAtFirst: Object.freeze(['crate', 'pen']),
  scanMs: Object.freeze({ enemy: 10000, vehicle: 5000, any: 5000 }),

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
