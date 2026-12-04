// What the station lets the force lift and where things may land (S111, S112, S122): the rules the kit's force asks for. A
// crate, veteran chicken, vehicle or building can be moved on the station floor. Cargo can also go into the ship or trailer.
// Young chickens on the floor run from the Force. A log or a loose piece let go on a storage goes in (S233); a building from the
// workbench is set down where it is let go (S234). A tool lifted out of his backpack's ring is set down on the ground or in the trailer
// (S238), or goes back to its ring; the shovel paints the ground it floats over (S246) and the fence tool lays fences (S248).
// The mechanic itself is in kit/controls/force.js.
import {
  fromShip, intoShip, ontoSpot, fromSpot, fromPen, intoPen, fromFloor, ontoFloor, backIntoShip, placeBuilding, returnBoxItem,
} from '../../core/home.js';
import { lightPad } from '../controls/touch.js';
import { createGrid } from '../grid.js';
import { snapLoose } from './snap.js';
import { chickenRank, LEADER_RANK } from '../../core/chickens.js';
import { packTrailer, unpackTrailer, trailerOf } from '../../core/trailer.js';
import { intoStorage } from '../../core/storage.js';
import { intoBackpack, outOfBackpack } from '../../core/tools.js';
import { TUNING } from './tuning.js';

