// The new station, which is to become the home (the owner's Blender file, packed by tools/blender/export-station.py): it hangs over the planet
// at its real size, parked, its boards and helipads of light out and the small ship on the top one. Till everything on it works, only the
// door on the big ship leads here (orbit/tuning.js). It is a landing site like the big ship (kit/site/site.js), with its own floors
// (floors.js), what stands on it kept apart from the big ship's (store.js). On the four top boards he builds as on the big ship's (boards.js),
// a button opens the line between the two of a side (lines.js), and one
// beside it stops all on them (pause.js). There are six boards, four out at a time (sets.js). Of the two big
// screens (screens.js) the top one shows them from above (overhead.js), picks which board is in which spot, closes and opens each, keeps setups of all four and
// has the catalog (shelf.js, stock.js): what is in it, and in his favourites' circles on the deck (favorites.js), he drags onto a board
// (placing.js) or picks up with the crosshair or the capture circle (grab.js). The bottom one picks the vehicle for the small ship (garage.js), which goes
// with him from deck to deck with its orb. Going into the cockpit he sits down and flies it, all its boards and helipads away and its engine there, till
// he gets out (cockpit.js). The small ship flies from its helipad and back, and has a screen on its roof (small-ship.js). Near a big screen's console the
// view goes up to it by itself (zoom.js). Else he is moved and seen just as on the big ship (the kit's own controls and camera, from the same side and as
// far off): a tap on a floor, a pinch and the mouse wheel do nothing. Standing on a beam pad takes him to the other deck's,
// where he walks out into view by himself (beam.js).
import { loadBytes } from '../../core/assets.js';
import { HEIGHT } from '../../kit/person.js';
import { createPainter, readPack } from '../../kit/packed.js';
import { createFarmyard } from '../../kit/site/farmyard.js';
import { createSite, updateSite } from '../../kit/site/site.js';
import { createTurf } from '../../kit/site/turf.js';
import { addLight, addStars } from '../../kit/space-sky.js';
import { createFlight } from '../../kit/world-flight.js';
import { createBeam } from './beam.js';
import { createBin } from './bin.js';
import { createBoards } from './boards.js';
import { createCabin } from './cabin.js';
import { createCockpit } from './cockpit.js';
import { createFavorites } from './favorites.js';
import { createFloors } from './floors.js';
import { createGarage } from './garage.js';
import { createGrab } from './grab.js';
import { createLines } from './lines.js';
import { createOverhead } from './overhead.js';
import { createPause } from './pause.js';
import { createPlacing } from './placing.js';
import { createScreens } from './screens.js';
import { createSets } from './sets.js';
import { createShelf } from './shelf.js';
import { createSmallShip } from './small-ship.js';
import { CATALOG, NAMES, createStock, THINGS } from './stock.js';
import { gameOn } from './store.js';
import { TUNING } from './tuning.js';
import { createVehicles } from './vehicles.js';
import { createZoom } from './zoom.js';

const STATION = 'assets/station/station.bin', PLANET = 'assets/orbit/planet.bin';
export const K = TUNING.tall / HEIGHT; // (metres in one of the kit's units)

// He comes down where there is no floor, on a thing or on a roof: he is brought to the nearest clear spot of his deck, at its height.
function bringBack(s, dtMs) {
  const { site, floors } = s, { walker, player: { position: p } } = site;
  if (walker.lofty ? !floors.blockers.bottomless(p.x, p.z) || walker.over(p.x, p.z) : clearOf(floors, s.level, p)) return;
  const to = floors.nearest(s.level, p.x, p.z);
  if (!to) return;
  const dx = to.x - p.x, dz = to.z - p.z, k = Math.min(1, TUNING.back / K * dtMs / 1000 / (Math.hypot(dx, dz) || 1));
  p.x += dx * k;
  p.z += dz * k;
  p.y = Math.max(p.y, to.y);
}
const clearOf = (floors, level, { x, y, z }) => {
  const q = floors.at(level, x, z);
  return !!q && !q.solid && !(floors.roofed(level, x, z) && y > q.y + TUNING.room / K);
};

