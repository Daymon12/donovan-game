// A landing site (S213): the dock where a ship parks, with everything round it: the small blue ship, the circles and parking
// squares, the jeep and trailer, the crates, the chickens and the player, with the same taps everywhere. The
// big ship is one; a planet builds one on its own ground (S212). createSite(world, options) sets it all up and gives the site's parts (s);
// updateSite(s, follow, dtMs) runs it each frame. options:
//   ground(layout): builds the floor and what stands on it (a planet's land);
//   site: { ids, bounds } for the layout (layout.js); solids: what else blocks the way (a planet's trees and rocks);
//   addOns(s): the place's own extras, each with update(dtMs) (the farm's fields and pens);
//   hensHop: the chickens hop out of their boxes once the ship unloads, and back in to leave (a planet's dock, hatch.js, S216);
//   trees: a place with trees, { at(point), fell(tree) }: he chops them down (chop.js, S222); rocks: the same for rocks
//   (S242); grid: a planet's squares, that can be dug (ground.js, S243); map: { points, model }, a place made in Blender, its
//   ground drawn as modelled and cut on the grid's squares (terrain-ground.js, S397); placed: the buildings placed on its land
//   (placed.js: chicken planet's barn, pen, school and military, S309);
//   vehicleRoom(x, z, heading, box): whether the jeep's body has room there among a planet's trees (S337).
// A site that is not a flat floor with a dock (the big ship in orbit, S592) gives its own: blockers(), its floors and walls in place of
// the room's; docked: false, no small ship or dock here (the ship is there out of sight, for what asks for it); start
// { x, z }, where he stands at first; camera, its own distances; firstGesture(g), its own gestures first (true when taken);
// mover(base), the thumbstick's mover wrapped (sat in a chair, it flies). s.groundTap(target), when a place sets it, takes a tap on the
// ground first (true when taken), and s.seated keeps his walker still.
// Every site has the flying ship's circles (ship-rings.js, S293) and its turret (S295);
// a place with enemies sets s.enemies() for the turret to shoot.
import { makePerson } from '../person.js';
import { GAIT } from '../gait.js';
import { buildShip } from '../ship/model.js';
import { BAY, buildBlueShip } from '../ship/blue-ship.js';
import { usable } from '../ship/parts.js';
import { createWalker } from '../walker.js';
import { createViewArm } from '../view-arm.js';
import { makeFollowCamera, TUNING as CAMERA } from '../camera.js';
import { createTurnRound, TUNING as TURN } from '../turn-round.js';
import { createHologram } from '../controls/hologram.js';
import { createCapsuleUi } from '../controls/capsule-ui.js';
import { isCapsule } from '../../core/capsule.js';
import { chickenFacts } from './inspect.js';
import { attachGestures } from '../controls/gestures.js';
import { ARROWS, RIGHT, TUNING as STICK, attachKeys, attachStick, cameraAxes, createCarryStick, createForceStick, createGunStick,
  createStick } from '../controls/stick.js';
