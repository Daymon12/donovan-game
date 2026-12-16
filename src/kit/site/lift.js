// What the station lets the force lift and where things may land (S111, S112, S122): the rules the kit's force asks for. A
// crate, chicken (any rank: the Force is the only way a chicken moves, S418), vehicle or building can be moved on the station
// floor. Cargo can also go into the ship or trailer. A log or a loose piece let go on a storage goes in (S233); a building from the
// workbench is set down where it is let go (S234). A tool lifted out of his backpack's ring is set down on the ground or in the trailer
// (S238), or goes back to its ring. A colour held in the backpack lifts the shovel to paint a stroke with it (S255, ground.js), and
// the fence tool lays fences as it floats (S248): those two work only while held, and let go they go back to their ring. A log or
// rock floating over others of its kind gathers them into a bundle (S262, core/bundle.js), set down scattered or put in a storage.
// A building placed from a list, like a storage, is lifted and turned because its group says so (core/groups.js, S265). A building
// is set down only on dirt (its group's 'dirt', S298, G31): while it floats its squares show, red where it cannot go. A building
// dragged off the flying ship's circles (S297, ship-rings.js) is built where it is let go.
// The mechanic itself is in kit/controls/force.js.
import {
  fromShip, intoShip, fromPen, intoPen, fromFloor, ontoFloor, backIntoShip, placeBuilding, returnBoxItem,
} from '../../core/home.js';
import { lightPad } from '../controls/touch.js';
import { createGrid } from '../grid.js';
import { snapLoose } from './snap.js';
import { chickenRank, LEADER_RANK } from '../../core/chickens.js';
import { packTrailer, unpackTrailer, trailerOf } from '../../core/trailer.js';
import { knows, kindOf } from '../../core/known.js';
import { floatingRide, ridden } from './ridden.js';
import { intoStorage } from '../../core/storage.js';
import { can, groupOf } from '../../core/groups.js';
import { intoBackpack, outOfBackpack } from '../../core/tools.js';
import { chooseTip } from '../../core/ground.js';
import { dirtUnder, footCells } from './ground.js';
import { bundleIntoStorage, bundleWeight, gather, scatter } from '../../core/bundle.js';
import { fromBarn } from '../../core/crops.js';
import { TUNING } from './tuning.js';

const T = TUNING.force;
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Whether a floating building has to stand on dirt (S298): a building, or the ship with its dock (the scaffold) round it.
const dirtBound = (s, building) => can(building.id, 'dirt') || (building.id === 'ship' && !!s.scaffold);
// The squares a floating storage or a building from the bench or the ship would take at at, or null.
function floatingFoot(s, building, at) {
  if (s.shipRings?.floating) return s.shipRings.cells(at);
  const foot = s.workbench.floating && s.workbench.foot();
  if (foot) return footCells(s, at, foot.w, foot.d); // (a placed building from the bench: its whole footprint)
  if (building?.keeper?.foot) return building.keeper.foot(building.id, at, quarter(building.node.rotation.y));
  const r = s.workbench.floating ? s.workbench.footR() : building?.keeper ? TUNING.storage.solid : 0;
  return r ? footCells(s, at, 2 * r, 2 * r) : null;
}

// Buildings kept in a list on the place, and the keeper in the site that lifts, places and settles them (storage.js).
const KEEPERS = Object.freeze({ storage: 'storages' });
const keeperOf = (s, kind) => (KEEPERS[kind] ? s[KEEPERS[kind]] : s.placed?.has(kind) ? s.placed : null); // (placed.js: the barn and others)
const quarter = turn => Math.round(turn / (Math.PI / 2)) * (Math.PI / 2);

