// The way he faces up on his jetpack: always straight ahead in the view, so the thumbstick slides him forward, back, left and right
// without turning him. Two fingers drawn sideways, or the mouse with its right button, turn him and the view with him. One finger never
// does: it selects what it runs over (loft-aim.js), and while the Force holds a thing, or with digging or the fence in hand, it does nothing.
// createLoftWay(s) gives { way (radians, as his rotation), turn(dx) (by pixels), gesture(g) (true when it goes no further), update(dtMs) }.
import { turnToward } from '../gait.js';
import { toolOf } from '../controls/areas.js';
import { TUNING } from './tuning.js';

export function createLoftWay(s) {
  const { player } = s;
  let way = player.rotation.y, was = false, from = null;
  const up = () => !!s.walker.lofty;
  const takes = right => up() && (right || !!s.force?.active || toolOf(s.save) !== 'scanner');
  const turn = dx => { way += dx * TUNING.loft.drag; };
  return {
    get way() { return way; },
    turn,
    gesture({ type, x, right = false }) {
      const holding = up() && !!s.force?.active; // (what he holds goes where the crosshair is, never after a finger)
      if (type === 'dragStart' || type === 'hold') from = takes(right) ? x : null;
      if (type === 'dragEnd' || type === 'holdEnd') { from = null; return holding; }
      if (from === null) return false;
      if (type === 'drag' || type === 'holdMove') {
        if (right) turn(x - from);
        from = x;
      }
      return true;
    },
    update(dtMs) {
      if (up() && !was) way = player.rotation.y;
      was = up();
      if (was && !player.pointing && !s.force?.active) player.rotation.y = turnToward(player.rotation.y, way, dtMs, TUNING.loft.face);
    },
  };
}