import { areaOf, toolOf, opacityOf } from '../controls/areas.js';
import { homeOf, looseOf } from '../../core/home.js';
import { createCargo } from './cargo.js';
import { createFeel } from './feel.js';
import { stationTaps, jacketColor } from './taps.js';
import { stationBlockers } from './solids.js';
import { addShuttleCollision } from './ship-physics.js';
import { createLayout } from './layout.js';
import { createStationJeep } from './jeep.js';
import { createFollowers, jeepHen } from './follower.js';
import { createFlock } from './flock.js';
import { createJeepFlock } from './jeep-flock.js';
import { createStationTrailer } from './trailer.js';
import { createSiteTractor } from './tractor.js';
import { createSiteCruiser } from './cruiser.js';
import { ridden } from './ridden.js';
import { createStationParkingPads } from './parking-pads.js';
import { createParking } from './jeep-park.js';
import { createLoading } from './loading.js';
import { createFlight, stickMover } from './flight.js';
import { createDeparture } from './departure.js';
import { createInspection } from './inspection.js';
import { snapLoose } from './snap.js';
import { createHatch } from './hatch.js';
import { createStorages } from './storage.js';
import { createSeedSpots } from './building-taps.js';
import { createPlaced } from './placed.js';
import { createFences } from './fences.js';
import { createStanding } from './stand.js';
import { createSiteScanner, lookAt } from './scanner.js';
import { createBoardTray } from './board-tray.js';
import { createCapsules } from './capsules.js';
import { createLoftWay } from './loft-way.js';
import { createLoftMark } from './loft-mark.js';
import { createLoftAim } from './loft-aim.js';
import { createSquad } from './squad.js';
import { createSquadMark } from './squad-mark.js';
import { createHands } from './hands.js';
import { createArmyThrow } from './army-throw.js';
import { createTerrainGround } from './terrain-ground.js';
import { createBackpack } from './backpack.js';
import { createShipRings } from './ship-rings.js';
import { createShipTurret } from '../ship-turret.js';
import { weaponsOf } from '../../core/docks.js';
import { TUNING } from './tuning.js';

function buildGround(scene, game, { ground, site, docked = true, start = TUNING.start, root = null }) {
  const { lists, save } = game, station = homeOf(save);
  let ship = null; // (built below: the layout asks how long it is)
  const layout = createLayout(station, () => save.ship.slots.length, () => ship?.size ?? { w: 286, h: 2 * BAY.d * TUNING.ship.cell / 40 },
    () => ship?.parts.length ? 70 : TUNING.hold.jeepDepth, site);
  ground(layout);
  // The small blue ship (S607); a ship the player built keeps its own parts.
  ship = usable(save.shipParts || []) ? buildShip(scene, save.shipParts, { cell: TUNING.ship.cell })
    : buildBlueShip(scene, { cell: TUNING.ship.cell });
  ship.parent = root;
  ship.position.y = TUNING.ship.y;
  if (!docked) ship.setEnabled(false);
  // A saved spot the ship no longer fits (it grew, S137): it goes back to its own place rather than half out of the room.
  if (station.layout?.ship && !layout.fits('ship', layout.get('ship'))) delete station.layout.ship;
  layout.apply('ship', ship);
  const player = makePerson(scene, { jacket: jacketColor(lists, save) });
  player.parent = root;
  player.position.set(start.x, 0, start.z);
  ship.bay.set(true, true); // (the bin starts open: a new player sees the circles)
  const cargo = createCargo(scene, { lists, save, station, player, layout, binOpen: () => ship.bay.open, parent: root });
  return { station, layout, ship, player, cargo, save, feel: createFeel(), aboard: false, root };
}

