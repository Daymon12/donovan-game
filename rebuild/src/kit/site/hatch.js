// Chickens hopping out of their boxes and back in (S216), on a planet's dock (the station keeps them boxed until he takes one): once
// the ship has unloaded, its chickens hop out of their open crates one at a time and wander round their circles (out); when it loads
// to leave, every one of them walks back to its own crate and hops in, one at a time, before the crates go up the ramp (home). Where
// each one is stays in the save (core/home.js hopOutOfShip, hopIntoShip), so none is ever lost (G9). createHatch({ scene, s, game })
// gives { out(), home(then), away(), busy, update(dtMs) }.
import { hopOutOfShip, hopIntoShip } from '../../core/home.js';
import { makeHen } from '../hen.js';
import { TUNING } from './tuning.js';

const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function createHatch({ scene, s, game }) {
  const T = TUNING.hatch, { save, lists } = game, L = s.layout;
  let leaving = [], hops = [], wait = 0, homing = null, outCount = 0;
  const hen = who => save.chickens.find(c => c.id === who);
  const outside = () => save.chickens.filter(c => c.at === 'station' && c.roam?.station === s.station.id && Number.isInteger(c.roam.box));
  const crate = i => ({ ...L.slot(i, save.ship.slots.length), y: T.rim });
  // Beside its crate, on the side away from the ship: where it lands hopping out (n spreads them) and stands to hop back in.
  const beside = (i, n = 0) => {
    const p = L.slotLocal(i), side = Math.sign(p.x) || 1;
    return L.local('ship', [p.x + side * (T.land + (n % 3) * T.spread), p.z - Math.floor(n / 3) * T.spread + T.spread / 2]);
  };
  const hop = (who, from, to, then) => {
    const node = makeHen(scene, hen(who));
    node.kind = null;
    node.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
    hops.push({ who, node, from, to, t: 0, then });
  };
  const hopOut = i => {
    const spot = beside(i, outCount++), who = hopOutOfShip(save, i, spot, s.station);
    if (!who) return;
    s.cargo.refresh();
    game.keep();
    hop(who, crate(i), { ...spot, y: 0 }, () => s.followers.add(who, spot));
  };
  const hopIn = who => {
    const node = s.followers.node(who), i = hen(who)?.roam?.box;
    if (!node) return;
    const from = { x: node.position.x, y: 0, z: node.position.z };
    s.followers.remove(who);
    hop(who, from, crate(i), () => {
      if (hopIntoShip(save, lists, who, s.station)) game.keep();
      s.cargo.refresh();
    });
  };
  // Homeward: each one still outside walks to its crate; the first one there hops in, then the next.
  const callHome = dtMs => {
    homing.ms += dtMs;
    for (const c of outside()) {
      if (!s.followers.has(c.id) || hops.some(h => h.who === c.id)) continue;
      const stand = beside(c.roam.box), node = s.followers.node(c.id);
      const there = far(node.position, stand) < T.reach || homing.ms > T.giveUpMs; // (too long: it hops in from where it is)
      if (there && wait <= 0) {
        hopIn(c.id);
        wait = T.gapMs;
      } else if (!there) s.followers.sendTo(c.id, stand, null, { pace: TUNING.follow.catchUp });
    }
    if (!outside().length && !hops.length) {
      const { then } = homing;
      homing = null;
      then();
    }
  };
  return {
    // The ship has unloaded: every chicken in a box hops out, one at a time.
    out() {
      outCount = 0;
      leaving = save.ship.slots.flatMap((slot, i) => (slot?.who ? Array(slot.count).fill(i) : []));
    },
    away: () => outside().length > 0,
    home(then) {
      leaving = [];
      homing = { then, ms: 0 };
    },
    get busy() {
      return !!homing || leaving.length > 0 || hops.length > 0;
    },
    update(dtMs) {
      wait -= dtMs;
      for (const h of hops) {
        h.t = Math.min(1, h.t + dtMs / T.hopMs);
        const arc = Math.sin(h.t * Math.PI) * T.high;
        h.node.position.set(h.from.x + (h.to.x - h.from.x) * h.t, h.from.y + (h.to.y - h.from.y) * h.t + arc, h.from.z + (h.to.z - h.from.z) * h.t);
      }
      for (const h of hops.filter(one => one.t >= 1)) {
        h.node.dispose();
        h.then();
      }
      hops = hops.filter(h => h.t < 1);
      if (leaving.length && wait <= 0 && !s.loading.busy) {
        hopOut(leaving.shift());
        wait = T.gapMs;
      }
      if (homing) callHome(dtMs);
    },
  };
}
