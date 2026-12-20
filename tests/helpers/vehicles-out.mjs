// For tests of the vehicles themselves: the save as if he had driven them all off the board (core/board.js), each on its own parking
// place, and the two capsules he starts with gone.
import { homeOf } from '../../src/core/home.js';

export function vehiclesOut(save) {
  const station = homeOf(save);
  delete station.pod;
  station.floor.loose = station.floor.loose.filter(c => c.item !== 'capsule'); // (and the grass capsule)
  Object.assign(station, { cruiser: { at: null }, tractor: { at: null } });
  return save;
}
