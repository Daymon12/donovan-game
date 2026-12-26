// The way he faces up on his jetpack, until he lands: always straight ahead in the view, so the thumbstick slides him forward, back, left and right
// without turning him. A finger drawn sideways over the ground turns him and the view with him. Only while the scanner points at a
// thing or the Force holds one does he turn to it.
// createLoftWay(s) gives { way (radians, as his rotation), gesture(g) (true when it was a turn), update(dtMs) }.
import { turnToward } from '../gait.js';
import { TUNING } from './tuning.js';

export function createLoftWay(s) {
  const { player } = s;
  let way = player.rotation.y, was = false, from = null;
  const up = () => !!s.aloft?.();
  return {
    get way() { return way; },
    gesture({ type, x }) {
      if (type === 'dragStart' || type === 'hold') from = up() ? x : null;
      if (type === 'dragEnd' || type === 'holdEnd') from = null;
      if (from === null || s.force?.active) return false;
      if (type === 'drag' || type === 'holdMove') {
        way += (x - from) * TUNING.loft.drag;
        from = x;
      }
      return type !== 'hold'; // (held still on a thing, the Force may lift it)
    },
    update(dtMs) {
      if (up() && !was) way = player.rotation.y;
      was = up();
      if (was && !player.pointing && !s.force?.active) player.rotation.y = turnToward(player.rotation.y, way, dtMs, TUNING.loft.face);
    },
  };
}
