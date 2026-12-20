// For tests of the vehicles themselves: the save as if he had driven them all off the board (core/board.js), each on its own parking
// place, and the garage capsule gone from the pod.
import { homeOf } from '../../src/core/home.js';

export function vehiclesOut(save) {
  const station = homeOf(save);
  delete station.pod;
  Object.assign(station, { cruiser: { at: null }, tractor: { at: null } });
  return save;
}
