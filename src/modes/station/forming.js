// Things that come to be out of a beam of light and go back into it: the small ship, its orb and the vehicles (garage.js), and he himself as
// he beams to the other deck (beam.js).
import { TUNING } from './tuning.js';

const F = TUNING.form;
const smooth = t => t * t * (3 - 2 * t);

// Something that forms out of a beam of light: node grows up out of its foot. size: the beam's, in the units of parent, and how long
// it takes (ms); own: node's scale.
export function createForming(scene, node, size, paint, parent = node.parent, own = node.scaling.x || 1) {
  const beam = BABYLON.MeshBuilder.CreateCylinder('forming', { diameter: size.wide, height: size.high, tessellation: 24 }, scene);
  Object.assign(beam, { material: paint, parent, isPickable: false });
  let t = 1, way = 1;
  const show = () => {
    const k = Math.max(0.001, smooth(t)), wide = own * (0.25 + 0.75 * k);
    node.scaling.set(wide, own * k, wide);
    beam.setEnabled(t < 1 && node.isEnabled());
    beam.scaling.set(1 - t * 0.6, 1, 1 - t * 0.6);
    beam.visibility = 1 - t;
    const { x, y, z } = node.position;
    beam.position.set(x, y + size.high / 2, z);
  };
  show();
  return { start() { [t, way] = [0, 1]; show(); }, leave() { way = -1; }, done: () => t >= 1, get share() { return t; },
    update(dtMs) {
      if (way > 0 ? t >= 1 : t <= 0) return;
      t = Math.max(0, Math.min(1, t + way * dtMs / (size.ms ?? F.ms)));
      if (t <= 0) node.setEnabled(false);
      show();
    } };
}
