// What each gesture does in the station (guardrail G25): tap a thing to walk over and act on it, and every move goes
// through core/home.js and is saved at once. Tap the ship with empty hands to climb in, tap anywhere to climb out
// (S51). Hold a crate or a chicken and the force lifts it to drag or place. A move that
// cannot happen shakes the thing that refused it (feel.js). Press and hold the floor and the jetpack follows the finger
// (S101, the kit's one way, the same in every place). A tap on him sets down what he holds (S235), or with empty hands
// opens his backpack (S236, S364). Flying, a long press on the ship opens its circles (S293, ship-rings.js), and a tap on an enemy (any kind in the
// enemy group) has the ship's turret shoot that one (S295).
import { addTouch } from '../controls/touch.js';
import { createActions, scenePicker, addJetpack } from '../controls/actions.js';
import { fromShip, intoShip, fromPen, intoPen, fromFloor, nextSkin } from '../../core/home.js';
import { inPen, penRoute, standBy } from './solids.js';
import { leadsFlock } from '../../core/chickens.js';
import { dropHeld, groundToBackpack } from '../../core/tools.js';
import { cargoWaypoints } from './ship-physics.js';
import { stationSignals } from './touch.js';
import { createForce, addForce } from '../controls/force.js';
import { forceLevelOf } from '../../core/force.js';
import { createChoices } from '../controls/choices.js';
import { makeForceBar } from '../forcebar.js';
import { stationLifting } from './lift.js';
import { addLadderTaps } from './ladders.js';
import { addJeepTaps } from './jeep.js';
import { addTractorTaps } from './tractor.js';
import { addTargetTaps } from './targets.js';
import { addChopping } from './chop.js';
import { addBuildTaps } from './workbench.js';
import { flyingPilot } from './flight.js';
import { TUNING } from './tuning.js';
import { can, membersOf } from '../../core/groups.js';

const jacketOf = (lists, save) => (lists.has('skins', save.skin) ? lists.get('skins', save.skin) : lists.all('skins')[0]).jacket;
export const jacketColor = jacketOf;
const heard = (ok, play) => { if (ok) play?.(); return ok; };
// Where to stand to reach a thing at point from where he is: reach short of it, on his side.
const toward = (point, from, reach) => {
  const d = Math.hypot(from.x - point.x, from.z - point.z) || 1;
  return { x: point.x + (from.x - point.x) / d * reach, z: point.z + (from.z - point.z) / d * reach };
};

function helpers(game, s, walker) {
  const { save } = game, here = s.station, feel = s.feel;
  const done = (ok, refused) => {
    if (ok) { game.keep(); s.cargo.refresh(); s.pen.sync(here.pen, s.player.position); } else feel.shake(refused);
    return ok;
  };
  const go = (where, then, refused, cargo = false) => {
    const to = where.position || where; // (the pen has one way in, so a trip in or out goes through its gap)
    const via = penRoute(s.player.position, to, s.layout);
    if (cargo) via.push(...cargoWaypoints(s, via.at(-1) ?? s.player.position, to));
    walker.goTo(to, () => done(then(), refused), via);
  };
  const climb = (into, fromJeep = false) => {
    if (!into) return s.loading.exitShip();
    walker.stop();
    s.aboard = true;
    s.boardedInJeep = fromJeep;
    s.player.setEnabled(false);
    s.ship.canopy.set(false);
    if (!s.loading?.busy) { // (seated while the hold is still loading, S179: the loading shuts the bay itself)
      s.ship.bay.set(false);
      s.cargo.refresh();
    }
  };
  s.climbInto = climb;
  return { done, go, climb };
}

function addCarryTaps({ on, save, s, walker, done, walk, toPen, sound }) {
  const leaderHeld = () => leadsFlock(save.chickens.find(c => c.id === save.hands?.who));
  const putLeaderDown = () => {
    if (!leaderHeld() || s.force.active || walker.climbing) return false;
    walker.stop();
    const ok = inPen(s.player.position, s.layout) ? intoPen(save, s.station) : s.flock.release();
    if (ok) sound.cluck?.();
    done(ok, s.rooms.pen);
    return true;
  };
  // Whatever else he holds is set down at his feet, a tool into his backpack while it has room (S235).
  const putDown = () => {
    if (putLeaderDown()) return true;
    if (!save.hands || s.force.active || walker.climbing) return false;
    walker.stop();
    const p = s.player.position, turn = s.player.rotation.y, d = TUNING.hands.drop;
    done(!!dropHeld(save, { x: p.x + Math.sin(turn) * d, z: p.z + Math.cos(turn) * d }, s.station), s.player);
    return true;
  };
  on('held', { tap: putDown });
  return { putLeaderDown: putDown, floorTap: point => save.hands?.who && (!leaderHeld() || inPen(point, s.layout)) ? toPen(point) : walk(point) };
}