function addParts(scene, game, s, walker, { hensHop, placed }) {
  s.walker = walker;
  s.followers = createFollowers(scene, s); // (chickens following him on foot, S186)
  s.jeepKit = createStationJeep(scene, s, walker, () => jacketColor(game.lists, game.save));
  s.jeepKit.park = createParking({ scene, s, game, kit: s.jeepKit });
  s.jeepKit.park.restore();
  s.jeepHen = jeepHen({ s, kit: s.jeepKit, followers: s.followers });
  s.flock = createFlock(s, game);
  s.trailer = createStationTrailer(scene, s, game);
  s.tractor = createSiteTractor(scene, s, game, walker, () => jacketColor(game.lists, game.save)); // (S218)
  s.cruiser = createSiteCruiser(scene, s, game, walker); // (S494)
  s.jeepFlock = createJeepFlock(scene, s, game);
  s.loading = createLoading({ scene, s, game });
  s.flight = createFlight({ s, scene });
  s.inspection = createInspection(scene, s, game.lists);
  s.parkingPads = createStationParkingPads(scene, s);
  s.hatch = hensHop ? createHatch({ scene, s, game }) : null;
  s.storages = createStorages(scene, s, game); // (S230)
  // (a place made in Blender: its map's points, S397; else a planet's painted squares, S243)
  s.ground = s.landMap ? createTerrainGround(scene, s, s.landGrid, s.landMap.points, s.landMap.model) : null;
  if (s.ground) s.blockers.surface(s.ground.surface);
  if (s.ground?.cliffs) s.blockers.add(s.ground.cliffs); // (a map's cliffs are walls he jets over, S372) // (he walks up and down the ground's layers, S373)
  s.standing = createStanding(s); // (what stands on the ground's layers rides up them, S373)
  s.standing.sources.push(() => [s.jeepKit.jeep, s.tractor.node, s.cruiser.node, s.trailer.node], () => (s.cruiser.driving ? [s.player] : []),
    () => s.followers?.nodes());
  s.fences = createFences(scene, s, game); // (S229, S248)
  s.backpack = createBackpack(scene, s, game); // (S236)
  s.loftMark = createLoftMark(scene, s);
  s.loftWay = createLoftWay(s);
  s.aim = createLoftAim(s); // (the crosshair's: what he would pick up, and where what he holds would go)
  s.squad = createSquad(s); // (several picked up at once)
  s.squadMark = createSquadMark(scene, s);
  s.placed = createPlaced(scene, s, game, placed); // (the barn and what it builds, on a place that has them, S309)
  s.seedSpots = createSeedSpots(scene, s); // (the barn's, S312)
  s.shipRings = createShipRings(scene, s, game); // (S293)
  s.enemies ??= () => []; // (a place with enemies gives them: { x, z, r, kind, node, hit() })
  s.turret = createShipTurret(scene, s.ship, { targets: () => s.enemies(), nose: TUNING.turret.nose, below: TUNING.turret.below,
    armed: () => s.flight.state === 'flying' && weaponsOf(game.save).includes('turret') }); // (S295, S302)
  s.armyThrow = createArmyThrow(scene, s, game);
}

