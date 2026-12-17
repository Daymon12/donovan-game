// A landing site (S213): the dock where a ship parks, with everything round it: the ship and its scaffold, the circles and parking
// squares, the jeep and trailer, the crates, the chickens and the player, with the same taps everywhere. The station is the first
// one; a planet builds one on its own ground (S212). createSite(world, options) sets it all up and gives the site's parts (s);
// updateSite(s, follow, dtMs) runs it each frame. options:
//   ground(layout): builds the floor and what stands on it, giving { rooms } (the station's room, or a planet's land);
//   site: { ids, bounds } for the layout (layout.js); solids: what else blocks the way (a planet's trees and rocks);
//   targets: where the jeep's practice targets stand; addOns(s): the place's own extras, each with update(dtMs) (the station's doors);
//   hensHop: the chickens hop out of their boxes once the ship unloads, and back in to leave (a planet's dock, hatch.js, S216);
//   trees: a place with trees, { at(point), fell(tree) }: he chops them down (chop.js, S222); rocks: the same for rocks and the
//   pickaxe (S242); grid: a planet's squares, painted with the shovel (ground.js, S243); map: { points, model }, a place made in Blender, its
//   ground drawn as modelled and cut on the grid's squares (terrain-ground.js, S397); placed: the buildings placed on its land
//   (placed.js: chicken planet's barn and what it builds, S309); bench: what else the dock's workbench builds there (the barn, S325);
//   vehicleRoom(x, z, heading, box): whether the jeep's body has room there among a planet's trees (S337); reach: { minX, maxX,
//   minZ, maxZ }, how far one can go when it is more than the layout's bounds (the station's lab, S454).
// A site that is not a flat floor with a dock (the big ship in orbit, S592) gives its own: blockers(), its floors and walls in place of
// the room's; hangar: false, no white ship, scaffold or dock (the ship is still there, out of sight, for what asks for it); start
// { x, z }, where he stands at first; camera, its own distances; firstGesture(g), its own gestures first (true when taken);
// mover(base), the thumbstick's mover wrapped (sat in a chair, it flies). s.groundTap(target), when a place sets it, takes a tap on the
// ground first (true when taken), and s.seated keeps his walker still.
// Every site has the flying ship's circles (ship-rings.js, S293), its turret (S295) and the docks built from it (built-docks.js);
// a place with enemies sets s.enemies() for the turret to shoot.
import { makePerson } from '../person.js';
import { GAIT } from '../gait.js';
import { buildShip } from '../ship/model.js';
import { BAY, buildHangarShip } from '../ship/hangar.js';
import { usable } from '../ship/parts.js';
import { createWalker } from '../walker.js';
import { makeFollowCamera, TUNING as CAMERA } from '../camera.js';
import { createHologram } from '../controls/hologram.js';
import { chickenFacts } from './inspect.js';
import { attachGestures } from '../controls/gestures.js';
import { ARROWS, RIGHT, TUNING as STICK, attachKeys, attachStick, cameraAxes, createForceStick, createGunStick, createStick } from '../controls/stick.js';
import { areaOf, stickModeOf, opacityOf } from '../controls/areas.js';
import { homeOf, looseOf } from '../../core/home.js';
import { buildScaffold } from './scaffold.js';
import { createPen } from './pen.js';
import { createCargo } from './cargo.js';
import { createFeel } from './feel.js';
import { stationTaps, jacketColor } from './taps.js';
import { createDockGate } from './dock.js';
import { stationBlockers } from './solids.js';
import { addShuttleCollision } from './ship-physics.js';
import { createLayout } from './layout.js';
import { createStationJeep } from './jeep.js';
import { createTargets } from './targets.js';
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
import { createWorkbench } from './workbench.js';
import { createPlaced } from './placed.js';
import { createFences } from './fences.js';
import { createStanding } from './stand.js';
import { createSiteScanner, lookAt } from './scanner.js';
import { createCapsules } from './capsules.js';
import { createHands } from './hands.js';
import { createTerrainGround } from './terrain-ground.js';
import { createBackpack } from './backpack.js';
import { createBuiltDocks } from './built-docks.js';
import { createShipRings } from './ship-rings.js';
import { createShipTurret } from '../ship-turret.js';
import { weaponsOf } from '../../core/docks.js';
import { TUNING } from './tuning.js';