// The boards on the site: their land, the line between each pair, and where a thing may be set down.
function onBoards(world, s, game) {
  const { scene } = world, { site, floors, boards } = s;
  s.pause = createPause(scene, { boards, K, root: s.root, here: n => s.sets.here(n) }, site.station);
  site.still = s.pause.still;
  s.sets = createSets(s, game.save);
  const turf = s.turf = createTurf(scene, site, { ...boards, origin: { x: 0, z: 0 }, y: 0, parent: s.root,
    still: () => boards.list.filter((_, n) => s.overhead?.filming || s.pause.frozen(n)) }); // (nor in the pictures from above)
  floors.blockers.surface({ contains: (x, z) => turf.top(x, z) !== null, top: turf.top, under: true });
  s.standAt = (level, x, z) => (level === 'upper' ? turf.top(x, z) : null) ?? floors.at(level, x, z)?.y ?? 0;
  site.heightAt = (x, z) => s.standAt('upper', x, z);
  site.onBoard = (x, z) => !!boards.at(x, z);
  const blank = (x, z) => boards.spotAt(x, z) >= 0 && !boards.at(x, z); // (a spot with no board on it: nothing is set down there)
  site.hasFloor = ({ x, z }) => { const q = floors.at('upper', x, z); return !!q && !q.solid && !blank(x, z); };
  // What is on one board knows nothing of the one beside it while the line between them is shut, nor of the other side; open, they are one.
  site.sees = (a, b) => {
    const [m, n] = [a, b].map(({ x, z }) => boards.spotAt(x, z)), { side } = boards.list[m] ?? {};
    return m < 0 || n < 0 || m === n || (side === boards.list[n].side && s.lines.isOpen(side));
  };
  // (and onto a stopped board nobody goes)
  site.stays = (from, to) => boards.at(from.x, from.z)?.side === boards.at(to.x, to.z)?.side && !site.still(to.x, to.z) && site.sees(from, to);
  site.keepOnBoard = (was, to) => (site.building() && !s.grab?.holding ? boards.keep(was, to) : to); // (a favourite may go back to a circle)
  s.farmyard = site.farmyard = createFarmyard(scene, site, game);
  site.addOns.push(s.farmyard);
  site.standing.sources.push(() => site.cargo.nodes(), () => site.fences.nodes(), () => site.placed.nodes(), () => site.storages.nodes(),
    () => s.farmyard.fields.nodes());
  s.lines = createLines(scene, { boards, K, root: s.root, blockers: floors.blockers, lofty: () => !!site.walker.lofty, away: () => s.sets.off,
    pieces: name => s.pieces.filter(m => m.name === name) }, site.station);
  site.actions.on('line-button', { tap: ({ node }) => {
    s.lines.toggle(node.side);
    site.followers.lose((from, to) => !site.sees(from, to)); // (shut: it cannot get there any more)
    game.sound?.drum?.(true, 0.3);
    game.keep?.();
  } });
  site.actions.on('pause-button', { tap: ({ node }) => {
    if (!s.pause.toggle(node.side)) return site.feel.shake(node);
    game.sound?.drum?.(true, 0.3);
    s.screens.changed();
    return game.keep?.();
  } });
  boards.shows(s.sets.here);
  floors.gone((x, z) => s.sets.off && boards.spotAt(x, z) >= 0);
  // (on the bottom deck there is no land: what he digs and lays is always the top boards')
  s.underfoot = () => {
    const top = s.level === 'upper';
    site.turf = top ? turf : null;
    site.ground = top ? turf.ground : null;
  };
  turf.refresh();
  turf.grow(1);
  s.underfoot();
}