const LOFT = TUNING.loft;
function makeSiteCamera(scene, s, options) {
  let follow = null, lx = s.player.position.x, lz = s.player.position.z, shoulder = 1, wantShoulder = 1;
  const tuning = s.camera = { ...CAMERA, ...TUNING.camera, ...options.camera };
  const top = () => {
    if (!follow || s.aboard) return 0;
    return s.zoomMode === 0 ? 1 : 0; // (only the zoom button takes him up)
  };
  // Where the middle of the view meets ground this high: { x, z }.
  s.viewSpot = ground => {
    const { alpha, beta, target } = follow.camera, d = Math.max(0, target.y - ground) * Math.tan(Math.min(beta, 1.4));
    return { x: target.x - Math.cos(alpha) * d, z: target.z - Math.sin(alpha) * d };
  };
  // Where the ground is under a spot on the screen (the canvas's own pixels): { x, z }, or null in the sky.
  s.screenSpot = (x, y) => {
    const { origin: o, direction: d } = scene.createPickingRay(x, y, BABYLON.Matrix.Identity(), follow.camera), k = (s.walker.ground - o.y) / d.y;
    return d.y < -0.05 ? { x: o.x + d.x * k, z: o.z + d.z * k } : null;
  };
  const up = () => !!s.walker.lofty; // (up in build mode, looking down from behind him)
  const tps = () => {
    if (!follow || s.aboard) return 0;
    const mode = s.zoomMode === 0 ? s.zoomBefore : s.zoomMode; // (up in the air this view waits as it was, under the glide)
    if (mode === 2) return 1;
    if (mode === 1) return 0;
    return Math.max(0, Math.min(1, 1 - (follow.camera.radius - (tuning.closest ?? 250)) / 360));
  };
  // He comes to be somewhere else and walks to a spot (to: { x, z }) by himself, facing way, toward the view, which waits there on the side it is
  // on. It stays so till s.meet(null): the stick, or whatever else turns him.
  let met = null;
  s.meet = (to, way = 0) => {
    met = to && { x: to.x, z: to.z, way };
    if (!met) return;
    const { camera } = follow, { position: p } = s.player;
    s.player.rotation.y = way;
    if (s.player.explorer) s.player.explorer.state.facing = way;
    if (tps() > 0.1) camera.alpha = Math.PI / 2 - way;
    [lx, lz, shoulder] = [p.x, p.z, wantShoulder];
    s.arm?.reset();
    const off = ahead();
    camera.target.set(p.x + off.x, height(), p.z + off.z);
  };
  s.closeness = tps;
  s.building = () => top() >= 0.5; // (up in the air is build mode)
  const height = () => (s.aboard ? s.ship.position.y - TUNING.ship.y : s.player.position.y + 42 * Math.max(0, (tps() - 0.45) / 0.55));
  const tilt = () => {
    if (s.departure?.beta != null) return s.departure.beta;
    if (s.shipRings.open) return TUNING.shipRings.cameraBeta;
    return tuning.beta + 0.25 * tps() - (s.armyThrow?.capturing ? 0.24 : 0);
  };
  const yaw = () => {
    const px = s.player.position.x, pz = s.player.position.z, dx = px - lx, dz = pz - lz;
    lx = px; lz = pz;
    const ry = s.player.rotation.y, strafe = dx * Math.cos(ry) - dz * Math.sin(ry), t = tps();
    if (Math.abs(strafe) > 0.35) wantShoulder = strafe > 0 ? 1 : -1;
    shoulder += (wantShoulder - shoulder) * 0.08;
    if (s.force?.active || met) return { alpha: follow.camera.alpha, rate: 0, cap: 0 }; // (steady camera yaw while moving a Force-held item)
    if (t <= 0.1) return { alpha: tuning.alpha, rate: 0.0025, cap: 0.003 };
    const cur = follow.camera.alpha, behind = -Math.PI / 2 - ry;
    if (s.player.gunAiming) return { alpha: behind, rate: 0.0022, cap: 0.0022 };
    const { rate, cap, soft } = TURN, left = s.turnRound.swing;
    if (left !== null) return { alpha: cur, left: -left, rate, cap, soft };
    const da = Math.abs(Math.atan2(Math.sin(behind - cur), Math.cos(behind - cur)));
    if (da < 0.12) return { alpha: cur, rate: 0.001, cap: 0.0011, soft };
    return { alpha: behind, rate: 0.001 + 0.0004 * t, cap: 0.0011 + 0.0003 * t, soft };
  };
  const ahead = () => {
    const t = tps(), ry = met?.way ?? s.player.rotation.y, p = s.player.position, x = met ? met.x - p.x : 0, z = met ? met.z - p.z : 0;
    if (!t || s.force?.active) return { x, z };
    const a = follow.camera.alpha, side = shoulder * 32 * t;
    return { x: x + Math.sin(ry) * 45 * t - Math.sin(a) * side, z: z + Math.cos(ry) * 45 * t + Math.cos(a) * side };
  };
  // Up on his jetpack: straight behind him, always, dipped down, and he is low in the view.
  // Only flying off his jetpack button the view goes a part of the way there (LOFT.tilt), looking the way it did.
  const fromAbove = seen => {
    const way = up() ? s.loftWay.way : -Math.PI / 2 - seen;
    const { x, y, z } = s.player.position, { low, near, beta } = LOFT, d = low * Math.cos(beta);
    return { alpha: -Math.PI / 2 - way, beta, radius: near, x: x + Math.sin(way) * d, y: y + low * Math.sin(beta), z: z + Math.cos(way) * d };
  };
  // (seen from close behind he never runs at the screen)
  s.turnRound = createTurnRound({ look: () => -Math.PI / 2 - follow.camera.alpha, faces: () => s.player.rotation.y,
    on: () => scene.activeCamera === follow.camera && tps() > 0.1 && !up() && !s.force?.active && !s.jeepKit?.driving && !ridden(s)
      && !s.player.gunAiming && !s.player.strafeMode });
  // (s.steady(push, axes): a place whose view turns by itself keeps the stick's ways)
  s.seen = push => {
    const now = scene.activeCamera === follow.camera ? s.turnRound.axes(push) : cameraAxes(scene.activeCamera);
    return s.steady?.(push, now) ?? now;
  };
  return (follow = makeFollowCamera(scene, s.player, { tuning, height, tilt, yaw, ahead,
    frame: () => (up() ? null : heldPoint(s)),
    other: { on: () => (up() ? 1 : s.jetting ? LOFT.tilt : 0), goal: fromAbove, rate: LOFT.glide, follow: LOFT.follow } }));
}