// What a cargo slot or trailer box holds, for the kind it counts as (a box of chickens is chickens, S446).
const boxAt = (save, here, kind, node) => (kind === 'slot' ? save.ship.slots[node.slot]
  : kind === 'trailer-box' ? trailerOf(save, here)?.slots[node.boxIndex] : null);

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
  const freeSlots = () => s.cargo.nodes().filter(n => n.kind === 'slot' && save.ship.slots[n.slot] === null);
  const L = s.layout;
  // On the ship: on it, or on (or close to) one of its circles while the bin is open: that is the circle it goes into.
  const nearCircle = pt => s.cargo.nodes().some(n => n.kind === 'slot' && far(pt, n.position) <= T.snap);
  const onShip = (pt, thing) => thing?.kind === 'ship' || thing?.kind === 'slot' || nearCircle(pt)
    || far(pt, L.get('ship')) <= TUNING.solid.ship.r + T.shipReach;
  const floorClear = pt => !s.blockers.blocked(pt.x, pt.z) && !['square', 'station'].some(id => L.inJeepSquare(pt, TUNING.crate.r, id))
    && !['ship', 'station'].some(id => L.inTrailerSquare(pt, TUNING.crate.r, id));
  const fitsCrate = pt => save.hands?.single || s.inspection.canPlace(pt);
  const bundle = () => save.hands?.single && (save.hands.count ?? 1) > 1; // (S262)
  const setDown = pt => (bundle() ? scatter(save, here, pt, TUNING.bundle.gap) : ontoFloor(save, pt, here));
  // A bundle into a storage: what fits goes in; the rest stays up (false: it shakes).
  const storeBundle = storage => {
    if (!bundleIntoStorage(save, here, storage.storage)) return false;
    s.storages.refresh();
    game.keep();
    if (save.hands) s.cargo.pile(heldNode());
    return !save.hands;
  };

  // Where a crate goes for pt (with thing under the finger): { kind, move }, or null when it cannot go there. The open
  // floor is a place for a drag that lets go there, not for a tap (a tap there cancels).
  function crateWhere(pt, thing) {
    const near = freeSlots().filter(n => far(pt, n.position) <= T.snap).sort((a, b) => far(pt, a.position) - far(pt, b.position))[0];
    if (near) return { kind: 'ship', move: () => backIntoShip(save, near.slot, here) };
    if (onShip(pt, thing)) return { kind: 'ship', move: () => intoShip(save, lists, here) };
    if (!floorClear(pt) || !s.inspection.clearance(pt, TUNING.crate.r)) return null;
    return { kind: 'floor', move: () => fitsCrate(pt) && setDown(pt) };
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
  const liftPlaced = (kind, node) => { // (whether it lifts is its group's say)
    if (save.hands || !can(kind, 'lift')) return null;
    building = { id: kind, node, keeper: keeperOf(s, kind) };
    return building.keeper.lift(node);
  };
  const liftBuilding = ({ id, node }) => {
    if (save.hands || (id === 'ship' && s.aboard)) return null;
    building = { id, node };
    if (id === 'ship') s.shipFloating = true;
    return { node, from: L.get(id), scale: node.scaling.x, reach: L.box(id).d / 2 };
  };
  // Sets the building down with its middle at pt, turned as it is now, when it fits the room (and, bound to dirt, is on it).
  const putBuilding = pt => {
    if (building.keeper) return building.keeper.place(building.node, pt, quarter(building.node.rotation.y));
    const at = { x: Math.round(pt.x), z: Math.round(pt.z), turn: quarter(building.node.rotation.y) };
    if (!L.fits(building.id, at) || s.inspection.overlaps(L.box(building.id, at))) return false;
    if ((dirtBound(s, building) && !dirtUnder(s, L.box(building.id, at))) || !placeBuilding(save, building.id, at, here)) return false;
    L.apply(building.id, building.node);
    building.node.position.y = building.id === 'ship' ? TUNING.ship.y : 0;
    return true;
  };

  const overTrailer = (pt, thing) => ['trailer', 'trailer-box'].includes(thing?.kind) || s.trailer.acceptsPoint(pt);
  const where = (pt, thing) => {
    const own = s.dropAt?.(pt, thing); // (a place's own: hay into a pen's trough, a chicken into a pen, S314, S316)
    if (own) return own;
    const circle = thing?.kind === 'crate-item' ? thing.node : s.inspection.at(pt);
    if (circle && bundle()) return null; // (a crate's circle takes one at a time)
    if (circle) return { kind: 'crate', move: () => {
      const source = s.inspection.put(circle);
      return source?.trailer ? updateTrailer(true) : !!source;
    } };
    if (overTrailer(pt, thing)) return { kind: 'trailer', move: () => loadTrailer() };
    const storage = save.hands?.single && !save.hands.who && (thing?.kind === 'storage' ? thing.node : s.storages.near(pt));
    if (storage) return { kind: 'storage', move: () => (bundle() ? storeBundle(storage) : intoStorage(save, here, storage.storage)) };
    return save.hands?.who ? henWhere(pt, thing) : crateWhere(pt, thing);
  };
  // Where the thing in the air came from, to put it back exactly there.
  let origin = null;
  const settle = () => {
    const o = origin;
    if (!o) return false;
    if (o.kind === 'free') return !(save.hands = null); // (a free thing from the barn: it goes back)
    if (o.kind === 'slot') return backIntoShip(save, o.i, here) || intoShip(save, lists, here);
    if (o.kind === 'loose') return setDown(o.at);
    if (o.kind === 'trailer-box') return loadTrailer(o.i);
    if (o.kind === 'backpack-ring') return intoBackpack(save, here, o.i);
    if (o.kind === 'crate-item' && o.source.trailer && save.hands?.who) return loadTrailer(o.source.index); // (a trailer's chicken, S418)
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
    const onGun = node === jeepKit().jeep.hen;
    const from = onGun ? node.getAbsolutePosition?.() ?? jeepKit().jeep.position : node.position;
    const at = { x: from.x, z: from.z }, leader = hen.roam?.leader;
    const kind = hen.at === 'jeep' ? 'jeep-hen' : hen.at === 'pen' ? 'pen' : 'walking-hen';
    if (!(s.flock.take(who) || fromPen(save, who, here))) return null;
    origin = { kind, at: onGun ? null : at, leader };
    return at;
  }

  // The ring a floating thing would land on turns white (S114): the nearest free ship slot within snap reach.
  let hot = null, floater = null; // (floater: a place's own floating thing, s.floaters: a pen's pail)
  const grid = scene ? createGrid(scene) : null;
  // The shovel's stroke while a colour holds it up (S255); the fence tool floating lays fences (S248), with a dig each section.
  let stroke = null, dig = 1, fenceKind = 'fence';
  const fencing = () => save.hands?.item === 'fence-tool' && origin?.kind === 'backpack-ring';
  const work = (at, dtMs) => {
    if (stroke) return stroke.over(at, dtMs);
    const node = heldNode();
    if (fencing() && s.fences.lay(at, node, fenceKind) && node) node.rotation.z = (dig = -dig) * T.dig;
  };
  const hover = (at, dtMs) => {
    if (floater) return at && floater.over(at, dtMs); // (a place's own floating thing: a pen's pail, S314)
    s.floatOver?.(at, dtMs); // (what floats works the land under it: a seed bag plants, S313; null: let go)
    if (at && save.hands?.tool) work(at, dtMs);
    if (at && gather(save, here, at, T.gather)) { // (S262: it took in the logs or rocks it passed over)
      s.cargo.ground();
      s.cargo.pile(heldNode());
    }
    if (s.parkingPads.active && at) return s.parkingPads.preview(at);
    const foot = at && floatingFoot(s, building, at);
    if (foot) return grid?.show(foot); // (a storage, a bench's or the ship's building: its squares, red off dirt, S298)
    if (building && at) { // (a building or the ship: the squares it would take are marked, red where it cannot go, S130)
      const turn = quarter(building.node.rotation.y);
      const cells = L.cells(building.id, { x: Math.round(at.x), z: Math.round(at.z), turn });
      grid?.show(cells.map(cell => ({ ...cell, bad: cell.bad || s.inspection.overlaps(cell) || (dirtBound(s, building) && !dirtUnder(s, cell)) })));
      if (building.id === 'ship') s.cargo.follow({ x: at.x, z: at.z, turn }); // (its circles go with it, not only when it lands)
      return;
    }
    grid?.hide();
    if (building || jeeping || s.trailer.floating || floatingRide(s) || s.workbench.floating) return;
    const box = at && save.hands && !save.hands.who && !save.hands.single;
    const show = box && !overTrailer(at) && !onShip(at);
    const clear = show && floorClear(at) && s.inspection.clearance(at, TUNING.crate.r);
    const opens = s.inspection.preview(show ? at : null, clear);
    if (box) heldNode()?.setOpen(opens);
    const slots = s.cargo.nodes().filter(n => n.kind === 'slot');
    const places = save.hands?.who ? slots : freeSlots();
    const pads = at ? places.filter(n => far(at, n.position) <= T.snap) : [];
    const cratePad = at && s.inspection.at(at);
    const target = cratePad ? (s.inspection.canPut(cratePad) ? cratePad : null)
      : pads.sort((a, b) => far(at, a.position) - far(at, b.position))[0] ?? null;
    if (hot && target !== hot) lightPad(hot, 0);
    hot = target;
    if (hot) lightPad(hot, 1);
  };

  // How heavy a thing is for the Force (S249, S255): the ship, a building or vehicle, painting, a storage, laying fences, or small.
  const forceWeight = ({ kind, id, node }) => {
    if (kind === 'building') return id === 'ship' ? 'ship' : 'building';
    if (groupOf(kind) === 'vehicle') return 'building';
    if (kind === 'storage') return 'storage';
    if (kind === 'blueprint') return node.building === 'storage' ? 'storage' : s.placed?.has(node.building) ? 'building' : 'small';
    if (s.placed?.has(kind)) return 'building';
    if (kind === 'ship-blueprint') return 'building';
    if (stroke) return 'painting';
    return fencing() ? 'fencing' : 'small';
  };
  // A colour held in the backpack (S255): the shovel comes out of its ring to paint a stroke in that colour.
  const liftShovel = colour => {
    const i = s.backpack.ringOf('shovel');
    if (!s.ground || i < 0 || !chooseTip(save, colour)) return false;
    origin = { kind: 'backpack-ring', i };
    if (!outOfBackpack(save, i, here)) return false;
    stroke = s.ground.stroke(colour);
    return true;
  };
  // A fence choice held in the backpack (S260): the fence tool comes out of its ring to lay that kind.
  const liftFenceTool = kind => {
    const i = s.backpack.ringOf('fence-tool');
    if (!s.fences || i < 0) return false;
    origin = { kind: 'backpack-ring', i };
    fenceKind = kind;
    return outOfBackpack(save, i, here);
  };
  function vehicle() { // (the vehicle in the air, S389: its node, and its drive when it has one)
    const kit = jeeping ? jeepKit() : floatingRide(s);
    return kit ? { node: kit.jeep ?? kit.node, drive: kit.drive } : s.trailer.floating ? { node: s.trailer.node } : null;
  }
  function turnable() {
    return !!building && (!building.keeper || can(building.id, 'rotate'));
  }
  function cargoTurnable() {
    return !working() && !!save.hands && !!heldNode();
  }
  const working = () => !!stroke || fencing(); // (a tool that works only while held: let go, it goes back to its ring)
  return {
    hover,
    letGoOnRelease: working,
    weight: () => bundleWeight(save) ?? undefined, // (a bundle weighs what its pieces do, S262)
    // source: { kind: 'slot' | 'crate' | 'chicken', node }. What it gives says too how heavy it is for the Force (S249).
    lift(source) {
      const lifted = this.liftFrom(source);
      return lifted && { ...lifted, weight: forceWeight(source) };
    },
    // The thing itself taken up from where it was.
    liftFrom({ kind, node, id }) {
      if (kind === 'ship-blueprint') return s.shipRings.lift(node); // (S297: from the flying ship, he aboard)
      if (s.loading?.busy || s.aboard) return null;
      if (!knows(save, kindOf({ kind, id, node }, boxAt(save, here, kind, node)))) return null; // (the Force lifts only scanned kinds, S446)
      if ((jeepKit().driving || ridden(s)) && groupOf(kind) === 'vehicle') return null; // (in a vehicle, never a vehicle, S391)
      if (kind === 'parking-pad') return s.parkingPads.lift(node);
      if (s.floaters?.[kind]) return (floater = s.floaters[kind]).lift(node);
      if (keeperOf(s, kind)) return liftPlaced(kind, node);
      if (kind === 'building') return liftBuilding({ id, node });
      if (kind === 'trailer') return s.trailer.lift();
      if (['tractor', 'cruiser'].includes(kind)) return s[kind].lift(); // (the tractor onto the trailer: it parks inside, S219)
      if (kind === 'blueprint' && !node.seed) return s.workbench.lift(node); // (S234: a grey model cannot be lifted)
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
      } else if (kind === 'blueprint' && node.seed) { // (a seed bag, free from the barn's spot, S312)
        origin = { kind: 'free' };
        ok = fromBarn(save, here, node.seed);
      } else if (kind === 'backpack-colour') {
        ok = liftShovel(node.colour);
      } else if (kind === 'backpack-fence') {
        ok = liftFenceTool(node.fence);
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
      if (floater) return floater.put(pt);
      if (working()) return settle(); // (the shovel or fence tool let go: back into its ring)
      if (s.parkingPads.active) return s.parkingPads.put(pt);
      if (s.trailer.floating) return s.trailer.placeLifted(pt);
      if (floatingRide(s)) return floatingRide(s).placeLifted(pt);
      if (s.workbench.floating) return s.workbench.placeLifted(pt);
      if (s.shipRings.floating) return s.shipRings.placeLifted(pt);
      if (jeeping) {
        const { jeep, park, roomAt } = jeepKit();
        if (!park.snapTarget(pt) && (s.blockers.blocked(pt.x, pt.z) || !roomAt(pt.x, pt.z, jeep.rotation.y))) return false;
        park.put(pt);
        return true;
      }
      if (building) return putBuilding(pt);
      const target = where(pt, thing);
      return !!target && target.move();
    },
    // Turns the building or vehicle in the air a quarter-turn (S389).
    rotate() {
      if (s.parkingPads.active) return s.parkingPads.rotate();
      if (turnable()) return void (building.node.rotation.y = L.quarter(building.node.rotation.y));
      if (cargoTurnable()) return void ((save.hands.turn = heldNode().rotation.y = L.quarter(heldNode().rotation.y)), game.keep());
      const v = vehicle(), turn = v && L.quarter(v.node.rotation.y);
      if (v) v.drive ? v.drive.place(v.node.position.x, v.node.position.z, turn) : (v.node.rotation.y = turn); // (a drive keeps its heading)
    },
    canRotate: () => turnable() || !!vehicle() || s.parkingPads.active || cargoTurnable(),
    rotateEmblem: () => s.parkingPads.active, // (buildings and vehicles show no emblems, S390: a tap on the right stick turns them)
    canConfirm: () => s.parkingPads.active,
    // A tap on a circle, the ship or the pen sends it there; a tap on bare floor cancels (S118).
    isTarget(pt, thing) {
      if (s.parkingPads.active || working() || floater) return false;
      if (s.trailer.floating) return s.trailer.onSquare(pt, 12);
      if (s.tractor.floating) return s.trailer.acceptsPoint(pt);
      if (s.cruiser.floating || s.workbench.floating || s.shipRings.floating) return false; // (dragged out and let go: a tap cancels)
      if (jeeping) return !!jeepKit().park.snapTarget(pt);
      if (building) return false; // (a building is set down by letting go of a drag or a push: a tap anywhere cancels, S390)
      const target = where(pt, thing);
      const hen = save.chickens.find(c => c.id === save.hands?.who);
      return !!target && (target.kind !== 'floor' || chickenRank(hen) === LEADER_RANK);
    },
    settle() {
      if (s.parkingPads.active) return true;
      if (floater) return floater.settle();
      if (s.trailer.floating || floatingRide(s) || s.workbench.floating || s.shipRings.floating) return true;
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
      if (building.keeper) return building.keeper.settle(building.node);
      L.apply(building.id, building.node); // (back where it stood)
      building.node.rotation.y = L.get(building.id).turn;
      building.node.position.y = building.id === 'ship' ? TUNING.ship.y : 0;
      return true;
    },
    canDiscard: () => false,
    refuse: node => s.feel.shake(node),
    done() {
      if (s.parkingPads.active) s.parkingPads.finish();
      floater?.done();
      floater = null;
      if (s.trailer.floating) s.trailer.finishLift();
      floatingRide(s)?.finishLift();
      if (s.workbench.floating) s.workbench.finishLift();
      if (s.shipRings.floating) s.shipRings.finishLift();
      stroke?.end();
      stroke = null;
      fenceKind = 'fence';
      jeeping = null;
      if (jeepKit()) jeepKit().floating = false;
      hover(null);
      s.cargo.forcing = false;
      s.shipFloating = !!s.flight?.active; // (still flying after a building was dragged off it, S297)
      building = null;
      commit();
      sound.drum?.(true, 0.2);
    },
  };
}
