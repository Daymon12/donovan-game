// The jetpack button on foot, the one control for flying: how high he is and how he is seen. Held, he flies up; let go early, he falls.
// Once he is well up (aimMs) the view dips down until he lands, and he shoots at the middle of it (s.aloft(), loft-mark.js). Held
// longer he locks: always flying, which is build mode, with the pointer out; while he shoots it does not lock (busy()). Held again up there he goes higher,
// and stays where it is let go; a tap cuts the jets and he drops to the ground, unless the button is held again as he falls: that catches him.
// createJetButton(s, { onFoot(), boost(), view(i), busy() }) gives { shown(), lit(), down(), up(), update(dtMs) }: boost() is what the button does
// in a vehicle (or null); view(0) takes him up there and view(2) brings him down behind his back. s.loftHigh is how high he is to be.
import { TUNING } from './tuning.js';

// Is there too little room over him to be up there?
export function roofOver(s, high) {
  const { x, y, z } = s.player.position;
  return (s.blockers?.ceilingAt?.(x, z, y, 1) ?? Infinity) - (s.blockers?.floorAt?.(x, z, y) ?? 0) < high * 1.3;
}

export function createJetButton(s, { onFoot, boost, view, busy = () => false }) {
  const L = TUNING.loft, [low, top] = L.high, flying = () => s.zoomMode === 0 && onFoot();
  let air = false; // (up on his jets, or coming down off them)
  let held = null, falling = false; // (held: { ms, on: how long in all, up: up there already, flipped: by this press }; falling: his jets were cut up there)
  const height = () => s.player.position.y - s.walker.ground;
  const looks = () => {
    const lift = held?.on >= L.aimMs && s.walker.jetting && !s.force?.active && !roofOver(s, low);
    if (!onFoot()) air = false;
    else if (s.walker.lofty || lift) air = true;
    else if (!flying() && !s.walker.jetting && height() < 1) air = false;
  };
  s.aloft = () => air || !!s.walker.lofty;
  s.walker.slides = s.aloft;
  return {
    shown: () => onFoot() || !!boost(),
    lit: () => !!s.walker.jetting,
    down() {
      if (!onFoot()) return void boost()?.();
      held = { ms: 0, on: 0, up: flying(), flipped: false };
      if (!held.up && !falling) s.walker.jetpack(true);
    },
    up() {
      const was = held;
      held = null;
      s.walker.jetpack(false);
      if (was?.up && !was.flipped && was.ms < L.tapMs && flying()) {
        falling = true;
        view(2);
      }
    },
    update(dtMs) {
      if (falling && (flying() || height() < 1)) {
        falling = false;
        if (held && !held.up) s.walker.jetpack(true); // (down with the button already held: up again)
      }
      if (held) held.on += dtMs;
      looks();
      if (!held) return;
      held.ms = !held.up && busy() ? 0 : held.ms + dtMs;
      if (!held.up && held.ms >= (falling ? L.tapMs : L.flipMs) && onFoot() && (falling || s.walker.jetting) && !roofOver(s, low)) {
        const high = height();
        held.up = held.flipped = true;
        view(0);
        s.loftHigh = Math.max(low, high);
      }
      if (held.up && flying() && (held.flipped || held.ms >= L.tapMs)) s.loftHigh = Math.min(top, s.loftHigh + L.climb * dtMs);
    },
  };
}
