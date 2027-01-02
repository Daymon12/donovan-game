// The beam between the decks. A pad takes him to the other one once he has stood on it a moment, and again only after he stepped off. There he forms
// out of light facing the view, which waits outside the tower's door, and walks out to it by himself till he is in full view. A new push on the
// walking stick takes over at once; one still held from before he was beamed counts for nothing till it is let go or points another way, so
// that he does not walk straight back onto the pad. The view stays on the side it is on (site.js, s.meet), so it never spins.
// createBeam(scene, s (the station's parts), K, station (the file's header), arrived()) gives { update(dtMs), pushed(push) (each frame the
// stick is pushed: its way), waits (that push counts for nothing now), walking (he walks out by himself), forming }.
import { glow } from '../../kit/paint.js';
import { createForming } from './forming.js';
import { TUNING } from './tuning.js';

const B = TUNING.beam;

export function createBeam(scene, s, K, station, arrived) {
  const { floors, walker, player: node } = s, paint = glow(scene, TUNING.form.color), pads = ['upper', 'lower'].map(name => {
    const { x, z } = floors.toUnits(station.pads[name]);
    return { x, y: floors.at(name, x, z).y, z };
  });
  paint.alpha = TUNING.form.seen;
  paint.backFaceCulling = false;
  const forming = createForming(scene, node, { ms: B.form.ms, wide: B.form.wide / K, high: B.form.high / K }, paint);
  let stood = 0, fresh = false, out = null, walking = false, held = null, last = null, asked = false, waits = false;
  const off = ({ x, y, z }) => (Math.abs(node.position.y - y) * K > 1 ? Infinity : Math.hypot(node.position.x - x, node.position.z - z) * K);
  const busy = () => s.site.force?.active || s.site.seated || s.rides.driving;
  // How far he can walk from the pad out of the door on that side (metres).
  const clear = (pad, side) => {
    let far = 0;
    while (far < B.out && !floors.blockers.blocked(pad.x, pad.z + side * (far + B.step) / K, pad.y)) far += B.step;
    return Math.min(far, B.out);
  };
  const go = to => {
    const side = Math.sin(s.follow.camera.alpha) > 0 ? 1 : -1; // (the door the view is at)
    walker.stop();
    walker.pace(1);
    node.position.set(to.x, to.y, to.z);
    [stood, fresh, walking, held] = [0, false, false, asked ? last : null];
    arrived();
    const best = clear(to, side) >= B.out || clear(to, side) >= clear(to, -side) ? side : -side, far = clear(to, best);
    out = far >= B.least ? { x: to.x, z: to.z + best * far / K } : null;
    s.site.meet(out ?? to, best > 0 ? 0 : Math.PI);
    forming.start();
  };
  const over = () => { [out, walking] = [null, false]; s.site.meet(null); };
  return {
    forming,
    get waits() { return waits; },
    get walking() { return !!out; },
    pushed([x, y]) {
      asked = true;
      last = Math.atan2(x, -y);
      if (held !== null && Math.abs(Math.atan2(Math.sin(last - held), Math.cos(last - held))) > B.same) held = null;
      waits = held !== null;
      if (!waits) over();
    },
    update(dtMs) {
      if (!asked) [held, waits] = [null, false]; // (the stick was let go)
      forming.update(dtMs);
      if (busy() || walker.lofty || node.gunAiming || node.strafeMode) over();
      if (out && walking && !walker.walking) out = null; // (there, or something came in his way)
      if (out && !walking && forming.share >= B.starts) { walking = true; walker.goTo(out); }
      const [a, b] = pads, here = off(a) < off(b) ? a : b, far = off(here);
      if (far > B.off) fresh = true;
      stood = fresh && far < B.on && !busy() ? stood + dtMs : 0;
      if (stood >= B.waitMs) go(here === a ? b : a);
      asked = false;
    },
  };
}