function nearThings(s, point) {
  const inspection = s.inspection.at(point);
  if (inspection) return [inspection];
  const parking = !s.jeepKit.driving && s.parkingPads.at(point);
  if (parking) return [parking];
  const cargo = s.cargo.nodes().filter(n => n.kind && n.kind !== 'held');
  return [...s.pen.nodes(), ...s.followers.nodes(), ...s.targets.nodes(), ...cargo];
}

const floorPoint = (scene, x, y) => {
  const hit = scene.pick(x, y, m => m.name === 'floor' || m.isGround === true); // (the station's floor, or a planet's ground, B41)
  return hit?.hit ? hit.pickedPoint : null;
};

function addChickenTaps({ on, s, go, save, sound, force }) {
  on('chicken', {
    tap: ({ node }) => go(node === s.jeepKit.jeep.hen ? s.jeepKit.jeep : s.standFor?.(node) ?? node, // (a place's pen: from its gate)
      () => heard(s.flock.take(node.who) || fromPen(save, node.who, s.station), () => sound.bawk?.(0.25, 1.2)), node),
    hold: ({ node, gesture }) => force.begin({ kind: 'chicken', node }, gesture),
  });
}

function addTrailerTaps({ on, go, s, save, force }) {
  const { trailer, jeepKit } = s;
  const interact = i => {
    if (jeepKit.driving) return i === undefined && trailer.hitch();
    const from = trailer.position(), { x, z } = s.player.position;
    const dx = x - from.x, dz = z - from.z, d = Math.hypot(dx, dz) || 1;
    const reach = TUNING.trailer.approach;
    const beside = { x: from.x + dx / d * reach, z: from.z + dz / d * reach };
    return go(beside, () => save.hands || i !== undefined ? trailer.exchange(i) : trailer.hitch(), trailer.node, true);
  };
  const hold = ({ node, gesture }) => force.begin({ kind: node.kind, node }, gesture);
  // A double tap on it while he drives the jeep boosts them both (S362); the first tap of it may have let it go: it hitches again.
  const boost = () => (jeepKit.driving ? [!trailer.towing() && trailer.hitch(), jeepKit.boost()][1] : interact());
  on('trailer', { tap: () => interact(), doubleTap: boost, hold });
  on('trailer-box', { tap: ({ node }) => s.inspection.toggle(node), doubleTap: ({ node }) => interact(node.boxIndex), hold });
}

function addCargoTaps({ on, game, s, go, sound, force }) {
  const { lists, save } = game, here = s.station;
  const lift = ({ node, gesture }) => force.begin({ kind: node.kind, node }, gesture);
  const toggle = ({ node }) => s.inspection.toggle(node);
  const slot = ({ node }) => go(s.layout.slotStand(node.slot, save.ship.slots.length, TUNING.slots.stand),
    () => (save.hands ? intoShip(save, lists, here) : fromShip(save, node.slot, here)), save.hands ? s.ship : node, true);
  on('slot', {
    tap: target => save.ship.slots[target.node.slot] && !save.ship.slots[target.node.slot].who ? toggle(target) : slot(target),
    doubleTap: slot,
    hold: target => save.ship.slots[target.node.slot] && lift(target),
  });
  const crate = ({ node }) => go(standBy(node.position, TUNING.crate.stand),
    () => heard(fromFloor(save, node.loose, here), () => sound.drum?.(true, 0.2)), node);
  on('crate', { tap: toggle, doubleTap: crate, hold: lift });
  const pickUp = ({ node }) => go(toward(node.position, s.player.position, TUNING.crate.stand),
    () => heard(fromFloor(save, node.loose, here), () => sound.drum?.(true, 0.2)), node);
  // A log is picked up with one tap (S223); a tool goes straight into his backpack, or shakes with every ring full (S252); a loose
  // crate opens with a tap and is picked up with a double tap.
  const isTool = ({ node }) => !!(lists.has('items', node.item) && lists.get('items', node.item).tool);
  const pack = ({ node }) => go(toward(node.position, s.player.position, TUNING.crate.stand),
    () => heard(groundToBackpack(save, here, node.loose), () => { s.backpack.refresh(); sound.drum?.(true, 0.2); }), node);
  const tapLoose = target => (isTool(target) ? pack(target) : can(target.node.item, 'store') && pickUp(target)); // (an item: S268)
  on('loose-item', { tap: tapLoose, doubleTap: crate, hold: lift });
  const moveCrateItem = ({ node }) => go(node, () => {
    const source = save.hands ? s.inspection.put(node) : s.inspection.take(node);
    if (source?.trailer) s.trailer.refresh();
    return heard(!!source, () => sound.drum?.(true, 0.2));
  }, node, true);
  on('crate-item', { tap: target => save.hands && moveCrateItem(target), doubleTap: moveCrateItem, hold: lift });
}