const T = TUNING.force;
const PAINTERS = ['shovel', 'fence-tool']; // (the tools that work the ground as the Force carries them)
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function stationLifting({ game, s, scene = null }) {
  const { lists, save } = game, here = s.station, sound = game.sound || {};
  const heldNode = () => s.cargo.nodes().find(n => n.kind === 'held');
  let trailerDirty = false, penDrop = null;
  function commit() {
    snapLoose(game, s);
    if (trailerDirty) s.trailer.refresh();
    else s.cargo.refresh();
    trailerDirty = false;
    s.pen.sync(here.pen, penDrop ?? s.player.position);
    penDrop = null;
    game.keep();
  }
  const updateTrailer = ok => { trailerDirty ||= ok; return ok; };
  const loadTrailer = i => updateTrailer(packTrailer(save, here, i));
  const penChicken = at => {
    if (!intoPen(save, here)) return false;
    penDrop = at;
    return true;
  };
  const freeSpots = () => s.rooms.floor.filter(n => here.floor.slots[n.spot] === null);
  const freeSlots = () => s.cargo.nodes().filter(n => n.kind === 'slot' && save.ship.slots[n.slot] === null);
  const L = s.layout;
  // On the ship: on it, or on (or close to) one of its circles while the bin is open: that is the circle it goes into.
  const nearCircle = pt => s.cargo.nodes().some(n => n.kind === 'slot' && far(pt, n.position) <= T.snap);
  const onShip = (pt, thing) => thing?.kind === 'ship' || thing?.kind === 'slot' || nearCircle(pt)
    || far(pt, L.get('ship')) <= TUNING.solid.ship.r + T.shipReach;
  const floorClear = pt => !s.blockers.blocked(pt.x, pt.z) && !['square', 'station'].some(id => L.inJeepSquare(pt, TUNING.spots.crateR, id))
    && !['ship', 'station'].some(id => L.inTrailerSquare(pt, TUNING.spots.crateR, id));
  const fitsCrate = pt => save.hands?.single || s.inspection.canPlace(pt);

  // Where a crate goes for pt (with thing under the finger): { kind, move }, or null when it cannot go there. The open
  // floor is a place for a drag that lets go there, not for a tap (a tap there cancels).
  function crateWhere(pt, thing) {
    const near = [...freeSpots(), ...freeSlots()].filter(n => far(pt, n.position) <= T.snap)
      .sort((a, b) => far(pt, a.position) - far(pt, b.position))[0];
    if (near?.kind === 'slot') return { kind: 'ship', move: () => backIntoShip(save, near.slot, here) };
    if (near) return { kind: 'spot', move: () => fitsCrate(near.position) && ontoSpot(save, near.spot, here) };
    if (onShip(pt, thing)) return { kind: 'ship', move: () => intoShip(save, lists, here) };
    if (!floorClear(pt) || !s.inspection.clearance(pt, TUNING.spots.crateR)) return null;
    return { kind: 'floor', move: () => fitsCrate(pt) && ontoFloor(save, pt, here) };
  }

  function henWhere(pt, thing) {
    const pen = L.box('pen');
    const inside = Math.abs(pt.x - pen.x) < pen.w / 2 && Math.abs(pt.z - pen.z) < pen.d / 2;
    if (thing?.kind === 'pen' || inside) return { kind: 'pen', move: () => penChicken(inside ? pt : pen) };
    if (onShip(pt, thing)) return { kind: 'ship', move: () => intoShip(save, lists, here) };
    if (s.blockers.blocked(pt.x, pt.z)) return null;
    return { kind: 'floor', move: () => s.flock.putDown(pt, origin?.leader) };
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
    if (!L.fits(building.id, at) || s.inspection.overlaps(L.box(building.id, at)) || !placeBuilding(save, building.id, at, here)) return false;
    L.apply(building.id, building.node);
    building.node.position.y = building.id === 'ship' ? TUNING.ship.y : 0;
    return true;
  };

  const overTrailer = (pt, thing) => ['trailer', 'trailer-box'].includes(thing?.kind) || s.trailer.acceptsPoint(pt);
  const where = (pt, thing) => {
    const circle = thing?.kind === 'crate-item' ? thing.node : s.inspection.at(pt);
    if (circle) return { kind: 'crate', move: () => {
      const source = s.inspection.put(circle);
      return source?.trailer ? updateTrailer(true) : !!source;
    } };
    if (overTrailer(pt, thing)) return { kind: 'trailer', move: () => loadTrailer() };
    const storage = save.hands?.single && !save.hands.who && (thing?.kind === 'storage' ? thing.node : s.storages.near(pt));
    if (storage) return { kind: 'storage', move: () => intoStorage(save, here, storage.storage) };
    return save.hands?.who ? henWhere(pt, thing) : crateWhere(pt, thing);
  };
  // Where the thing in the air came from, to put it back exactly there.
  let origin = null;
  const settle = () => {
    const o = origin;
    if (!o) return false;
    if (o.kind === 'slot') return backIntoShip(save, o.i, here) || intoShip(save, lists, here);
    if (o.kind === 'spot') return ontoSpot(save, o.i, here);
    if (o.kind === 'loose') return ontoFloor(save, o.at, here);
    if (o.kind === 'trailer-box') return loadTrailer(o.i);
    if (o.kind === 'backpack-ring') return intoBackpack(save, here, o.i);
    if (o.kind === 'crate-item') {
      const ok = returnBoxItem(save, o.source, here);
      return o.source.trailer ? updateTrailer(ok) : ok;
    }
    if (o.kind === 'jeep-hen') return s.flock.returnToJeep(o.at);
    if (o.kind === 'walking-hen') return s.flock.putDown(o.at, o.leader);
    return penChicken(o.at);
  };

  function liftChicken(node) {
    const who = node.who, hen = save.chickens.find(c => c.id === who);
    if (!hen || save.hands) return null;
    if (chickenRank(hen) < LEADER_RANK) { s.flock.scare(who); return null; }
    const onGun = node === jeepKit().jeep.hen;
    const from = onGun ? node.getAbsolutePosition?.() ?? jeepKit().jeep.position : node.position;
    const at = { x: from.x, z: from.z }, leader = hen.roam?.leader;
    const kind = hen.at === 'jeep' ? 'jeep-hen' : hen.at === 'pen' ? 'pen' : 'walking-hen';
    if (!(s.flock.take(who) || fromPen(save, who, here))) return null;
    origin = { kind, at: onGun ? null : at, leader };
    return at;
  }

  // The ring a floating thing would land on turns white (S114): the nearest free spot or ship slot within snap reach.
  let hot = null;
  const grid = scene ? createGrid(scene) : null;
  // The shovel floating over the ground paints it like a brush (S246), with a dig each square; the fence tool lays fences (S248).
  let dig = 1;
  const work = at => {
    const tool = save.hands?.item, node = heldNode();
    const done = tool === 'shovel' ? s.ground?.brush(at) : tool === 'fence-tool' && s.fences.lay(at, node);
    if (done && node) node.rotation.z = (dig = -dig) * T.dig;
  };
  const hover = at => {
    if (at && save.hands?.tool) work(at);
    if (s.parkingPads.active && at) return s.parkingPads.preview(at);
    if (building && at) { // (a building or the ship: the squares it would take are marked, red where it cannot go, S130)
      const turn = quarter(building.node.rotation.y);
      const cells = L.cells(building.id, { x: Math.round(at.x), z: Math.round(at.z), turn });
      grid?.show(cells.map(cell => ({ ...cell, bad: cell.bad || s.inspection.overlaps(cell) })));
      if (building.id === 'ship') s.cargo.follow({ x: at.x, z: at.z, turn }); // (its circles go with it, not only when it lands)
      return;
    }
    grid?.hide();
    if (building || jeeping || s.trailer.floating || s.tractor.floating || s.workbench.floating) return;
    const box = at && save.hands && !save.hands.who && !save.hands.single;
    const spot = box && freeSpots().filter(n => far(at, n.position) <= T.snap).sort((a, b) => far(at, a.position) - far(at, b.position))[0];
    const show = box && !overTrailer(at) && !onShip(at);
    const clear = !!spot || (show && floorClear(at) && s.inspection.clearance(at, TUNING.spots.crateR));
    const opens = s.inspection.preview(show ? spot?.position ?? at : null, clear);
    if (box) heldNode()?.setOpen(opens);
    const slots = s.cargo.nodes().filter(n => n.kind === 'slot');
    const places = save.hands?.who ? slots : [...freeSpots(), ...freeSlots()]; // (a chicken is never put on a spot)
    const pads = at ? places.filter(n => far(at, n.position) <= T.snap) : [];
    const cratePad = at && s.inspection.at(at);
    const target = cratePad ? (s.inspection.canPut(cratePad) ? cratePad : null)
      : pads.sort((a, b) => far(at, a.position) - far(at, b.position))[0] ?? null;
    if (hot && target !== hot) lightPad(hot, 0);
    hot = target;
    if (hot) lightPad(hot, 1);
  };

  // How heavy a thing is for the Force (S249, S247): the ship, a building or vehicle, a storage, the shovel or fence tool (they paint
  // and lay fences as they float), or small.
  const forceWeight = ({ kind, id, node }) => {
    if (kind === 'building') return id === 'ship' ? 'ship' : 'building';
    if (['jeep', 'trailer', 'tractor'].includes(kind)) return 'building';
    if (kind === 'blueprint') return node.building === 'storage' ? 'storage' : 'small';
    return save.hands?.tool && PAINTERS.includes(save.hands.item) ? 'painting' : 'small';
  };
  return {
    hover,
    // source: { kind: 'slot' | 'crate' | 'chicken', node }. What it gives says too how heavy it is for the Force (S249).
    lift(source) {
      const lifted = this.liftFrom(source);
      return lifted && { ...lifted, weight: forceWeight(source) };
    },
    // The thing itself taken up from where it was.
    liftFrom({ kind, node, id }) {
      if (s.loading?.busy || s.aboard || jeepKit().driving || s.tractor.driving) return null;
      if (kind === 'parking-pad') return s.parkingPads.lift(node);
      if (kind === 'building') return liftBuilding({ id, node });
      if (kind === 'trailer') return s.trailer.lift();
      if (kind === 'tractor') return s.tractor.lift(); // (S219: onto the trailer, it parks inside)
      if (kind === 'blueprint') return s.workbench.lift(node); // (S234: a grey model cannot be lifted)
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
      } else if ((kind === 'crate' || kind === 'loose-item') && node.spot !== undefined) {
        from = s.rooms.floor[node.spot].position; // (a crate on a circle is placed relative to it: its own position is not the floor's)
        origin = { kind: 'spot', i: node.spot };
        ok = fromSpot(save, node.spot, here);
      } else if (kind === 'crate' || kind === 'loose-item') {
        origin = { kind: 'loose', at: { x: node.position.x, z: node.position.z } };
        ok = fromFloor(save, node.loose, here);
      } else if (kind === 'trailer-box') {
        const i = node.boxIndex;
        if (trailerOf(save, here).slots[i]?.who) return null;
        from = node.getAbsolutePosition?.() ?? s.trailer.position();
        origin = { kind, i };
        ok = updateTrailer(unpackTrailer(save, here, i));
      } else if (kind === 'backpack-ring') {
        origin = { kind, i: node.ring };
        ok = outOfBackpack(save, node.ring, here);
      } else if (kind === 'crate-item') {
        const source = s.inspection.take(node, { force: true });
        if (!source) return null;
        origin = { kind, source };
        ok = source.trailer ? updateTrailer(true) : true;
      } else {
        from = liftChicken(node);
        ok = !!from;
      }
      if (!ok) return null;
      s.cargo.forcing = true; // (it floats instead of being carried in the hands)
      commit();
      hot = null; // (the pads were just redrawn)
      if (save.hands.who) sound.bawk?.(0.25, 1.2);
      else sound.drum?.(true, 0.2);
      return { node: heldNode(), from };
    },
    put(pt, thing) {
      if (s.parkingPads.active) return s.parkingPads.put(pt);
      if (s.trailer.floating) return s.trailer.placeLifted(pt);
      if (s.tractor.floating) return s.tractor.placeLifted(pt);
      if (s.workbench.floating) return s.workbench.placeLifted(pt);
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
      if (s.parkingPads.active) return s.parkingPads.rotate();
      if (building) building.node.rotation.y = L.quarter(building.node.rotation.y);
    },
    canRotate: () => !!building || s.parkingPads.active,
    canConfirm: () => !!building || s.parkingPads.active,
    // A tap on a circle, the ship or the pen sends it there; a tap on bare floor cancels (S118).
    isTarget(pt, thing) {
      if (s.parkingPads.active) return false;
      if (s.trailer.floating) return s.trailer.onSquare(pt, 12);
      if (s.tractor.floating) return s.trailer.acceptsPoint(pt);
      if (s.workbench.floating) return false; // (dragged out and let go: a tap cancels)
      if (jeeping) return !!jeepKit().park.snapTarget(pt);
      if (building) return false; // (a building is set down with the check mark: a tap anywhere cancels)
      const target = where(pt, thing);
      const hen = save.chickens.find(c => c.id === save.hands?.who);
      return !!target && (target.kind !== 'floor' || chickenRank(hen) === LEADER_RANK);
    },
    settle() {
      if (s.parkingPads.active) return true;
      if (s.trailer.floating || s.tractor.floating || s.workbench.floating) return true;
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
    canDiscard: () => false,
    refuse: node => s.feel.shake(node),
    done() {
      if (s.parkingPads.active) s.parkingPads.finish();
      if (s.trailer.floating) s.trailer.finishLift();
      if (s.tractor.floating) s.tractor.finishLift();
      if (s.workbench.floating) s.workbench.finishLift();
      jeeping = null;
      if (jeepKit()) jeepKit().floating = false;
      hover(null);
      s.cargo.forcing = false;
      s.shipFloating = false;
      building = null;
      commit();
      sound.drum?.(true, 0.2);
    },
  };
}
