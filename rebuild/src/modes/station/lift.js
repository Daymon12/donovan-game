// What the station lets the force lift and where things may land (S111, S112): the rules the kit's force asks for. A
// crate on a spot, in a ship slot or loose on the floor, or a chicken in the pen or a ship slot, can be lifted. A crate
// lands anywhere on the floor (snapping to a free spot if it is near one) or goes into the ship; a chicken goes into the
// pen or the ship and never anywhere else; a crate can be thrown away, a chicken never. Every move is one of
// core/home.js's, saved at once. The mechanic itself (floating, dragging, tapping) is in kit/controls/force.js.
import { fromShip, intoShip, ontoSpot, fromSpot, fromPen, intoPen, fromFloor, ontoFloor, flingAway } from '../../core/home.js';
import { lightPad } from '../../kit/controls/touch.js';
import { slotX } from './cargo.js';
import { TUNING } from './tuning.js';

const T = TUNING.force;
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function stationLifting({ game, s }) {
  const { lists, save } = game, here = s.station, sound = game.sound || {};
  const heldNode = () => s.cargo.nodes().find(n => n.kind === 'held');
  const commit = () => { game.keep(); s.cargo.refresh(); s.pen.sync(here.pen, s.player.position); };
  const freeSpots = () => s.rooms.floor.filter(n => here.floor.slots[n.spot] === null);
  const onShip = (pt, thing) => thing?.kind === 'ship' || thing?.kind === 'slot' || far(pt, TUNING.ship) <= TUNING.solid.ship.r + T.shipReach;

  // Where a crate lands for pt (with thing under the finger): the move to make, or null when it cannot go there.
  function crateMove(pt, thing) {
    if (onShip(pt, thing)) return () => intoShip(save, lists, here);
    const near = freeSpots().filter(n => far(pt, n.position) <= T.snap).sort((a, b) => far(pt, a.position) - far(pt, b.position))[0];
    if (near) return () => ontoSpot(save, near.spot, here);
    return s.blockers?.blocked(pt.x, pt.z) ? null : () => ontoFloor(save, pt, here);
  }

  // A chicken goes into the pen or the ship, never on the floor.
  function henMove(pt, thing) {
    const { x, z, width, depth } = TUNING.pen;
    if (thing?.kind === 'pen' || (Math.abs(pt.x - x) < width / 2 && Math.abs(pt.z - z) < depth / 2)) return () => intoPen(save, here);
    return onShip(pt, thing) ? () => intoShip(save, lists, here) : null;
  }

  // The ring a floating thing would land on turns white (S114): the nearest free spot or ship slot within snap reach.
  let hot = null;
  const hover = at => {
    const slots = s.cargo.nodes().filter(n => n.kind === 'slot');
    const places = save.hands?.who ? slots : [...freeSpots(), ...slots]; // (a chicken is never put on a spot)
    const pads = at ? places.filter(n => far(at, n.position) <= T.snap) : [];
    const target = pads.sort((a, b) => far(at, a.position) - far(at, b.position))[0] ?? null;
    if (target === hot) return;
    if (hot) lightPad(hot, 0);
    hot = target;
    if (hot) lightPad(hot, 1);
  };

  return {
    hover,
    // source: { kind: 'slot' | 'crate' | 'chicken', node }.
    lift({ kind, node }) {
      let ok, from = node.position;
      if (kind === 'slot') {
        from = { x: slotX(node.slot, save.ship.slots.length), z: TUNING.ship.z + TUNING.slots.z };
        ok = fromShip(save, node.slot, here);
      } else if (kind === 'crate' && node.spot !== undefined) {
        from = s.rooms.floor[node.spot].position; // (a crate on a circle is placed relative to it: its own position is not the floor's)
        ok = fromSpot(save, node.spot, here);
      } else if (kind === 'crate') ok = fromFloor(save, node.loose, here);
      else ok = fromPen(save, node.who, here);
      if (!ok) return null;
      s.cargo.forcing = true; // (it floats instead of being carried in the hands)
      commit();
      hot = null; // (the pads were just redrawn)
      if (save.hands.who) sound.bawk?.(0.25, 1.2);
      else sound.drum?.(true, 0.2);
      return { node: heldNode(), from };
    },
    put(pt, thing) {
      const move = save.hands?.who ? henMove(pt, thing) : crateMove(pt, thing);
      return !!move && move();
    },
    discard: () => flingAway(save, here),
    canDiscard: () => !save.hands?.who, // (cargo can be deleted; a chicken never)
    refuse: node => s.feel.shake(node),
    done(how) {
      hover(null);
      s.cargo.forcing = false;
      commit();
      if (how === 'discard') sound.boom?.(0.3);
      else sound.drum?.(true, 0.2);
    },
  };
}