// ui and canvas: where the choices beside the player are drawn (S117).
// The flying ship's circles (S293): a tap opens a circle's choices or picks a weapon; a long press drags a building out (S297).
// An enemy (any kind in its group) is tapped like the ground on foot; aboard, the turret shoots it (route above, S295).
function addShipTaps({ actions, on, s, force, floorTap }) {
  for (const kind of membersOf('enemy')) on(kind, { tap: target => floorTap(target.point) });
  for (const kind of ['ship-ring', 'ship-weapon', 'ship-blueprint', 'ship-empty-slot', 'ship-socket', 'ship-jet', 'ship-thruster']) {
    actions.on(kind, { tap: ({ node }) => s.shipRings.tap(node),
      hold: ({ node, gesture }) => (kind === 'ship-blueprint' ? force.begin({ kind, node }, gesture) : s.shipRings.toggle()) });
  }
}

export function stationTaps(scene, game, s, walker, { ui = null, canvas = null } = {}) {
  const { lists, save } = game, here = s.station, sound = game.sound || {};
  const { go, climb, done } = helpers(game, s, walker);
  const actions = createActions(scenePicker(scene), { nearby: point => nearThings(s, point) });
  actions.touch = addTouch(actions, stationSignals(scene)); // (S108: a finger on a thing lights it)
  const find = g => { const thing = actions.find(g); return thing && { node: thing, kind: thing.kind }; };
  const force = createForce({ player: s.player, walker, find, pickFloor: (x, y) => floorPoint(scene, x, y),
    rules: stationLifting({ game, s, scene }), tuning: TUNING.force, bar: makeForceBar(scene, s.player), // (S249)
    level: () => forceLevelOf(save), // (S264)
    choices: ui ? createChoices({ ui, scene, canvas, target: s.player }) : null });
  s.force = force;
  const route = (kind, action) => target => {
      if (s.exiting) return;
      if (kind === 'person' && s.backpack.layered) return s.backpack.back(); // (the colours shown: a tap on him, the tools again, S254)
      if (s.tractor.driving && kind !== 'tractor') return s.tractor.steer(target.point ?? target.node.position); // (S218)
      if (kind === 'ground' && target.point && !s.aboard) {
        const spot = s.trailer.onSquare(target.point);
        if (spot) return s.trailer.park(spot);
      }
      if (!['jeep', 'ship', 'cockpit', 'held', 'person', 'chicken'].includes(kind) && target.point) {
        const where = ['square', 'station'].find(id => s.layout.inJeepSquare(target.point, 0, id));
        if (where) return s.jeepKit.park.parkJeep(where);
      }
      const steering = s.jeepKit.driving && !['jeep', 'ship', 'ramp', 'cockpit', 'target', 'trailer', 'trailer-box', 'parking-pad'].includes(kind);
      if (steering) return s.jeepKit.steer(target.point ?? target.node.position);
      const dock = kind === 'scaffold' || kind === 'ladder';
      if (s.aboard && dock && s.flight.state === 'docked') return climb(false); // (hovering at the dock, a tap on it lands, S179)
      if (s.aboard && kind !== 'ship' && kind !== 'cockpit') { // (a tap flies the ship there; on an enemy the turret shoots it, S295)
        return (can(kind, 'weapons') && s.turret.focus(target.node)) || s.flight.goTo(target.point);
      }
      return action?.(target);
  };
  const on = (kind, { tap, doubleTap, ...rest }) => actions.on(kind, { ...rest, tap: route(kind, tap), doubleTap: doubleTap && route(kind, doubleTap) });
  const toPen = point => go(point, () => heard(intoPen(save, here), () => sound.cluck?.()), s.rooms.pen);
  const walk = point => s.jeepKit.pilot.goTo(point, null, penRoute(s.player.position, point, s.layout));
  const { floorTap, putLeaderDown } = addCarryTaps({ on, save, s, walker, done, walk, toPen, sound });
  // A long press on a building or the ship lifts it (S122): id is its place in the layout, node what floats.
  const lifting = (id, node = s.rooms[id]) => ({ gesture }) => force.begin({ kind: 'building', id, node }, gesture);
  on('ground', { tap: target => !scaffoldControls?.nearLadderTap(target) && floorTap(target.point) });
  on('pen', {
    tap: ({ point }) => (save.hands?.who ? toPen(point) : walk(point)),
    hold: ({ gesture }) => lifting('pen')({ gesture }), // (a long press on the pen's fence or floor lifts the pen, S122)
  });
  on('ship', {
    // Tap the ship and it all happens (S145): the jeep drives in, the cargo loads, he takes his seat and it lifts off a little;
    // aboard, a tap climbs out. The back of the ship is the door: it loads or unloads without a seat (S144).
    tap: ({ point }) => {
      if (s.aboard) return s.flight.active ? void s.shipRings.back() : climb(false); // (no climbing out in mid-flight; its circles' layer back)
      if (point && s.player.position.y > TUNING.ship.y + 25 && point.y > TUNING.ship.y + 25) return walk(point);
      if (save.hands) { // (to its tail, where the bin opens)
        return go(s.layout.shipFront(), () => { s.ship.bay.set(true); return intoShip(save, lists, here); }, s.ship);
      }
      if (point && s.layout.atShipBack(point)) { // (the door loads or unloads the cargo and the jeep, S144)
        sound.drum?.(true, 0.15);
        return s.loading.door();
      }
      return s.loading.launch();
    },
    hold: ({ gesture }) => (s.aboard ? s.shipRings.toggle() : lifting('ship', s.ship)({ gesture })), // (flying: its circles, S293)
  });
  on('ramp', { tap: () => s.loading.door({ withoutJeep: s.jeepKit.driving }) });
  addCargoTaps({ on, game, s, go, sound, force });
  addChickenTaps({ on, s, go, save, sound, force });
  addTrailerTaps({ on, go, s, save, force });
  on('parking-pad', { tap: ({ node }) => s.parkingPads.tap(node), hold: ({ node, gesture }) => force.begin({ kind: node.kind, node }, gesture) });
  // A tap on him (S364): with something in his hands he sets it down; with nothing, it opens or shuts his backpack (S236, once a long
  // press), unless he is aboard, driving or climbing.
  const handsOrPack = () => putLeaderDown() || (!s.aboard && !s.jeepKit.driving && !s.tractor.driving && !walker.climbing && s.backpack.toggle());
  const scaffoldControls = addLadderTaps({ scene, s, walker, on, walk, putLeaderDown: handsOrPack, lift: lifting('ship', s.ship) });
  if (!scaffoldControls) on('person', { tap: ({ point }) => handsOrPack() || walk(point) });
  on('cockpit', {
    tap: () => {
      if (s.aboard) {
        if (s.departure?.offer()) return;
        return s.flight.active ? void s.shipRings.back() : climb(false);
      }
      if (s.jeepKit.driving || !scaffoldControls) return s.loading.launch();
      if (!save.hands) return scaffoldControls.reachCockpit(() => s.loading.launch());
    },
    hold: target => (s.aboard ? s.shipRings.toggle() : lifting('ship', s.ship)(target)),
  });
  addShipTaps({ actions, on, s, force, floorTap });
  addJeepTaps({ s, walker, on, force });
  addTractorTaps({ s, walker, on, force });
  addTargetTaps({ s, on, walk });
  s.chop = addChopping({ scene, s, game, walker, on, trees: s.trees, rocks: s.rocks });
  addBuildTaps({ s, on, go, force });
  on('door', { tap: ({ node }) => !s.jeepKit.driving && s.doors.open(node) }); // (it opens from anywhere: testing, S208)
  on('dock', { hold: ({ gesture }) => lifting('dock')({ gesture }) });
  on('changing-room', {
    hold: ({ gesture }) => lifting('changing-room')({ gesture }),
    tap: () => go(s.rooms['changing-room'], () => {
      nextSkin(save, lists);
      s.player.jacket.diffuseColor = BABYLON.Color3.FromHexString(jacketOf(lists, save));
      return true;
    }),
  });
  addForce(addJetpack(actions, flyingPilot(s), { canFly: () => !s.aboard && !s.jeepKit.driving && !s.tractor.driving }), force);
  // A long press on a ring lifts its tool with the Force; on a colour it lifts the shovel to paint with that colour (S255), on a fence
  // choice the fence tool to lay that kind (S260).
  const liftTool = ({ node, gesture }) => (node.colour ? force.begin({ kind: 'backpack-colour', node }, gesture)
    : node.fence ? force.begin({ kind: 'backpack-fence', node }, gesture) // (a fence choice: the fence tool lays it, S260)
      : node.occupied && force.begin({ kind: node.kind, node }, gesture));
  on('backpack-ring', { tap: ({ node }) => s.backpack.tap(node), hold: liftTool });
  const handle = actions.handle;
  actions.handle = gesture => {
    if (s.flight.approaching || s.departure?.active) return null;
    return !s.exiting || gesture.type === 'pinch' ? handle(gesture) : null;
  };
  return actions;
}