// Two fingers, the mouse wheel and the strip at the left edge never zoom: how near the view is, is the player's in the controller settings
// (owner 2026-12-26). In the small ship the strip raises and lowers it (S472); up on his jetpack two fingers turn him.
const NOWHERE = Object.freeze({ l: -1, t: -1, r: -1, b: -1 }); // (no strip but in the ship: there a drag is a drag)
function pinched(s, { strip, scale, dx = 0 }) {
  if (strip && s.aboard) s.flight.raise(scale);
  else if (s.walker.lofty) s.loftWay.turn(dx);
}

// The view stays before walls and has him, or what he drives, in sight (kit/view-arm.js), while it is the site's own camera and not
// while he sits at a ship's controls, is up in build mode or holds a thing off.
function armOf(scene, s, follow) {
  if (!globalThis.BABYLON?.ArcRotateCamera || typeof document === 'undefined') return null;
  const ride = () => (s.jeepKit?.driving ? s.jeepKit.jeep : ridden(s)?.node ?? null);
  return createViewArm(scene, { camera: follow.camera, close: () => s.closeness() > 0.5, seeks: () => !!s.seeksHim, who() {
    if (scene.activeCamera !== follow.camera || s.aboard || s.seated || !s.player.isEnabled() || s.walker.lofty || s.jetting) return null;
    return (ride() ?? s.player).position;
  }, leaves(node) {
    const own = [s.player, s.player.forceTarget, ride(), ride() && s.trailer?.node];
    return own.some(mine => mine && (node === mine || node.isDescendantOf(mine)));
  } });
}

