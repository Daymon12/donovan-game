// Crates near circles (S148): a crate lying on the open floor close to a white circle is in that circle, never left lying beside it.
// A floor spot takes it when it is empty; a circle of the ship takes it into the ship's slots when there is room (the ship's circles
// are where they are even while its bin is shut). Run when the station opens and after every move. Returns how many moved.
import { looseOf, looseOnto, looseIntoShip } from '../../core/home.js';
import { TUNING } from './tuning.js';

const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function snapLoose(game, s) {
  const { lists, save } = game, here = s.station, n = save.ship.slots.length;
  let moved = 0;
  for (let i = looseOf(here).length - 1; i >= 0; i--) {
    const crate = looseOf(here)[i];
    const spot = (s.rooms.floor || []).filter(p => here.floor.slots[p.spot] === null && far(crate, p.position) <= TUNING.force.snap)
      .sort((a, b) => far(crate, a.position) - far(crate, b.position))[0];
    if (spot) {
      moved += looseOnto(save, i, spot.spot, here) ? 1 : 0;
      continue;
    }
    const ring = save.ship.slots.some((_, j) => far(crate, s.layout.slot(j, n)) <= TUNING.force.snap);
    if (ring) moved += looseIntoShip(save, lists, i, here) ? 1 : 0;
  }
  return moved;
}
