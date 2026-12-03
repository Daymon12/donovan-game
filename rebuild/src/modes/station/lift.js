// What the station lets the force lift and where things may land (S111, S112, S122): the rules the kit's force asks for. A
// crate on a spot, in a ship slot or loose on the floor, a chicken in the pen or a ship slot, and the buildings and the
// ship themselves (turned a quarter-turn with the rotate emblem, set down on clear floor, never deleted) can be lifted. A crate
// lands anywhere on the floor (snapping to a free spot if it is near one) or goes into the ship; a chicken goes into the
// pen or the ship and never anywhere else; a crate can be thrown away, a chicken never. Every move is one of
// core/home.js's, saved at once. The mechanic itself (floating, dragging, tapping) is in kit/controls/force.js.
import {
  fromShip, intoShip, ontoSpot, fromSpot, fromPen, intoPen, fromFloor, ontoFloor, flingAway, backIntoShip, placeBuilding, looseOf,
} from '../../core/home.js';
import { lightPad } from '../../kit/controls/touch.js';
import { createGrid } from '../../kit/grid.js';
import { snapLoose } from './snap.js';
import { TUNING } from './tuning.js';

const T = TUNING.force;
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function stationLifting({ game, s, scene = null }) {
  const { lists, save } = game, here = s.station, sound = game.sound || {};
  const heldNode = () => s.cargo.nodes().find(n => n.kind === 'held');
  const commit = () => { snapLoose(game, s); game.keep(); s.cargo.refresh(); s.pen.sync(here.pen, s.player.position); };
  const freeSpots = () => s.rooms.floor.filter(n => here.floor.slots[n.spot] === null);
  const freeSlots = () => s.cargo.nodes().filter(n => n.kind === 'slot' && save.ship.slots[n.slot] === null);
  const L = s.layout;
  // On the ship: on it, or on (or close to) one of its circles while the bin is open: that is the circle it goes into.
  const nearCircle = pt => s.cargo.nodes().some(n => n.kind === 'slot' && far(pt, n.position) <= T.snap);
  const onShip = (pt, thing) => thing?.kind === 'ship' || thing?.kind === 'slot' || nearCircle(pt)
    || far(pt, L.get('ship')) <= TUNING.solid.ship.r + T.shipReach;

  // Where a crate goes for pt (with thing under the finger): { kind, move }, or null when it cannot go there. The open
  // floor is a place for a drag that lets go there, not for a tap (a tap there cancels).
  function crateWhere(pt, thing) {
    const near = [...freeSpots(), ...freeSlots()].filter(n => far(pt, n.position) <= T.snap)
      .sort((a, b) => far(pt, a.position) - far(pt, b.position))[0];
    if (near?.kind === 'slot') return { kind: 'ship', move: () => backIntoShip(save, near.slot, here) };
    if (near) return { kind: 'spot', move: () => ontoSpot(save, near.spot, here) };
    if (onShip(pt, thing)) return { kind: 'ship', move: () => intoShip(save, lists, here) };
    if (s.blockers?.blocked(pt.x, pt.z) || ['square', 'station'].some(id => L.inJeepSquare(pt, TUNING.spots.crateR, id))) return null;
    return { kind: 'floor', move: () => {
      if (!s.inspection.canOpen(pt) || !ontoFloor(save, pt, here)) return false;
      s.inspection.open(looseOf(here).at(-1));
      return true;
    } };
  }

  // A chicken goes into the pen or the ship, never on the floor.
  function henWhere(pt, thing) {
    const pen = L.box('pen');
    if (thing?.kind === 'pen' || (Math.abs(pt.x - pen.x) < pen.w / 2 && Math.abs(pt.z - pen.z) < pen.d / 2)) {
      return { kind: 'pen', move: () => intoPen(save, here) };
    }
    return onShip(pt, thing) ? { kind: 'ship', move: () => intoShip(save, lists, here) } : null;
  }

  // The jeep in the air (S139): where it stood, so it can go back. It snaps onto its square when put near it, at any angle.
  let jeeping = null;
  const jeepKit = () => s.jeepKit;
  // A building or the ship in the air (S122): { id, node }, with where it stood so it can go back.
  let building = null;
  const quarter = turn => Math.round(turn / (Math.PI / 2)) * (Math.PI / 2);
  const liftBuilding = ({ id, node }) => {
    if (save.hands || (id === 'ship' && s.aboard)) return null;
    building = { id, node };
    if (id === 'ship') s.shipFloating = true;
    return { node, from: L.get(id), scale: node.scaling.x, reach: L.box(id).d / 2 };
  };
  // Sets the building down with its middle at pt, turned as it is now, when it fits the room.
  const putBuilding = pt => {
    const at = { x: Math.round(pt.x), z: Math.round(pt.z), turn: quarter(building.node.rotation.y) };
    if (!L.fits(building.id, at) || !placeBuilding(save, building.id, at, here)) return false;
    L.apply(building.id, building.node);
    building.node.position.y = building.id === 'ship' ? TUNING.ship.y : 0;
    return true;
  };

  const where = (pt, thing) => (save.hands?.who ? henWhere(pt, thing) : crateWhere(pt, thing));
  // Where the thing in the air came from, to put it back exactly there.
  let origin = null;
  const settle = () => {
    const o = origin;
    if (!o) return false;
    if (o.kind === 'slot') return backIntoShip(save, o.i, here) || intoShip(save, lists, here);
    if (o.kind === 'spot') return ontoSpot(save, o.i, here);
    if (o.kind === 'loose') return ontoFloor(save, o.at, here);
    return intoPen(save, here);
  };

  // The ring a floating thing would land on turns white (S114): the nearest free spot or ship slot within snap reach.
  let hot = null;
  const grid = scene ? createGrid(scene) : null;
  const hover = at => {
    if (building && at) { // (a building or the ship: the squares it would take are marked, red where it cannot go, S130)
      const turn = quarter(building.node.rotation.y);
      grid?.show(L.cells(building.id, { x: Math.round(at.x), z: Math.round(at.z), turn }));
      if (building.id === 'ship') s.cargo.follow({ x: at.x, z: at.z, turn }); // (its circles go with it, not only when it lands)
      return;
    }
    grid?.hide();
    const crate = at && save.hands && !save.hands.who ? heldNode() : null;
    if (crate) crate.setOpen(s.inspection.preview(at, save.hands));
    else s.inspection.hide();
    if (building || jeeping) return;
    const slots = s.cargo.nodes().filter(n => n.kind === 'slot');
    const places = save.hands?.who ? slots : [...freeSpots(), ...freeSlots()]; // (a chicken is never put on a spot)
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
    lift({ kind, node, id }) {
      if (s.loading?.busy) return null;
      if (kind === 'building') return liftBuilding({ id, node });
      if (kind === 'jeep') {
        const { jeep, park } = jeepKit(), p = jeep.position;
        jeeping = { x: p.x, z: p.z, turn: jeep.rotation.y, parked: park.parked, facingOut: park.facingOut };
        jeepKit().floating = true;
        park.leaveSquare();
        return { node: jeep, from: { x: p.x, z: p.z }, scale: jeep.scaling.x, reach: TUNING.jeep.spotD / 2, park };
      }
      let ok, from = node.position;
      if (kind === 'slot') {
        from = L.slot(node.slot, save.ship.slots.length);
        origin = { kind: 'slot', i: node.slot };
        ok = fromShip(save, node.slot, here);
      } else if (kind === 'crate' && node.spot !== undefined) {
        from = s.rooms.floor[node.spot].position; // (a crate on a circle is placed relative to it: its own position is not the floor's)
        origin = { kind: 'spot', i: node.spot };
        ok = fromSpot(save, node.spot, here);
      } else if (kind === 'crate') {
        origin = { kind: 'loose', at: { x: node.position.x, z: node.position.z } };
        ok = fromFloor(save, node.loose, here);
      } else {
        origin = { kind: 'pen' };
        ok = fromPen(save, node.who, here);
      }
      if (!ok) return null;
      if (!save.hands.who) s.inspection.open(null);
      s.cargo.forcing = true; // (it floats instead of being carried in the hands)
      commit();
      hot = null; // (the pads were just redrawn)
      if (save.hands.who) sound.bawk?.(0.25, 1.2);
      else sound.drum?.(true, 0.2);
      return { node: heldNode(), from };
    },
    put(pt, thing) {
      if (jeeping) {
        const { park } = jeepKit();
        if (!park.snapTarget(pt) && s.blockers.blocked(pt.x, pt.z)) return false; // (not into a wall or a building)
        park.put(pt);
        return true;
      }
      if (building) return putBuilding(pt);
      const target = where(pt, thing);
      return !!target && target.move();
    },
    // Turns the building in the air a quarter-turn.
    rotate() {
      if (building) building.node.rotation.y = L.quarter(building.node.rotation.y);
    },
    canRotate: () => !!building,
    canConfirm: () => !!building, // (a building or the ship gets a check mark; a tap anywhere else cancels)
    // A tap on a circle, the ship or the pen sends it there; a tap on bare floor cancels (S118).
    isTarget(pt, thing) {
      if (jeeping) return !!jeepKit().park.snapTarget(pt);
      if (building) return false; // (a building is set down with the check mark: a tap anywhere cancels)
      const target = where(pt, thing);
      return !!target && target.kind !== 'floor';
    },
    settle() {
      if (jeeping) {
        const { drive, park } = jeepKit();
        if (jeeping.parked) {
          park.toSquare(jeeping.parked, jeeping.facingOut);
          return true;
        }
        drive.place(jeeping.x, jeeping.z, jeeping.turn);
        jeepKit().jeep.position.y = 0;
        return true;
      }
      if (!building) return settle();
      L.apply(building.id, building.node); // (back where it stood)
      building.node.rotation.y = L.get(building.id).turn;
      building.node.position.y = building.id === 'ship' ? TUNING.ship.y : 0;
      return true;
    },
    discard: () => flingAway(save, here),
    canDiscard: () => !building && !jeeping && !save.hands?.who, // (cargo can be deleted; a chicken, a building and the ship never)
    refuse: node => s.feel.shake(node),
    done(how) {
      jeeping = null;
      if (jeepKit()) jeepKit().floating = false;
      hover(null);
      s.cargo.forcing = false;
      s.shipFloating = false;
      building = null;
      commit();
      if (how === 'discard') sound.boom?.(0.3);
      else sound.drum?.(true, 0.2);
    },
  };
}