// world: what a place's enter() is given ({ scene, canvas, ui, game, cleanup }). Gives { s, follow }.
export function createSite({ scene, canvas, ui, game, cleanup }, options) {
  const { ground, site, solids = [], addOns = () => [], hensHop = false, trees = null, placed = {} } = options;
  const s = buildGround(scene, game, { ground, site, docked: options.docked !== false, start: options.start, root: options.root ?? null });
  Object.assign(s, { trees, rocks: options.rocks ?? null, landGrid: options.grid ?? null, landMap: options.map ?? null });
  s.vehicleRoom = options.vehicleRoom ?? null;
  s.noJeepHen = options.jeepHen === false; // (a place where the jeep's own chicken is not: it rides in the one on the big ship)
  const small = s.ship.parts.length === 0 && options.docked !== false; // (the small blue ship stands here)
  s.blockers = options.blockers?.() ?? stationBlockers(() => looseOf(s.station), s.layout, small, solids);
  s.player.position.y = s.blockers.floorAt(s.player.position.x, s.player.position.z, 0);
  if (small) addShuttleCollision(s.blockers, s);
  s.ladders = []; // (a place adds its own: the big ship's)
  const walker = createWalker(s.player, { tuning: GAIT, blockers: s.blockers, ladders: s.ladders });
  addParts(scene, game, s, walker, { hensHop, placed });
  s.addOns = addOns(s);
  if (snapLoose(game, s)) s.cargo.refresh(); // (crates lying close to a circle are in it)
  // (aboard, the camera rises with the ship as it flies up, S176; on foot or driving, with him: up a hill or on his jetpack, he
  // stays in the middle, owner 2026-12-14)
  const follow = makeSiteCamera(scene, s, options); // (S475)
  if (ui && options.origin && game.travel) {
    s.departure = createDeparture({ ui, scene, canvas, s, follow, travel: game.travel, origin: options.origin });
  }
  const actions = stationTaps(scene, game, s, walker, { ui, canvas });
  // The bottom-left thumbstick (S382) walks him (his jetpack is its own pad now, S468), or drives what he is in and boosts it; it
  // claims its finger before the gestures see it.
  const mover = (options.mover ?? (base => base))(stickMover(s, walker));
  const view = () => cameraAxes(scene.activeCamera), walk = createStick(mover, { view: s.seen, onFoot: mover.ready,
    canFly: () => !!(s.jeepKit?.driving || ridden(s)) });
  s.stick = createCarryStick(walk, { force: s.force, view, walker: s.walker,
    flies: () => toolOf(game.save) === 'dig' && !!s.hands?.tools.firing, ready: () => !s.aboard && !s.jeepKit?.driving && !ridden(s) });
  // The bottom-right thumbstick (S383) moves what the Force holds (the arrow keys on a PC); a tap there turns it (R on a PC, S387).
  s.forceStick = createForceStick(s.force, { view: () => cameraAxes(scene.activeCamera) });
  // The hologram panel (S430): what the scanner locks on, if anything can say what it is (a chicken here; a place adds its own).
  s.inspectors = [node => chickenOf(s, node)];
  s.hologram = ui ? createHologram({ ui, scene, camera: () => follow.camera, held: () => s.player.forceTarget,
    grabbed: () => s.player.forceSource }) : null;
  if (s.hologram) cleanup?.(() => s.hologram.close());
  if (s.hologram) wireHologram(s, game);
  s.tray = createBoardTray(s, ui);
  cleanup?.(() => s.tray.dispose());
  s.capsuleUi = ui ? createCapsuleUi({ ui, onCancel: () => s.force?.cancel?.(), onDeleteCapsule: () => s.force?.discard?.(),
    onDropItem: taken => dropFromCapsule(s, game, taken),
    onChange: () => { game.keep(); s.backpack?.refresh?.(); s.cargo?.refresh?.(); } }) : null;
  if (s.capsuleUi) cleanup?.(() => s.capsuleUi.close());
  s.scannerStick = createSiteScanner(scene, s, s.forceStick, () => game.keep());
  const probing = s.scannerStick.ready; // (the right thumbstick scans only in probe mode, S466; what the Force holds it still moves)
  s.scannerStick.ready = () => (s.force.active || toolOf(game.save) === 'scanner') && probing();
  s.hands = createHands(scene, s, game, { canvas, ui, follow }); // (the round controls and the zoom bar: S465, S710)
  cleanup?.(() => s.hands.dispose());
  s.capsules = createCapsules(s, game); // (S441, S447)
  // At the jeep's wheel in gun mode, the same corner aims and fires the UTV's turret (S388, S602; the arrow keys on a PC).
  const jk = s.jeepKit, gunMode = () => toolOf(game.save) !== 'scanner'; // (whatever else is in his hand: digging is for on foot)
  s.gunStick = createGunStick(jk.gun, { view: () => cameraAxes(scene.activeCamera), ready: () => jk.canAim && gunMode(),
    from: () => jk.jeep.position, facing: () => {
      const way = jk.jeep.rotation.y + jk.jeep.turret.rotation.y;
      return { x: Math.sin(way), z: Math.cos(way) };
    } });
  if (canvas?.getBoundingClientRect && ui) attachSticks(canvas, ui, s, game, cleanup);
  const first = options.firstGesture ?? (() => false), held = g => s.walker.lofty && s.aim.tap(g, actions.find(g));
  const touched = g => first(g) || s.loftWay.gesture(g) || s.aim.finger(g, () => actions.find(g)) || held(g) || actions.handle(g);
  if (canvas?.getBoundingClientRect) cleanup(attachGestures(canvas, touched, { area: () => (s.aboard ? areaOf(game.save, 'zoom') : NOWHERE) }));
  s.actions = actions;
  actions.pinch(g => pinched(s, g));
  Object.assign(s, { sound: game.sound, arm: armOf(scene, s, follow) });
  return { s, follow };
}