// What the big screens show and do, and the garage below.
function onScreens(scene, s, game, station) {
  const { site, boards, floors } = s, kept = site.station.garage;
  s.kept = () => game.keep?.();
  s.rides = createVehicles(s, K, kept);
  s.garage = createGarage(scene, { station, K, floors, root: s.root, ship: s.ship, site, rides: s.rides,
    here: (x, z) => boards.spotAt(x, z) < 0 || !s.sets.off }, kept);
  const at = node => s.rides.list.find(v => v.node === node);
  floors.rides({ passing: () => s.rides.passing, feet: (x, z) => (s.rides.under || s.level === 'lower' ? s.standAt(s.level, x, z) : 0),
    carried(node) {
      const v = at(node);
      if (!v) return null;
      return s.garage.aboard === v.kind || s.garage.hides(v.kind) ? undefined : s.standAt(s.rides.deck(v.kind), node.position.x, node.position.z);
    } });
  site.footAt = (x, z) => s.standAt(s.level, x, z);
  site.apart = (one, other) => s.rides.deck(one) !== s.rides.deck(other) || [one, other].includes(s.garage.aboard);
  Object.assign(s, { scene, sheets: station.screens });
  s.shelf = createShelf(structuredClone(CATALOG), Object.keys(THINGS), NAMES);
  s.overhead = createOverhead(scene, { K, boards, sets: s.sets, station: site.station, changed: () => s.screens.changed(), kept: () => game.keep?.(),
    lively: spot => !s.pause.frozen(spot) && s.sets.lively(spot), ready: () => s.ready && !s.sets.off && s.small?.state === 'parked' });
  s.screens = createScreens(scene, station.screens, { K, root: s.ship, origin: s.floors.base, boards, sets: s.sets, garage: s.garage,
    shelf: s.shelf, overhead: s.overhead, frozen: s.pause.frozen, close: () => s.zoom.t > 0 || s.small.looking,
    roof: { at: station.roof, hung: s.garage.moving.shuttle } });
  const put = (spot, n) => { if (s.sets.choose(spot, n)) game.keep?.(); };
  const power = spot => { const done = s.sets.toggle(spot); game.keep?.(); return done; };
  const chosen = kind => { if (s.garage.pick(kind)) game.keep?.(); };
  const drum = () => game.sound?.drum?.(true, 0.3);
  const bring = slot => { const done = s.sets.bringSetup(slot); if (done) game.keep?.(); return done; };
  const keep = slot => { if (s.sets.keepSetup(slot)) game.keep?.(); };
  const pick = name => { s.favorites.add(name); game.keep?.(); };
  const touched = held => ({ node, point }) => {
    if (node.sheet === 'ship' && !s.small.looking) return void s.small.look(true); // (first the view goes up over it)
    if (point && s.screens.tap(node, point, { put, power, chosen, bring, keep, pick }, held)) drum();
  };
  site.actions.on('big-screen', { tap: touched(false), hold: touched(true) });
}

// The catalog's things onto the boards and off them: his favourites' circles, the dragging, and the bin.
function onStock(world, s, game) {
  const { scene } = world, { site } = s;
  s.stock = createStock(scene, s, game);
  s.favorites = createFavorites(scene, { K, root: s.root, floors: s.floors, station: site.station }, s.stock);
  s.grab = createGrab(s);
  s.rayAt ??= (x, y) => scene.createPickingRay(x, y, BABYLON.Matrix.Identity(), scene.activeCamera);
  s.placing = createPlacing(scene, { ...s, K, level: () => s.level }, { ray: (x, y) => s.rayAt(x, y), done() {
    game.sound?.drum?.(true, 0.3);
    game.keep?.();
  } });
  s.bin = createBin(scene, site, s.root, s.stock);
  if (s.sets.off) s.sets.stow(); // (he left while it flew: it is parked again, and they are back)
}

// The boards' own light, and the helipad's: a spot with no board on it is dim, and with the boards put away there is none.
function showBoards(s, dtMs) {
  const B = TUNING.board;
  s.glow ??= s.boards.list.map(() => null);
  const pad = s.pad ?? 1, lit = s.pad = Math.max(0, Math.min(1, pad + (s.sets.off ? -dtMs : dtMs) / B.ms));
  if (lit !== pad) for (const mesh of s.pieces) if (mesh.name === 'projection') { mesh.visibility = lit; mesh.setEnabled(lit > 0); }
  s.glow.forEach((now, n) => {
    const want = s.sets.off ? 0 : s.sets.here(n) ? 1 : B.blank, next = now === null ? want : now + Math.max(-dtMs / B.ms, Math.min(dtMs / B.ms, want - now));
    if (next === now) return;
    s.glow[n] = next;
    for (const mesh of s.pieces) if (mesh.name === `projection-board-${n}`) { mesh.visibility = next; mesh.setEnabled(next > 0); }
  });
}

