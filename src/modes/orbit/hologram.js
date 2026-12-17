// Down on the planet as a hologram (S545, S565): the grid's hand in its purple mode (S568) sends him to the middle of the board, the land is at
// life size round him (one to one, as it always is, S590), and from there he stays near the middle: he walks freely about 10 ft (3 m) round it, and past that,
// as he runs, the land slides under him the other way (where it has no more land to give, he walks on, off the middle). He is see-through while he is
// down there. stop() brings him back, the land left as it is. He never leaves the ship: on the land he is only a projection of himself (what he can and
// cannot do there: S546 to S566). createHologram({ aboard, land }) gives { start(), stop(), on, pinned, update() }.
import { TUNING } from './tuning.js';

export function createHologram({ aboard, land }) {
  const H = TUNING.hologram;
  let state = 'off'; // (off, going to the middle, or pinned there)
  const look = see => { for (const mesh of aboard.player.getChildMeshes?.() ?? []) mesh.visibility = see; };
  const off = () => {
    if (state === 'off') return;
    state = 'off';
    look(1);
  };
  const pin = () => {
    if (state !== 'going') return;
    state = 'pinned';
    look(H.see);
  };
  return {
    get on() {
      return state !== 'off';
    },
    get pinned() {
      return state === 'pinned';
    },
    stop: off,
    start() {
      if (state !== 'off') return;
      state = 'going';
      aboard.walkTo(land.middle(), pin);
    },
    update() {
      if (state !== 'pinned') return;
      const at = aboard.place(), mid = land.middle();
      if (at.z > TUNING.aboard.front) return off(); // (he is back on the ship somehow: fell, or was put home)
      const dx = at.x - mid.x, dz = at.z - mid.z, off = Math.hypot(dx, dz), past = off - H.room; // (free inside his room, S570)
      if (past <= 0) return;
      const moved = land.slide(-dx / off * past, -dz / off * past);
      aboard.slide(moved.x, moved.z);
    },
  };
}