export function updateSite(s, follow, dtMs) {
  s.standing?.drop();
  s.actions?.touch.update(dtMs);
  s.stick?.update();
  s.turnRound.update();
  s.gunStick?.update();
  if (!s.aboard && !s.exiting && !s.seated) s.walker.update(dtMs);
  s.scannerStick?.update(dtMs);
  s.hands?.update(dtMs);
  s.loftWay.update(dtMs);
  s.aim.update(dtMs);
  s.loftMark.update(dtMs);
  s.squadMark.update();
  s.restSticks?.();
  s.hologram?.scanning(s.player.scanning ? s.player.scanProgress : null); // (SCANNING and its bar, S453)
  s.capsules?.update(dtMs);
  s.armyThrow?.update(dtMs);
  // Whatever the Force holds has the panel open; capsules open the capsule contents grid UI instead of the hologram box.
  const held = s.player.forceSource ?? s.player.forceTarget, capHeld = s.force?.active && isCapsule(s.save?.hands);
  if (capHeld && s.capsuleUi) { s.hologram?.close?.(); s.capsuleUi.open(s.save.hands); }
  else { s.capsuleUi?.close?.(); if (s.force?.active && s.hologram && !s.hologram.holding && held) lookAt(s, held); }
  s.hologram?.update(dtMs);
  for (const part of [s.jeepKit, s.jeepKit.park]) part.update(dtMs);
  s.trailer.update();
  s.tractor.update(dtMs);
  s.cruiser.update(dtMs);
  s.tray?.update(); // (after the vehicles: one of a group floats beside the held thing, not where it is parked)
  s.chop?.update(dtMs);
  s.seedSpots.update();
  s.backpack.update();
  s.turret.update(dtMs);
  s.parkingPads.update();
  for (const part of [s.flight, s.loading, s.hatch, ...s.addOns]) part?.update(dtMs); // (hatch: a planet's)
  s.shipRings.update(dtMs);
  s.jeepHen.update();
  for (const part of [s.flock, s.jeepFlock, s.followers]) part.update(dtMs);
  s.ship.hinges.forEach(h => h.update(dtMs));
  s.feel.update(dtMs);
  s.force?.update(dtMs);
  s.fences?.update(dtMs); // (gates swing open for him, S260)
  s.standing?.lift();
  follow.reach(s.aboard ? s.camera.flying : s.camera.farthest);
  if (s.ship.pilot) { // (he sits in the cockpit while he is aboard, in his own jacket, S174)
    s.ship.pilot.setEnabled(!!s.aboard);
    s.ship.pilot.jacket.diffuseColor = s.player.jacket.diffuseColor;
  }
  s.arm?.before();
  follow.update(dtMs);
  s.arm?.after(dtMs);
  s.player.explorer?.update(dtMs);
  s.hands?.syncCrosshair?.();
  s.inspection.update();
  s.departure?.update(dtMs);
}

// The thumbsticks on the screen (S382, S383, S386) and their keys; the left walking stick sits inside the left wheel.
function attachSticks(canvas, ui, s, game, cleanup) {
  s.hands.wire(
    () => s.hands.mainStick(),
    () => s.stick,
  );
  s.restSticks = () => {};
  cleanup(attachKeys(globalThis.window, s.stick));
  cleanup(attachKeys(globalThis.window, mainKeys(s), RIGHT, { keys: ARROWS, boost: null, tapKey: 'KeyR' }));
  cleanup(attachKeys(globalThis.window, s.gunStick, RIGHT, { keys: ARROWS, boost: null }));
}