// The thumbstick's: it walks him, and flies the ship from its cockpit, and the small one.
function steered(s, base) {
  const flying = () => !!s.cockpit?.on || !!s.small?.away;
  let pace = 1;
  return { node: base.node,
    get ahead() { return flying() ? undefined : base.ahead; },
    ready: (...at) => base.ready(...at),
    goTo(point) {
      const p = s.player.position;
      s.small?.look(false);
      if (s.beam?.waits) return undefined; // (a push from before he was beamed)
      if (['lifting', 'docking'].includes(s.small?.state) || s.rides?.busy) return undefined;
      return flying() ? s.flight.steer({ x: point.x - p.x, z: point.z - p.z }, pace) : base.goTo(point);
    },
    stop: () => (flying() ? s.flight.stop() : s.beam?.walking ? undefined : base.stop()),
    pace(k) { pace = k; if (!flying() && !s.beam?.waits) base.pace(k); },
    jetpack: on => (flying() ? undefined : base.jetpack(on)) };
}

// The landing site: the kit's own player, camera, controls and building, on this station's floors.
function board(world, s, station) {
  const V = TUNING.view, { boards, floors } = s, start = floors.toUnits(station.start);
  const game = gameOn(world.game, boards, K, () => { s.screens?.changed(); s.overhead?.stale(); });
  const all = boards.list, far = (key, pick) => pick(...all.map(b => b[key]));
  const camera = { alpha: V.alpha, beta: V.beta, distance: V.distance / K, closest: V.near / K, farthest: V.far / K, flying: V.far / K };
  const first = gesture => !s.ready || [s.cockpit, s.small, s.garage, s.bin, s.placing].some(part => part?.gesture(gesture));
  ({ s: s.site, follow: s.follow } = createSite({ ...world, game }, { ground: () => {}, root: s.root, docked: false, start, camera,
    mover: base => steered(s, base), jeepHen: false, vehicleRoom: (...at) => s.rides?.room(...at) ?? true,
    site: { ids: ['ship'], bounds: { minX: far('x0', Math.min), maxX: far('x1', Math.max), minZ: far('z0', Math.min), maxZ: far('z1', Math.max) },
      unparked: TUNING.unparked },
    placed: { barn: { seeds: true }, pen: {}, school: {}, military: {} }, blockers: () => floors.blockers, firstGesture: first }));
  const { player, walker } = s.site;
  s.site.ship.bay.set(false, true); // (the site's own small ship is out of sight, and so are the circles of its slots)
  s.site.cargo.refresh();
  Object.assign(s.follow.camera, { fov: V.fov, maxZ: V.sees / K });
  s.player = player;
  s.walker = walker;
  s.stick = s.site.stick;
  floors.follow(player, () => s.rides.driving || s.rides.busy);
  player.position.y = start.y;
  player.rotation.y = -Math.PI / 2; // (at the capsule stand, facing the big screen)
  if (player.explorer) player.explorer.state.greeted = true; // (no wave: the station is what there is to see)
  // Up on his jetpack he may go out past an edge as long as his pointer is over a floor, so it reaches every corner.
  walker.over = (x, z) => { const a = s.site.pointerAhead(); return !!floors.at('upper', x + a.x, z + a.z); };
  // (a tap on a floor walks him nowhere, as on the big ship; on the small ship he gets in)
  s.site.groundTap = ({ point }) => !game.save.hands && !!point && (s.rides.driving || s.small.tap(point), true);
  s.gesture = gesture => first(gesture) || s.site.actions.handle(gesture);
  onBoards(world, s, game);
  onScreens(world.scene, s, game, station);
  onStock(world, s, game);
}