function buildGround(scene, game, { ground, site, hangar = true, start = TUNING.start }) {
  const { lists, save } = game, station = homeOf(save);
  let ship = null; // (built below: the layout asks how long it is)
  const layout = createLayout(station, () => save.ship.slots.length, () => ship?.size ?? { w: 286, h: 2 * BAY.d * TUNING.ship.cell / 40 },
    () => ship?.parts.length ? 70 : TUNING.hold.jeepDepth, () => !ship?.parts.length, site);
  const room = ground(layout);
  // The starter ship has the hangar look (S136); a ship the player built keeps its own parts.
  ship = usable(save.shipParts || []) ? buildShip(scene, save.shipParts, { cell: TUNING.ship.cell })
    : buildHangarShip(scene, { cell: TUNING.ship.cell, drop: TUNING.ship.y + BAY.hinge * TUNING.ship.cell / 40 });
  ship.position.y = TUNING.ship.y;
  if (!hangar) ship.setEnabled(false);
  // A saved spot the ship no longer fits (it grew, S137): it goes back to its own place rather than half out of the room.
  if (station.layout?.ship && !layout.fits('ship', layout.get('ship'))) delete station.layout.ship;
  layout.apply('ship', ship);
  const player = makePerson(scene, { jacket: jacketColor(lists, save) });
  player.position.set(start.x, 0, start.z);
  const pen = createPen(scene, save.chickens, { layout });
  pen.sync(station.pen, layout.shipFront()); // they walk home from the ship (S6)
  ship.bay.set(true, true); // (the bin starts open: a new player sees the circles)
  const cargo = createCargo(scene, { lists, save, station, player, layout, binOpen: () => ship.bay.open });
  return { ...room, station, layout, ship, player, pen, cargo, save, feel: createFeel(), aboard: false, dockGate: createDockGate(room.rooms.dock, layout) };
}

function addParts(scene, game, s, walker, { targets, hensHop, placed }) {
  s.walker = walker; // (the landing sends him along the scaffold, loading.js)
  s.targets = createTargets(scene, s.blockers, targets); // (for the jeep's chicken to shoot, S189)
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
    () => s.followers?.nodes(), () => s.pen?.nodes());
  s.fences = createFences(scene, s, game); // (S229, S248)
  s.backpack = createBackpack(scene, s, game); // (S236)
  s.placed = createPlaced(scene, s, game, placed); // (the barn and what it builds, on a place that has them, S309)
  s.workbench = createWorkbench(scene, s, game); // (every dock's, S234)
  s.builtDocks = createBuiltDocks(scene, s, game); // (docks built from the flying ship, S294)
  s.shipRings = createShipRings(scene, s, game); // (S293)
  s.enemies ??= () => []; // (a place with enemies gives them: { x, z, r, kind, node, hit() })
  s.turret = createShipTurret(scene, s.ship, { targets: () => s.enemies(), nose: TUNING.turret.nose, below: TUNING.turret.below,
    armed: () => s.flight.state === 'flying' && weaponsOf(game.save).includes('turret') }); // (S295, S302)
}

