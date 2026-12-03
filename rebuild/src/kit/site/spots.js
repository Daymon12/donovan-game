// A landing site's floor spots (S52; a planet's dock too, S217): a circle on the floor for each of its floor slots, where crates are
// stored and stay. buildSpots(scene, station, layout) makes them where the layout puts them (layout.spotAt).
import { modelRoot } from '../paint.js';
import { makePad } from '../pad.js';
import { TUNING } from './tuning.js';

export function buildSpots(scene, { floor }, layout) {
  return floor.slots.map((_, i) => {
    const root = modelRoot('spot', scene), at = layout.spotAt(i);
    root.position.set(at.x, 0, at.z); // (rows run away from the ship)
    makePad(scene, root, TUNING.spots.pad);
    root.kind = 'spot';
    root.spot = i;
    return root;
  });
}