function build(world, s, station, planet) {
  const { scene } = world, painter = createPainter(scene);
  s.station = station;
  s.floors = createFloors(station, K, () => !!s.site?.walker.lofty);
  s.boards = createBoards(station.boards, K);
  s.metres.position.y = -s.floors.base / K;
  s.root.position.y = s.floors.base;
  const middle = planet.middle.map((v, i) => v + TUNING.planet['xyz'[i]]);
  s.planet.position.set(...middle);
  s.flight = createFlight({ planet: { land: s.land, clouds: s.clouds }, middle, turned: [s.stars], nose: -1 },
    TUNING);
  board(world, s, station);
  s.cabin = createCabin(scene, s, K);
  s.cockpit = createCockpit(scene, s, K, () => world.game.sound?.drum?.(true, 0.3));
  s.small = createSmallShip(scene, s, K, station, () => world.game.sound?.drum?.(true, 0.3));
  s.zoom = createZoom(scene, s, K, station);
  s.site.seeksHim = true; // (seen from far off he is not to be lost behind the tower, kit/view-arm.js)
  s.site.steady = (push, now) => { s.beam.pushed(push); return s.zoom.axes(push, s.cabin.axes(push, now)); };
  s.beam = createBeam(scene, s, K, station, () => {
    s.level = s.floors.levelOf(s.player.position.y);
    s.garage.go(s.level); // (its orb and the small ship go with him)
  });
  painter.paint('lit').backFaceCulling = false; // (thin panels show from both sides)
  s.queue = [
    ...station.parts.map(part => () => {
      const mesh = painter.mesh(part, s.small.holder(part.name) ?? s.garage.holder(part.name) ?? s.ship);
      if (part.name === 'engine') s.cockpit.engine.add(mesh, part);
      s.garage.fit(mesh);
      mesh.isPickable = mesh.isGround = part.kind === 'lit' || part.name.startsWith('projection'); // (what a tap can land on: not glass, lamps or beams)
      s.pieces.push(mesh);
    }),
    ...planet.parts.filter(part => !part.name.startsWith('beam-')).map(part => () => painter.mesh(part, part.name.startsWith('cloud') ? s.clouds : s.land)),
  ];
}

function play(world, load) {
  const { scene } = world, node = name => new BABYLON.TransformNode(name, scene);
  const s = { metres: node('station-metres'), fleet: node('station-fleet'), ship: node('station-ship'), planet: node('station-planet'),
    root: node('station-site'),
    land: node('station-land'), clouds: node('station-clouds'),
    queue: null, ready: false, gone: false, level: 'upper', pieces: [] };
  s.metres.scaling.setAll(1 / K);
  s.stars = addStars(scene, TUNING);
  for (const part of [s.fleet, s.planet, s.stars]) part.parent = s.metres;
  for (const part of [s.ship, s.root]) part.parent = s.fleet; // (left behind when the small one flies)
  s.root.scaling.setAll(K); // (what stands on it is in the site's units)
  for (const part of [s.land, s.clouds]) part.parent = s.planet;
  for (const part of [s.ship, s.planet, s.root]) part.setEnabled(false); // (till all of it is there)
  addLight(scene);
  s.waiting = scene.activeCamera = new BABYLON.ArcRotateCamera('station-wait', 0, 1, 100, new BABYLON.Vector3(0, 0, 0), scene);
  s.loading = Promise.all([load(STATION), load(PLANET)]).then(files => {
    if (!s.gone) build(world, s, ...files.map(readPack));
    return true;
  }).catch(error => { s.error = String(error.message ?? error); return false; });
  s.update = dtMs => {
    if (s.queue?.length) {
      for (const make of s.queue.splice(0, TUNING.perFrame)) make();
      if (s.queue.length) return;
      for (const part of [s.ship, s.planet, s.root]) part.setEnabled(true);
      s.ready = true;
      scene.activeCamera = s.follow.camera;
    }
    if (!s.ready) return;
    s.underfoot();
    s.rides.before();
    updateSite(s.site, s.follow, dtMs);
    s.rides.after(dtMs);
    if (!s.site.seated && !s.rides.driving) bringBack(s, dtMs);
    s.flight.update(dtMs);
    s.beam.update(dtMs);
    s.lines.update(dtMs);
    s.pause.update(dtMs);
    showBoards(s, dtMs);
    s.cockpit.update(dtMs);
    s.cabin.update(dtMs);
    s.grab.update(dtMs);
    s.small.update(dtMs);
    s.zoom.update(dtMs);
    s.garage.update(dtMs, scene.activeCamera.position);
    s.screens.update(dtMs);
    s.favorites.update(dtMs);
    s.placing.update(dtMs);
    s.bin.update();
  };
  return s;
}

// load(url): gives a file's bytes (tests give their own).
export const makeStation = (load = loadBytes) => {
  let s = null;
  return {
    enter(world) { s = play(world, load); },
    update(dtMs) { s?.update(dtMs); },
    exit() { if (s) s.gone = true; s = null; },
    get ready() { return !!s?.ready; },
    get parts() { return s; },
  };
};

export default { make: () => makeStation() };