// world: what a place's enter() is given ({ scene, canvas, ui, game, cleanup }). Gives { s, follow }.
export function createSite({ scene, canvas, ui, game, cleanup }, options) {
  const { ground, site, solids = [], targets = TUNING.targets.at, addOns = () => [], hensHop = false, trees = null, placed = {} } = options;
  const s = buildGround(scene, game, { ground, site, hangar: options.hangar !== false, start: options.start });
  Object.assign(s, { trees, rocks: options.rocks ?? null, landGrid: options.grid ?? null, landMap: options.map ?? null, benchBuilds: options.bench ?? [] });
  s.vehicleRoom = options.vehicleRoom ?? null;
  const starter = s.ship.parts.length === 0 && options.hangar !== false;
  s.blockers = options.blockers?.() ?? stationBlockers(() => s?.dockGate, () => looseOf(s.station), s.layout, starter, solids, options.reach);
  s.player.position.y = s.blockers.floorAt(s.player.position.x, s.player.position.z, 0);
  if (starter) addShuttleCollision(s.blockers, s);
  s.scaffold = starter ? buildScaffold(scene, s) : null;
  s.ladders = s.scaffold ? [s.scaffold.ladder.ladder] : []; // (a place's add-ons may add their own: the lab's, S454)
  const walker = createWalker(s.player, { tuning: GAIT, blockers: s.blockers, ladders: s.ladders });
  addParts(scene, game, s, walker, { targets, hensHop, placed });
  s.addOns = addOns(s);
  if (snapLoose(game, s)) s.cargo.refresh(); // (crates lying close to a circle are in it)
  // (aboard, the camera rises with the ship as it flies up, S176; on foot or driving, with him: up a hill or on his jetpack, he
  // stays in the middle, owner 2026-12-14)
  const height = () => (s.aboard ? s.ship.position.y - TUNING.ship.y : s.player.position.y);
  const tuning = s.camera = { ...CAMERA, ...TUNING.camera, ...options.camera };
  const tilt = () => s.departure?.beta ?? (s.shipRings.open ? TUNING.shipRings.cameraBeta : tuning.beta);
  const follow = makeFollowCamera(scene, s.player, { tuning, height, tilt, frame: () => heldPoint(s) }); // (S475)
  if (ui && options.origin && game.travel) {
    s.departure = createDeparture({ ui, scene, canvas, s, follow, travel: game.travel, origin: options.origin });
  }
  const actions = stationTaps(scene, game, s, walker, { ui, canvas });
  // The bottom-left thumbstick (S382) walks him (his jetpack is its own pad now, S468), or drives what he is in and boosts it; it
  // claims its finger before the gestures see it.
  const mover = (options.mover ?? (base => base))(stickMover(s, walker));
  s.stick = createStick(mover, { view: () => cameraAxes(scene.activeCamera), onFoot: mover.ready,
    canFly: () => !!(s.jeepKit?.driving || ridden(s)) });
  // The bottom-right thumbstick (S383) moves what the Force holds (the arrow keys on a PC); a tap there turns it (R on a PC, S387).
  s.forceStick = createForceStick(s.force, { view: () => cameraAxes(scene.activeCamera) });
  // The hologram panel (S430): what the scanner locks on, if anything can say what it is (a chicken here; a place adds its own).
  s.inspectors = [node => chickenOf(s, node)];
  s.hologram = ui ? createHologram({ ui, scene, camera: () => follow.camera, held: () => s.player.forceTarget,
    grabbed: () => s.player.forceSource }) : null;
  if (s.hologram) cleanup?.(() => s.hologram.close());
  if (s.hologram) wireHologram(s, game);
  s.scannerStick = createSiteScanner(scene, s, s.forceStick, () => game.keep());
  const probing = s.scannerStick.ready; // (the right thumbstick scans only in probe mode, S466; what the Force holds it still moves)
  s.scannerStick.ready = () => (s.force.active || stickModeOf(game.save) === 'probe') && probing();
  s.hands = createHands(scene, s, game, { canvas, ui, follow }); // (the jetpack, probe and gun pads, the zoom bar: S465-S468)
  cleanup?.(() => s.hands.dispose());
  s.capsules = createCapsules(s, game); // (S441, S447)
  // In the jeep with the chicken on the gun, the same corner takes the gun over (S388; the arrow keys on a PC).
  const jk = s.jeepKit;
  s.gunStick = createGunStick(jk.gun, { view: () => cameraAxes(scene.activeCamera), ready: () => jk.canAim, from: () => jk.jeep.position });
  if (canvas?.getBoundingClientRect && ui) attachSticks(canvas, ui, s, game, cleanup);
  const first = options.firstGesture ?? (() => false);
  if (canvas?.getBoundingClientRect) cleanup(attachGestures(canvas, g => first(g) || actions.handle(g), { area: () => areaOf(game.save, 'zoom') }));
  s.actions = actions;
  // (pinch or wheel zooms the view, S113; in the ship the zoom strip raises and lowers it instead, until its emblem is tapped, S472)
  actions.pinch(g => (g.strip && s.hands && !s.hands.stripZooms() ? s.flight.raise(g.scale) : follow.zoom(g.scale)));
  s.sound = game.sound;
  return { s, follow };
}