// The main button's keys: up in build mode they click it, else they aim the scanner.
function mainKeys(s) {
  let used = null;
  const now = () => used ?? (s.walker.lofty ? s.aim.stick : s.scannerStick);
  return { ready: () => now().ready(), down(x, y) { (used = now()).down(x, y); }, move: (x, y) => now().move(x, y), tap: () => now().tap(),
    up() { const was = now(); used = null; was.up(); }, get active() { return !!used; } };
}

// What the Force holds, for the view to keep in sight with him (S475), or null.
const heldPoint = s => (s.force?.active ? s.player.forceTarget?.position ?? null : null);

// The hologram panel's boxes (S470), and its held buttons (S477): rotate left and right, and its X turned into the check that sets
// it down.
function wireHologram(s, game) {
  s.hologram.boxes = () => ({ small: areaOf(game.save, 'holoSmall'), big: areaOf(game.save, 'holo') });
  s.hologram.held = { left: () => s.force.rotate(-1), right: () => s.force.rotate(1), check: () => s.force.setDown(),
    cancel: () => s.force.cancel(), needsCheck: () => s.dropOnRelease === false };
}

function findDropSpot(s, p, ry) {
  const loose = looseOf(s.station), wantGround = !!s.ground;
  const free = (x, z, requireGround) => {
    const pt = { x, z };
    if (s.hasFloor?.(pt) === false || s.blockers?.blocked?.(x, z)) return false;
    if (requireGround && s.ground?.colourAt?.(pt) == null) return false;
    return loose.every(l => Math.hypot((l.x ?? 0) - x, (l.z ?? 0) - z) >= 28);
  };
  for (const requireGround of wantGround ? [true, false] : [false]) {
    const fx = Math.round(p.x + Math.sin(ry) * 48), fz = Math.round(p.z + Math.cos(ry) * 48);
    if (free(fx, fz, requireGround)) return { x: fx, z: fz };
    for (let r = 48; r <= 720; r += 48) {
      for (let i = 0; i < 16; i++) {
        const a = ry + (i / 16) * Math.PI * 2, x = Math.round(p.x + Math.sin(a) * r), z = Math.round(p.z + Math.cos(a) * r);
        if (free(x, z, requireGround)) return { x, z };
      }
    }
  }
  return { x: Math.round(p.x + Math.sin(ry) * 48), z: Math.round(p.z + Math.cos(ry) * 48) };
}

function dropFromCapsule(s, game, taken) {
  const { save } = game, at = findDropSpot(s, s.player.position, s.player.rotation.y), ry = s.player.rotation.y;
  if (taken.bucket === 'vehicles') {
    const k = taken.kind, was = taken.data ?? {}, turn = was.turn ?? ry;
    s.station[k] = k === 'jeep' ? { at: 'floor', x: at.x, z: at.z, turn } : { ...was, at: { x: at.x, z: at.z, turn } };
    if (k === 'jeep') (save.ship ??= {}).jeep = { at: 'floor', x: at.x, z: at.z, turn };
    s.jeepKit?.park?.restore?.(); s.trailer?.refresh?.();
  } else if (taken.bucket === 'hens' && taken.data?.who != null) {
    const hen = save.chickens?.find(c => c.id === taken.data.who);
    if (hen) Object.assign(hen, { at: 'station', roam: { station: s.station.id, x: at.x, z: at.z } });
  } else if (taken.bucket === 'loose') {
    looseOf(s.station).push({ ...taken.data, count: 1, x: at.x, z: at.z });
  } else if (taken.bucket === 'buildings') {
    looseOf(s.station).push({ item: taken.kind, count: 1, single: true, x: at.x, z: at.z });
  }
  game.sound?.drum?.(true, 0.2);
}

// What the hologram panel says about a chicken node (one in the pen, walking with him, on the jeep's gun), or null.
function chickenOf(s, node) {
  const hen = node.who != null && (s.save.chickens ?? []).find(c => c.id === node.who);
  return hen ? chickenFacts(hen) : null;
}
