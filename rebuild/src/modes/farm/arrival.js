// What he brings to chicken planet (S212): the starter ship flying in with the jeep and its trailer hitched in the hold, 4 crates in
// the trailer and 2 boxes of 5 chickens in the ship (its other 4 berths empty), docking on the yard's dock. It is the same every
// visit and kept apart from his own save (nothing here is written: arrivalGame's keep does nothing), so the station keeps his
// real ship and the farm can be built and tried. arrivalGame(game) gives the game the landing site runs on.
import { makeStation } from '../../core/members.js';
import { newTrailer } from '../../core/trailer.js';
import { RULES } from '../../core/rules.js';
import { PARKING_IDS } from '../../kit/site/layout.js';
import { TUNING } from './tuning.js';

const SITE_ID = 'chicken-planet-dock';

function arrivalLoad(save) {
  const { henBoxes, hensPerBox, trailer } = TUNING.load, D = TUNING.dock;
  const hens = Array.from({ length: henBoxes * hensPerBox }, (_, i) => ({ id: `farm-hen-${i + 1}`, color: i % 4, xp: 0, age: 1,
    soldier: false, farmer: false, at: 'ship' }));
  const slots = Array(RULES.shipSlotsDefault).fill(null);
  for (let b = 0; b < henBoxes; b++) {
    const [who, ...companions] = hens.slice(b * hensPerBox, (b + 1) * hensPerBox).map(h => h.id);
    slots[b] = { item: 'chicken', count: hensPerBox, who, companions };
  }
  const towed = { ...newTrailer(), hitched: true };
  trailer.forEach(([item, count], i) => { towed.slots[i] = { item, count }; });
  const site = { ...makeStation(SITE_ID, save.player), pen: [], floor: { slots: [], loose: [] }, jeep: { at: 'ship' },
    layout: { ship: { ...D.ship }, [PARKING_IDS[0]]: { ...D.jeep }, [PARKING_IDS[1]]: { ...D.trailer } } };
  const own = save.chickens.filter(c => c.id === 'jeep').map(c => ({ ...c, at: 'jeep' }));
  return { ...save, hands: null, trip: null, shipParts: [], stations: [site], chickens: [...own, ...hens],
    ship: { ...save.ship, slots, jeep: { facingOut: false }, trailer: towed } };
}

export const arrivalGame = game => ({ ...game, save: arrivalLoad(structuredClone(game.save)), keep: () => {} });
