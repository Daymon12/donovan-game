// The jetpack button on foot, the one control for flying: how high he is and how he is seen. Held, he flies up; let go early, he falls.
// Held longer he flips to always flying: the view dips down and the pointer comes out (loft-mark.js). Held again up there he goes higher,
// and stays where it is let go; a tap brings him down a step, and two quick taps (or a tap at the lowest) drop him to the ground.
// createJetButton(s, { onFoot(), boost(), view(i) }) gives { shown(), lit(), down(), up(), update(dtMs) }: boost() is what the button does
// in a vehicle (or null); view(0) takes him up there and view(2) brings him down behind his back. s.loftHigh is how high he is to be.
import { TUNING } from './tuning.js';

// Is there too little room over him to be up there?
export function roofOver(s, high) {
  const { x, y, z } = s.player.position;
  return (s.blockers?.ceilingAt?.(x, z, y, 1) ?? Infinity) - (s.blockers?.floorAt?.(x, z, y) ?? 0) < high * 1.3;
}

export function createJetButton(s, { onFoot, boost, view }) {
  const L = TUNING.loft, [low, top] = L.high, flying = () => s.zoomMode === 0 && onFoot();
  let held = null, clock = 0, tapped = -Infinity; // (held: { ms, up: up there already, flipped: by this press })
  const sink = () => {
    if (clock - tapped <= L.twiceMs || s.loftHigh <= low) {
      tapped = -Infinity;
      return view(2);
    }
    tapped = clock;
    s.loftHigh = Math.max(low, s.loftHigh - L.step);
    return undefined;
  };
  return {
    shown: () => onFoot() || !!boost(),
    lit: () => !!s.walker.jetting,
    down() {
      if (!onFoot()) return void boost()?.();
      held = { ms: 0, up: flying(), flipped: false };
      if (!held.up) s.walker.jetpack(true);
    },
    up() {
      const was = held;
      held = null;
      s.walker.jetpack(false);
      if (was?.up && !was.flipped && was.ms < L.tapMs && flying()) sink();
    },
    update(dtMs) {
      clock += dtMs;
      if (!held) return;
      held.ms += dtMs;
      if (!held.up && held.ms >= L.flipMs && onFoot() && s.walker.jetting && !roofOver(s, low)) {
        const high = s.player.position.y - s.walker.ground;
        held.up = held.flipped = true;
        view(0);
        s.loftHigh = Math.max(low, high);
      }
      if (held.up && flying() && (held.flipped || held.ms >= L.tapMs)) s.loftHigh = Math.min(top, s.loftHigh + L.climb * dtMs);
    },
  };
}