export function updateSite(s, follow, dtMs) {
  s.standing?.drop();
  s.actions?.touch.update(dtMs);
  s.stick?.update();
  s.gunStick?.update();
  if (!s.aboard && !s.exiting && !s.seated) s.walker.update(dtMs);
  s.scannerStick?.update(dtMs);
  s.hands?.update(dtMs);
  s.restSticks?.();
  s.hologram?.scanning(s.player.scanning ? s.player.scanProgress : null); // (SCANNING and its bar, S453)
  s.capsules?.update(dtMs);
  // Whatever the Force holds has the panel open, with its rotate and check buttons (S477): a long press opens it too.
  const held = s.player.forceSource ?? s.player.forceTarget;
  if (s.force?.active && s.hologram && !s.hologram.holding && held) lookAt(s, held);
  s.hologram?.update(dtMs);
  for (const part of [s.jeepKit, s.jeepKit.park]) part.update(dtMs);
  s.trailer.update();
  s.tractor.update(dtMs);
  s.cruiser.update(dtMs);
  s.chop?.update(dtMs);
  s.workbench.update();
  s.backpack.update();
  s.turret.update(dtMs);
  s.parkingPads.update();
  for (const part of [s.flight, s.loading, s.hatch, s.pen, s.targets, ...s.addOns]) part?.update(dtMs); // (hatch: a planet's)
  s.shipRings.update(dtMs);
  s.jeepHen.update();
  for (const part of [s.flock, s.jeepFlock, s.followers]) part.update(dtMs);
  s.ship.hinges.forEach(h => h.update(dtMs));
  s.dockGate.update(dtMs, s.player, s.sound);
  s.feel.update(dtMs);
  s.force?.update(dtMs);
  s.scaffold?.update();
  s.fences?.update(dtMs); // (gates swing open for him, S260)
  s.standing?.lift();
  follow.reach(s.aboard ? s.camera.flying : s.camera.farthest);
  if (s.ship.pilot) { // (he sits in the cockpit while he is aboard, in his own jacket, S174)
    s.ship.pilot.setEnabled(!!s.aboard);
    s.ship.pilot.jacket.diffuseColor = s.player.jacket.diffuseColor;
  }
  follow.update(dtMs);
  s.player.explorer?.update(dtMs);
  s.inspection.update();
  s.departure?.update(dtMs);
}

// The thumbsticks on the screen (S382, S383, S386) and their keys; each rests in its box when shown (S481).
function attachSticks(canvas, ui, s, game, cleanup) {
  const area = name => () => areaOf(game.save, name); // (where the player put them, behind the controls door, S386)
  const rest = name => () => opacityOf(game.save, name); // (shown resting in their box, or hidden till used, S481)
  const sticks = [attachStick(canvas, ui, s.stick, STICK, { area: area('left'), rest: rest('left') }),
    attachStick(canvas, ui, s.scannerStick, RIGHT, { area: area('right'), rest: rest('right') }),
    attachStick(canvas, ui, s.gunStick, RIGHT, { area: area('right'), rest: rest('right') })];
  sticks.forEach(off => cleanup(off));
  s.restSticks = () => sticks.forEach(off => off.refresh());
  cleanup(attachKeys(globalThis.window, s.stick));
  cleanup(attachKeys(globalThis.window, s.scannerStick, RIGHT, { keys: ARROWS, boost: null, tapKey: 'KeyR' }));
  cleanup(attachKeys(globalThis.window, s.gunStick, RIGHT, { keys: ARROWS, boost: null }));
}

// What the Force holds, for the view to keep in sight with him (S475), or null.
const heldPoint = s => (s.force?.active ? s.player.forceTarget?.position ?? null : null);

// The hologram panel's boxes (S470), and its held buttons (S477): rotate left and right, and its X turned into the check that sets
// it down.
function wireHologram(s, game) {
  s.hologram.boxes = () => ({ small: areaOf(game.save, 'holoSmall'), big: areaOf(game.save, 'holo') });
  s.hologram.held = { left: () => s.force.rotate(-1), right: () => s.force.rotate(1), check: () => s.force.setDown() };
}

// What the hologram panel says about a chicken node (one in the pen, walking with him, on the jeep's gun), or null.
function chickenOf(s, node) {
  const hen = node.who != null && (s.save.chickens ?? []).find(c => c.id === node.who);
  return hen ? chickenFacts(hen) : null;
}
