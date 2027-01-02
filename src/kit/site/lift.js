// What a landing site lets the force lift and where things may land (S111, S112, S122): the rules the kit's force asks for. A crate,
// chicken (any rank: the Force is the only way a chicken moves, S418), vehicle or building can be moved on the floor. Cargo can also go
// into the ship or trailer. A log or a loose piece let go on a storage goes in (S233). A capsule lifted out of his backpack's ring is
// set down on the ground, or goes back to its ring (S479). A log or rock floating over others of its kind gathers them into a bundle
// (S262, core/bundle.js), set down scattered or put in a storage. A building placed from a list, like a storage, is lifted and turned
// because its group says so (core/groups.js, S265). A building is set down only on dirt (its group's 'dirt', S298, G31): while it
// floats its squares show, red where it cannot go. Up in build mode the crosshair shows them instead (s.landing(pt), landing.js), and
// what floats goes where the crosshair is (loft-aim.js). The mechanic itself is in kit/controls/force.js.
import {
  fromShip, intoShip, fromFloor, ontoFloor, backIntoShip, placeBuilding, returnBoxItem,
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
import { intoBackpack, outOfBackpack, backpackOf } from '../../core/backpack.js';
import { dirtUnder, footCells } from './ground.js';
import { bundleIntoStorage, bundleWeight, gather, scatter } from '../../core/bundle.js';
import { fromBarn } from '../../core/crops.js';
import { createLanding } from './landing.js';
import { TUNING } from './tuning.js';

const T = TUNING.force;
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Whether a floating building has to stand on dirt (S298): a building, or the ship where it parks.
const dirtBound = (s, building) => can(building.id, 'dirt') || (building.id === 'ship');
// The squares a floating storage or placed building would take at at, or null.
function floatingFoot(s, building, at) {
  if (building?.keeper?.foot) return building.keeper.foot(building.id, at, quarter(building.node.rotation.y));
  const r = building?.keeper ? TUNING.storage.solid : 0;
  return r ? footCells(s, at, 2 * r, 2 * r) : null;
}

// Buildings kept in a list on the place, and the keeper in the site that lifts, places and settles them (storage.js).
const KEEPERS = Object.freeze({ storage: 'storages' });
const keeperOf = (s, kind) => (KEEPERS[kind] ? s[KEEPERS[kind]] : s.placed?.has(kind) ? s.placed : null); // (placed.js: the barn and others)
const quarter = turn => Math.round(turn / (Math.PI / 2)) * (Math.PI / 2);

// What a cargo slot or trailer box holds, for the kind it counts as (a box of chickens is chickens, S446).
const boxAt = (save, here, kind, node) => (kind === 'slot' ? save.ship.slots[node.slot]
  : kind === 'trailer-box' ? trailerOf(save, here)?.slots[node.boxIndex] : null);

// Would what he holds go in? f(save, here) tries it on a copy.
function tried(save, here, f) {
  const copy = { ...save, ...structuredClone({ ship: save.ship, chickens: save.chickens, hands: save.hands }) };
  return !!f(copy, { ...here, trailer: structuredClone(here.trailer), storages: structuredClone(here.storages) });
}

// Open floor, off the parking spaces: a crate may stand there.
const floorClear = ({ blockers, layout }, pt) => !blockers.blocked(pt.x, pt.z)
  && !['square', 'station'].some(id => layout.inJeepSquare(pt, TUNING.crate.r, id))
  && !['ship', 'station'].some(id => layout.inTrailerSquare(pt, TUNING.crate.r, id));

// A bundle into a storage: what fits goes in; the rest stays up (false: it shakes).
function storeBundle(s, game, storage, heldNode) {
  const { save } = game;
  if (!bundleIntoStorage(save, s.station, storage)) return false;
  s.storages.refresh();
  game.keep();
  if (save.hands) s.cargo.pile(heldNode());
  return !save.hands;
}

export function stationLifting({ game, s, scene = null }) {
  const { lists, save } = game, here = s.station, sound = game.sound || {};
  const heldNode = () => s.cargo.nodes().find(n => n.kind === 'held');
  let trailerDirty = false;
  function commit() {
    snapLoose(game, s);
    if (trailerDirty) s.trailer.refresh();
    else s.cargo.refresh();
    trailerDirty = false;
    game.keep();
  }
  const updateTrailer = ok => { trailerDirty ||= ok; return ok; };
  const loadTrailer = i => updateTrailer(packTrailer(save, here, i));
  const freeSlots = () => s.cargo.nodes().filter(n => n.kind === 'slot' && save.ship.slots[n.slot] === null);
  const L = s.layout, lofty = () => !!s.walker?.lofty;
  // On the ship: on it, or on (or close to) one of its circles while the bin is open: that is the circle it goes into.
  const nearCircle = pt => s.cargo.nodes().some(n => n.kind === 'slot' && far(pt, n.position) <= T.snap);
  const onShip = (pt, thing) => thing?.kind === 'ship' || thing?.kind === 'slot' || nearCircle(pt)
    || far(pt, L.get('ship')) <= TUNING.solid.ship.r + T.shipReach;
  const fitsCrate = pt => save.hands?.single || s.inspection.canPlace(pt);
  const bundle = () => save.hands?.single && (save.hands.count ?? 1) > 1; // (S262)
  const setDown = pt => (bundle() ? scatter(save, here, pt, TUNING.bundle.gap) : ontoFloor(save, pt, here));

  const trial = f => tried(save, here, f);
  const intoHold = () => ({ kind: 'ship', fits: () => trial((copy, at) => intoShip(copy, lists, at)), move: () => intoShip(save, lists, here) });
  // Where a crate goes for pt (with thing under the finger): { kind, move }, or null when it cannot go there. The open
  // floor is a place for a drag that lets go there, not for a tap (a tap there cancels).
  function crateWhere(pt, thing) {
    const near = freeSlots().filter(n => far(pt, n.position) <= T.snap).sort((a, b) => far(pt, a.position) - far(pt, b.position))[0];
    if (near) return { kind: 'ship', at: near.position, fits: () => !!save.hands.item && save.hands.holds?.kind !== 'board',
      move: () => backIntoShip(save, near.slot, here) };
    if (onShip(pt, thing)) return intoHold();
    if (!floorClear(s, pt) || !s.inspection.clearance(pt, TUNING.crate.r)) return null;
    return { kind: 'floor', move: () => fitsCrate(pt) && setDown(pt) };
  }

  function henWhere(pt, thing) {
    if (onShip(pt, thing)) return intoHold();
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
  function buildingFits(at) {
    const box = L.box(building.id, at);
    return L.fits(building.id, at) && !s.inspection.overlaps(box) && (!dirtBound(s, building) || dirtUnder(s, box));
  }
  const putBuilding = pt => {
    if (building.keeper) return building.keeper.place(building.node, pt, quarter(building.node.rotation.y));
    const at = { x: Math.round(pt.x), z: Math.round(pt.z), turn: quarter(building.node.rotation.y) };
    if (!buildingFits(at) || !placeBuilding(save, building.id, at, here)) return false;
    L.apply(building.id, building.node);
    building.node.position.y = building.id === 'ship' ? TUNING.ship.y : 0;
    return true;
  };

  const overTrailer = (pt, thing) => ['trailer', 'trailer-box'].includes(thing?.kind) || s.trailer.acceptsPoint(pt);
  const PACK_REACH = TUNING.backpack.r + 65; // (same reach for opening/lighting a ring and dropping into it: no dead zone)
  const freeRingNear = pt => {
    const empty = s.backpack.nodes().filter(r => !r.occupied);
    return empty.sort((a, b) => far(pt, a.position) - far(pt, b.position))[0] ?? null;
  };
  const capsuleCells = at => {
    const list = save.hands?.holds?.loose;
    if (!can(save.hands?.item, 'pack') || !list?.length) return null;
    const sz = s.ground?.size ?? 30;
    return list.map(item => {
      const x = at.x + (item.x ?? 0), z = at.z + (item.z ?? 0);
      const mid = s.ground ? s.ground.middle(...Object.values(s.ground.squareOf({ x, z }))) : { x, z };
      const offFloor = s.hasFloor?.({ x, z }) === false;
      const notTan = !!(s.ground && s.ground.colourAt({ x, z }) !== 'tan');
      const blocked = !!s.blockers?.blocked?.(x, z);
      return { x: mid.x, z: mid.z, w: sz, d: sz, bad: offFloor || notTan || blocked };
    });
  };
  const where = (pt, thing) => {
    if (s.backpackTarget != null && can(save.hands?.item, 'pack') && !backpackOf(save)[s.backpackTarget]) {
      const slot = s.backpackTarget;
      return { kind: 'backpack', move: () => intoBackpack(save, slot) };
    }
    const own = s.dropAt?.(pt, thing); // (a place's own: hay into a pen's trough, a chicken into a pen, S314, S316)
    if (own) return own;
    const nearMe = !lofty() && Math.hypot(pt.x - s.player.position.x, pt.z - s.player.position.z) <= PACK_REACH;
    if (nearMe && can(save.hands?.item, 'pack') && backpackOf(save).includes(null)) {
      const slot = freeRingNear(pt)?.ringIndex;
      return { kind: 'backpack', move: () => intoBackpack(save, slot) };
    }
    if (s.hasFloor?.(pt) === false) return null; // (nothing to stand on: out in space past the big ship's floor, S705)
    const onBoard = !!(s.ground && s.ground.colourAt(pt) !== null);
    const cells = onBoard ? capsuleCells(pt) : null;
    if (cells?.some(c => c.bad)) return null; // (on the board: must be clear and on tan ground)
    if (cells?.length) {
      return { kind: 'deploy', move: () => {
        const items = save.hands?.holds?.loose ?? [];
        for (const item of items) {
          looseOf(here).push({ ...item, x: Math.round(pt.x + (item.x ?? 0)), z: Math.round(pt.z + (item.z ?? 0)) });
        }
        save.hands = null; // (capsule consumed; its items — including nested capsules — sit on the ground)
        return true;
      } };
    }
    const circle = thing?.kind === 'crate-item' ? thing.node : s.inspection.at(pt);
    if (circle && bundle()) return null; // (a crate's circle takes one at a time)
    if (circle) return { kind: 'crate', at: circle.position, fits: () => s.inspection.canPut(circle), move: () => {
      const source = s.inspection.put(circle);
      return source?.trailer ? updateTrailer(true) : !!source;
    } };
    if (overTrailer(pt, thing)) return { kind: 'trailer', at: s.trailer.position(), fits: () => trial((copy, at) => packTrailer(copy, at)),
      move: () => loadTrailer() };
    const storage = save.hands?.single && !save.hands.who && (thing?.kind === 'storage' ? thing.node : s.storages.near(pt));
    if (storage) return { kind: 'storage', at: storage.position,
      fits: () => trial((copy, at) => (bundle() ? bundleIntoStorage : intoStorage)(copy, at, storage.storage)),
      move: () => (bundle() ? storeBundle(s, game, storage.storage, heldNode) : intoStorage(save, here, storage.storage)) };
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
    if (o.kind === 'backpack-ring') return intoBackpack(save, o.i);
    if (o.kind === 'capsule') return s.pod.put(); // (back onto the pod)
    if (o.kind === 'crate-item' && o.source.trailer && save.hands?.who) return loadTrailer(o.source.index); // (a trailer's chicken, S418)
    if (o.kind === 'crate-item') {
      const ok = returnBoxItem(save, o.source, here);
      return o.source.trailer ? updateTrailer(ok) : ok;
    }
    if (o.kind === 'jeep-hen') return s.flock.returnToJeep(o.at);
    return s.flock.putDown(o.at, o.leader);
  };

  function liftChicken(node) {
    const who = node.who, hen = save.chickens.find(c => c.id === who);
    if (!hen || save.hands) return null;
    const onGun = node === jeepKit().jeep.hen;
    const from = onGun ? node.getAbsolutePosition?.() ?? jeepKit().jeep.position : node.position;
    const at = { x: from.x, z: from.z }, leader = hen.roam?.leader;
    const kind = hen.at === 'jeep' ? 'jeep-hen' : 'walking-hen';
    if (!s.flock.take(who)) return null;
    origin = { kind, at: onGun ? null : at, leader };
    return at;
  }

  // The ring a floating thing would land on turns white (S114): the nearest free ship slot within snap reach.
  let hot = null, floater = null, packAutoOpened = false, leftPod = true; // (floater: a place's own floating thing)
  const grid = scene ? createGrid(scene, 'grid', s.root ?? null) : null;
  const hoverBackpack = at => {
    const packable = can(save.hands?.item, 'pack');
    const close = !!at && packable && !lofty() && Math.hypot(at.x - s.player.position.x, at.z - s.player.position.z) <= PACK_REACH;
    if (close) {
      if (hot) { lightPad(hot, 0); hot = null; }
      if (!s.backpack.open) { s.backpack.show(); packAutoOpened = true; }
      s.backpack.focus(freeRingNear(at));
      return true;
    }
    if (packAutoOpened || (!!at && packable && s.backpack.open)) {
      s.backpack.focus(null);
      s.backpack.hide();
      packAutoOpened = false;
    } else if (s.backpack.open && packable) s.backpack.focus(null);
    return false;
  };
  // The squares building would take there, each bad where it cannot go.
  const squares = (at, b = building) => floatingFoot(s, b, at) ?? L.cells(building.id, at).map(cell => ({ ...cell,
    bad: cell.bad || s.inspection.overlaps(cell) || (dirtBound(s, building) && !dirtUnder(s, cell)) }));
  // Up in build mode the crosshair is what shows where it will land (loft-mark.js): nothing here does.
  const aloft = at => {
    grid?.hide();
    s.parkingPads.hide();
    s.inspection.preview(null);
    if (hot) lightPad(hot, 0);
    hot = null;
    if (building?.id === 'ship') s.cargo.follow({ x: at.x, z: at.z, turn: quarter(building.node.rotation.y) });
  };
  const hover = (at, dtMs) => {
    s.pod?.hover(at);
    const overPod = !!at && can(save.hands?.item, 'opens') && s.dropAt?.(at, null)?.kind === 'pod';
    if (origin?.kind === 'capsule' && !leftPod) { if (!overPod) leftPod = true; }
    else if (overPod) { s.force?.setDown?.(); return; }
    if (hoverBackpack(at)) return;
    if (floater) return at && floater.over(at, dtMs); // (a place's own floating thing: a pen's pail, S314)
    s.floatOver?.(at, dtMs); // (what floats works the land under it: a seed bag plants, S313; null: let go)
    if (at && gather(save, here, at, T.gather)) { // (S262: it took in the logs or rocks it passed over)
      s.cargo.ground();
      s.cargo.pile(heldNode());
    }
    if (at && lofty()) return aloft(at);
    if (s.parkingPads.active && at) return s.parkingPads.preview(at);
    const foot = at && floatingFoot(s, building, at);
    if (foot) return grid?.show(foot); // (a storage or a placed building: its squares, red off dirt, S298)
    if (building && at) { // (a building or the ship: the squares it would take are marked, red where it cannot go, S130)
      const turn = quarter(building.node.rotation.y);
      grid?.show(squares({ x: Math.round(at.x), z: Math.round(at.z), turn }));
      if (building.id === 'ship') s.cargo.follow({ x: at.x, z: at.z, turn }); // (its circles go with it, not only when it lands)
      return;
    }
    const capCells = at && capsuleCells(at);
    if (capCells) return grid?.show(capCells);
    grid?.hide();
    if (building || jeeping || s.trailer.floating || floatingRide(s)) return;
    const box = at && save.hands && !save.hands.who && !save.hands.single;
    const show = box && !overTrailer(at) && !onShip(at);
    const clear = show && floorClear(s, at) && s.inspection.clearance(at, TUNING.crate.r);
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

  // How heavy a thing is for the Force (S249, S255): the ship, a building or vehicle, a storage, or small.
  const forceWeight = ({ kind, id, node }) => {
    if (kind === 'building') return id === 'ship' ? 'ship' : 'building';
    if (groupOf(kind) === 'vehicle') return 'building';
    if (kind === 'storage') return 'storage';
    if (s.placed?.has(kind)) return 'building';
    return 'small';
  };
  function vehicle() { // (the vehicle in the air, S389: its node, and its drive when it has one)
    const kit = jeeping ? jeepKit() : floatingRide(s);
    return kit ? { node: kit.jeep ?? kit.node, drive: kit.drive } : s.trailer.floating ? { node: s.trailer.node } : null;
  }
  function turnable() {
    return !!building && (!building.keeper || can(building.id, 'rotate'));
  }
  function cargoTurnable() {
    return !!save.hands && !!heldNode();
  }
  s.landing = createLanding(s, game, { where: pt => where(pt, null), squares, buildingFits, capsuleCells, parking: s.parkingPads,
    get floater() { return floater; }, get jeep() { return jeeping; }, get building() { return building; } });
  return {
    hover,
    keep: (was, to) => s.aim?.spot ?? s.keepOnBoard?.(was, to) ?? to, // (up in build mode over the crosshair; on the board, on it)
    high: () => (lofty() ? TUNING.loft.over : undefined),
    catches: pt => !!s.dropAt?.(pt, null)?.catches, // (a capsule over the pod, S706)
    weight: () => bundleWeight(save) ?? undefined, // (a bundle weighs what its pieces do, S262)
    // source: { kind: 'slot' | 'crate' | 'chicken', node }. What it gives says too how heavy it is for the Force (S249).
    lift(source) {
      const lifted = this.liftFrom(source);
      return lifted && { ...lifted, weight: forceWeight(source) };
    },
    // The thing itself taken up from where it was.
    liftFrom({ kind, node, id }) {
      if (s.loading?.busy || s.aboard) return null;
      // The Force lifts only scanned kinds (S446), but building (the top-down view) it moves anything.
      if (!s.building?.() && !knows(save, kindOf({ kind, id, node }, boxAt(save, here, kind, node)))) return null;
      if ((jeepKit().driving || ridden(s)) && groupOf(kind) === 'vehicle') return null; // (in a vehicle, never a vehicle, S391)
      if (kind === 'parking-pad') return s.parkingPads.lift(node);
      if (s.floaters?.[kind]) return (floater = s.floaters[kind]).lift(node);
      if (keeperOf(s, kind)) return liftPlaced(kind, node);
      if (kind === 'building') return liftBuilding({ id, node });
      if (kind === 'trailer') return s.trailer.lift();
      if (['tractor', 'cruiser'].includes(kind)) return s[kind].lift(); // (the tractor onto the trailer: it parks inside, S219)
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
        origin = { kind, i: node.ringIndex };
        ok = outOfBackpack(save, node.ringIndex);
      } else if (kind === 'capsule') { // (the one on the big ship's pod, S705: the board goes into it)
        origin = { kind };
        leftPod = false;
        ok = !!s.pod?.take();
      } else if (kind === 'seed-spot') { // (a seed bag, free from the barn's spot, S312)
        origin = { kind: 'free' };
        ok = fromBarn(save, here, node.seed);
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
      if (s.parkingPads.active) return s.parkingPads.put(pt);
      if (s.trailer.floating) return s.trailer.placeLifted(pt);
      if (floatingRide(s)) return floatingRide(s).placeLifted(pt);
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
      if (floater) return floater.turn?.();
      if (turnable()) return void (building.node.rotation.y = L.quarter(building.node.rotation.y));
      if (cargoTurnable()) return void ((save.hands.turn = heldNode().rotation.y = L.quarter(heldNode().rotation.y)), game.keep());
      const v = vehicle(), turn = v && L.quarter(v.node.rotation.y);
      if (v) v.drive ? v.drive.place(v.node.position.x, v.node.position.z, turn) : (v.node.rotation.y = turn); // (a drive keeps its heading)
    },
    canRotate: () => turnable() || !!floater?.turn || !!vehicle() || s.parkingPads.active || cargoTurnable(),
    rotateEmblem: () => s.parkingPads.active, // (buildings and vehicles show no emblems, S390: a tap on the right stick turns them)
    canConfirm: () => false,
    // A tap on a circle or the ship sends it there; a tap on bare floor cancels (S118).
    isTarget(pt, thing) {
      if (s.parkingPads.active || floater) return false;
      if (s.trailer.floating) return s.trailer.onSquare(pt, 12);
      if (s.tractor.floating) return s.trailer.acceptsPoint(pt);
      if (s.cruiser.floating) return false; // (dragged out and let go: a tap cancels)
      if (jeeping) return !!jeepKit().park.snapTarget(pt);
      if (building) return false; // (a building is set down by letting go of a drag or a push: a tap anywhere cancels, S390)
      const target = where(pt, thing);
      const hen = save.chickens.find(c => c.id === save.hands?.who);
      return !!target && (target.kind !== 'floor' || chickenRank(hen) === LEADER_RANK);
    },
    settle() {
      if (s.parkingPads.active) return true;
      if (floater) return floater.settle();
      if (s.trailer.floating || floatingRide(s)) return true;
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
    discard() { if (!save.hands) return false; save.hands = null; return true; },
    refuse: node => s.feel.shake(node),
    done() {
      if (s.parkingPads.active) s.parkingPads.finish();
      floater?.done();
      floater = null;
      if (s.trailer.floating) s.trailer.finishLift();
      floatingRide(s)?.finishLift();
      jeeping = null;
      if (jeepKit()) jeepKit().floating = false;
      hover(null);
      s.cargo.forcing = false;
      s.shipFloating = !!s.flight?.active;
      building = null;
      s.backpack?.refresh?.();
      commit();
      sound.drum?.(true, 0.2);
    },
  };
}
