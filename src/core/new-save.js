// A brand-new save, as a new player starts: the starting stars, an empty ship, his own station, no chickens. It is version 1 of the
// save's shape; core/save.js brings it up to the newest version like every other save. Pure: no storage here.
import { RULES } from './rules.js';
import { makeContainer } from './inventory.js';
import { makeStation } from './members.js';

export function brandNewSave({ player = 'me' } = {}) {
  return {
    version: 1,
    player,
    wallet: { stars: RULES.startingStars },
    ship: makeContainer(RULES.shipSlotsDefault),
    shipParts: null,
    ownedParts: [],
    garage: { jeep: { owned: [], on: [] } },
    chickens: [],
    stations: [{ ...makeStation('home', player), floor: { loose: [] }, pen: [] }], // (no floor spots, S250)
    skin: 'classic',
    settings: {},
    planets: { levels: {}, chickenPlanet: null, bird: { won: 1, pick: 0, sentence: 0 }, mountainZombies: true },
    trip: null,
  };
}
