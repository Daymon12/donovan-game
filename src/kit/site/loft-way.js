// The way he faces up on his jetpack: always straight ahead in the view, so the thumbstick slides him forward, back, left and right
// without turning him. A finger drawn sideways over the ground turns him and the view with him, also while the Force holds a thing; only
// then does he turn to it. A finger held still does nothing: things are selected by a tap, and lifted by the move button (loft-aim.js).
// createLoftWay(s) gives { way (radians, as his rotation), gesture(g) (true when it was a turn), update(dtMs) }.
import { turnToward } from '../gait.js';
import { TUNING } from './tuning.js';

export function createLoftWay(s) {
  const { player } = s;
  let way = player.rotation.y, was = false, from = null;
  const up = () => !!s.walker.lofty;
  return {
    get way() { return way; },
    gesture({ type, x }) {
      const holding = up() && !!s.force?.active; // (what he holds goes where the crosshair is, never after a finger)
      if (type === 'dragStart' || type === 'hold') from = up() ? x : null;
      if (type === 'dragEnd' || type === 'holdEnd') { from = null; return holding; }
      if (from === null) return false;
      if (type === 'drag' || type === 'holdMove') {
        way += (x - from) * TUNING.loft.drag;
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
