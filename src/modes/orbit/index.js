// The orbit view (S495): the big ship over a low-poly planet, and the player on board (S534, aboard.js), a landing site like the
// station and the farm (kit/site/site.js, S592): the site is in the kit's units, and all in metres hangs from s.metres, which makes it
// big. The ship stays still and the planet turns under it, its clouds a little faster, so it flies round; adrift, only just to be
// seen. Sat in the captain's chair, the thumbstick flies it (S535, kit/world-flight.js). Soft white beams stand where you can go (S499). The
// engines glow (S520). He walks with the site's thumbstick, a tap or a drag, and jets with its pad. A capsule
// on the pod in the left room opens the projector's board with what it holds (S705, pod.js, garage.js); the farm yard, cut out of chicken
// planet by tools/blender/cut-farm.py (S523), always at life size (S590, land.js), shows on it only when asked (showLand: its orb will,
// later), and the hand on the grid's corner resizes that square (S528,
// grid.js); a long press on the hand turns it purple and sends him down on the land as a hologram (S545, S568, hologram.js). Ship
// and planet are the owner's Blender file, packed by tools/blender/export-orbit.py; they come in while the stars are up, a few parts
// a frame.
import { loadBytes } from '../../core/assets.js';
import { createPainter, readPack } from '../../kit/packed.js';
import { createPlaceCard } from '../../kit/controls/place-card.js';
import { createSite, updateSite } from '../../kit/site/site.js';
import { createZombies } from '../../kit/site/zombies.js';
import { createFarmyard } from '../../kit/site/farmyard.js';
import { createTurf } from '../../kit/site/turf.js';
import { changeLook } from '../../kit/site/taps.js';
import { K, baseOf, createAboard, createDecks, standPod } from './aboard.js';
import { createDoor } from './door.js';
import { createFlight } from '../../kit/world-flight.js';
import { createGarage } from './garage.js';
import { createGrid, createTable } from './grid.js';
import { createHologram } from './hologram.js';
import { createShuttle } from './shuttle.js';
import { createLand } from './land.js';
import { createPod } from './pod.js';
import { createTvMenu } from './tv-menu.js';
import { createProjector } from './projector.js';
import { addAir, addLight, addStars } from './sky.js';
import { createView } from './view.js';
import { TUNING } from './tuning.js';
import { toolOf } from '../../kit/controls/areas.js';

const SHIP = 'assets/orbit/ship.bin', PLANET = 'assets/orbit/planet.bin', FARM = 'assets/orbit/farm.bin';

const named = part => part.name.startsWith('name-'); // (the names of the grid's squares)

// A tap finds the ship's own walls and floors (not its see-through parts and lights): the site's ground, to walk on.
const solid = mesh => { mesh.isPickable = mesh.isGround = mesh.material.name === 'packed-lit'; return mesh; };

// Metres to the site's units and back, with the ship's lowest floor at the site's 0.
function scaleTo(s, base) {
  s.metres.position.y = -base / K;
  s.board.position.set(0, base, 0);
  s.board.scaling.setAll(K);
  s.toWorld = p => ({ x: p.x / K, y: (p.y - base) / K, z: p.z / K });
  s.toMetres = p => ({ x: p.x * K, y: base + p.y * K, z: p.z * K });
}

// Makes the files' parts, a few each call; nothing shows until all of it is there.
function builder(scene, s, world) {
  const { ship, planet, painter, projector, farm } = s, queue = [];
  let air = null;
  const jobs = {
    ship: part => {
      if (part.name === 'shuttle') return null; // (the small ship is drawn from its own file, kit/shuttle-model.js, S606)
      return projector.holds(part.name) ? projector.add(painter.mesh(part, ship)) : solid(painter.mesh(part, ship));
    },
    planet: part => painter.mesh(part, part.name.startsWith('cloud') ? planet.clouds : planet.land),
    // (only the white lights of the places there are to go to, S578)
    shown: part => !part.name.startsWith('beam-') || !!TUNING.sites[part.name.slice(5)],
  };
  return {
    start(shipPack, planetPack, farmPack) {
      scaleTo(s, baseOf(shipPack.decks));
      projector.set(shipPack);
      for (const node of [planet.land, planet.clouds]) node.position.set(...planetPack.middle);
      const eye = { get globalPosition() { return scene.activeCamera.globalPosition; } }; // (the air is seen from the camera in use)
      air = addAir(scene, planetPack.middle, planetPack.radius, eye, ([x, y, z]) => s.toWorld({ x, y, z }), K);
      if (air) air.parent = s.metres;
      air?.setEnabled(false);
      queue.push(...shipPack.parts.filter(part => !named(part)).map(part => () => jobs.ship(part)), ...farmPack.parts.map(part => () => s.land.add(part)),
        ...planetPack.parts.filter(jobs.shown).map(part => () => jobs.planet(part)));
      farm.position.set(...farmPack.middle);
      const table = createTable(scene, farmPack.middle[1], { parent: s.metres, toMetres: s.toMetres });
      s.land = createLand(scene, farm, farmPack, table, () => !!s.grid?.locked, s.toWorld);
      const moded = mode => (mode === 'hologram' ? s.hologram.start() : s.hologram.stop()); // (the hand's purple mode, S568)
      const sized = (...box) => { s.land.open(...box); s.turf?.refresh(); };
      s.grid = createGrid(scene, projector.parts.floor, shipPack, shipPack.parts.filter(named), table, sized, moded);
      s.grid.pans = () => s.landShown;
      // (he stands on the ground there: the farm's land, S571, or the capsule's grass, S707)
      const underfoot = (x, z) => (s.landShown ? s.land.groundAt(x, z) : grassUnder(s, x, z));
      s.decks = shipPack.decks;
      s.flight = createFlight({ planet, middle: planetPack.middle, turned: [s.stars] }, TUNING);
      standPod(shipPack.decks, shipPack.pod);
      board(world, s, createDecks(shipPack, { projector, grid: s.grid, underfoot,
        building: () => !!s.site?.building?.() && !s.site.jeepKit?.driving }));
      capsulePod(world, s, shipPack);
      s.sites = planetPack.sites;
      s.shuttle = createShuttle(scene, shipPack, { fleet: s.fleet, flight: s.flight, aboard: s.aboard, metres: s.metres });
      s.shuttle.node.setEnabled(false);
      s.arrive();
      s.painter.paint('lit').backFaceCulling = false; // (the ship's thin panels show from both sides)
    },
    step() {
      if (!queue.length) return false;
      for (const make of queue.splice(0, TUNING.perFrame)) make();
      const hidden = [ship, s.board, planet.land, planet.clouds, air, s.aboard.player, s.shuttle.node, s.pod.node, ...s.doors.map(d => d.node)];
      if (!queue.length) for (const node of hidden) node?.setEnabled(true);
      return queue.length === 0;
    },
  };
}

// The site on board (S592): its floors are the ship's decks, with no small ship or dock of the site's own; its camera looks from where the
// orbit's always did; its thumbstick flies the ship from the captain's chair (S535) and the small ship (S589); a tap on the ground is
// the ship's first (the chair, the small ship, the ladder).
function board(world, s, decks) {
  const { scene } = world;
  const V = TUNING.view, flying = () => s.aboard.seated || ['lifting', 'flying', 'docking'].includes(s.shuttle?.state);
  let pace = 1;
  const mover = base => ({
    node: base.node,
    get ahead() { return flying() ? undefined : base.ahead; },
    ready: (x, y) => s.ready && base.ready() && (x === undefined || !s.grid.holds(x, y)), // (a finger on the grid's hand is the hand's)
    goTo(point) {
      if (['lifting', 'docking'].includes(s.shuttle?.state)) return undefined;
      const p = s.aboard.player.position;
      if (flying()) return s.flight.steer({ x: point.x - p.x, z: point.z - p.z }, pace); // (the small ship flies as the big one, S589)
      if (s.site.walker.climbing) return s.aboard.steer(point);
      decks.ladder.catches = true;
      return base.goTo(point);
    },
    stop: () => (flying() ? s.flight.stop() : base.stop()),
    pace: k => { pace = k; if (!flying()) base.pace(k); },
    jetpack: on => (flying() ? undefined : base.jetpack(on)),
  });
  const camera = { alpha: V.alpha, beta: V.beta, distance: V.distance / K, closest: V.near / K, farthest: V.far / K, flying: V.far / K };
  ({ s: s.site, follow: s.follow } = createSite(world, { ground: () => {}, root: s.board,
    site: { ids: ['ship'], bounds: TUNING.site, parking: TUNING.parking, unparked: TUNING.unparked },
    placed: { barn: { seeds: true }, pen: {}, school: {}, military: {} },
    vehicleRoom: (...at) => s.garage?.room(...at) ?? true,
    docked: false, blockers: () => decks.blockers, start: decks.start, camera, firstGesture: g => s.first(g), mover }));
  Object.assign(s.follow.camera, { fov: V.fov, maxZ: V.sees / K });
  s.floors = decks;
  // Up on his jetpack he may go out past an edge of the board as long as his pointer is on it, so it reaches every corner.
  s.site.walker.over = (x, z) => { const a = s.site.pointerAhead(); return decks.floorOut(x + a.x, z + a.z); };
  s.site.ladders.push(decks.ladder);
  s.site.heightAt = decks.heightAt; // (what stands on the lower rooms' floors: crates, vehicles, chickens)
  s.site.standing.sources.push(() => s.site.cargo.nodes());
  s.aboard = createAboard(decks, s.site);
  s.aboard.player.setEnabled(false); // (till the ship is all there)
  s.hologram = createHologram({ aboard: s.aboard, land: s.land });
  s.site.groundTap = ({ point }) => !world.game.save.hands && !!point && (s.tapAt(s.toMetres(point)), true);
  s.doors = createDoors(scene, decks, s.board);
  s.site.actions.on('door', { tap: ({ node }) => onFoot(s) && throughDoor(s, world.game, s.doors.find(door => door.node === node)) });
  s.look = () => changeLook(s.site, world.game);
}

const grassUnder = (s, x, z) => {
  const top = s.turf?.top(x / K, z / K) ?? null;
  return top === null ? null : s.toMetres({ x: 0, y: top, z: 0 }).y;
};

// The pod and what stands on the board while a capsule is on it (S705). A chicken let walk about stays on the side it is on, the ship's or
// the board's, with a floor under it (G34).
function capsulePod(world, s, { pod, edge }) {
  const { site, grid, projector } = s, [at, origin] = [pod, edge].map(([x, y, z]) => s.toWorld({ x, y, z }));
  const size = grid.cell / K / 2; // (the land's squares: four to each of the board's)
  s.turf = site.turf = createTurf(world.scene, site, { origin: { x: origin.x, z: origin.z - grid.border / K }, size, y: origin.y,
    squares: () => ({ across: grid.size.across * 2, deep: grid.size.deep * 2 }), parent: s.board });
  site.standing.sources.push(() => site.fences.nodes());
  s.garage = createGarage(site, { projector, decks: s.floors, turf: s.turf });
  grid.needs = () => s.garage.needs(origin, grid.cell / K);
  s.pod = site.pod = createPod(world.scene, { site, projector, grid, garage: s.garage, turf: s.turf, origin, at, time: () => s.time,
    parent: s.board }, world.game);
  s.pod.node.setEnabled(false);
  s.tvMenu = createTvMenu(world.scene, { save: world.game.save, station: site.station, pod: s.pod, parent: s.board, at });
  site.actions.on('tv-screen', { tap: ({ point }) => s.tvMenu.tap(point) });
  world.cleanup?.(() => s.tvMenu?.dispose?.());
  site.dropAt = s.pod.dropAt;
  s.farmyard = site.farmyard = createFarmyard(world.scene, site, world.game);
  site.addOns.push(s.farmyard);
  s.zombies = site.zombies = createZombies(world.scene, site);
  site.addOns.push(s.zombies);
  site.standing.sources.push(() => site.placed.nodes(), () => site.storages.nodes(), () => s.farmyard.fields.nodes());
  const out = ({ x, z }) => s.floors.outside(x, z);
  site.keepOnBoard = s.floors.keep;
  site.edge = s.floors.landEdge;
  site.onBoard = (x, z) => out({ x, z });
  site.hasFloor = pt => !out(pt) || s.floors.floorOut(pt.x, pt.z);
  site.stays = (from, to) => out(from) === out(to)
    && (out(to) ? s.floors.floorOut(to.x, to.z) : !!s.floors.heightAt(to.x, to.z));
  site.actions.on('capsule', { tap: ({ node }) => site.feel.shake(node),
    hold: ({ node, gesture }) => site.force.begin({ kind: 'capsule', node }, gesture) });
}

// Its doors (S617, S326, S386), each with its foot on the deck, hidden till the ship is all there.
function createDoors(scene, decks, parent = null) {
  return TUNING.doors.map(door => {
    const at = decks.toWorld(door.at), inward = -Math.sin(door.turn) * 20;
    const made = createDoor(scene, { ...at, y: decks.heightAt(at.x + inward, at.z), turn: door.turn }, door);
    made.node.parent = parent;
    made.node.setEnabled(false);
    return made;
  });
}

// He walks over, it opens, and he goes: down to a planet in the small ship, or to the controls or the update (main.js visit).
function throughDoor(s, game, door) {
  const { level } = door.node, planet = Object.values(TUNING.sites).some(site => site.place === level);
  const go = () => (planet ? game?.travel?.down?.(level) : game?.visit?.(level));
  return s.aboard.walkTo(s.toMetres(door.spot), () => door.open(go));
}

// The engines glow, breathing, brighter the harder it flies.
function glowEngines(s) {
  const { slow, fast, deep, flicker, rest } = TUNING.engines;
  const k = (1 - deep - flicker + deep * Math.sin(s.time / slow * 2 * Math.PI) + flicker * Math.sin(s.time / fast * 2 * Math.PI))
    * (rest + (1 - rest) * s.flight.power);
  s.painter.paint('add').emissiveColor = new BABYLON.Color3(k, k, k);
}

// He walks the decks: not flying the small ship, nor down on the land as a hologram.
const onFoot = s => s.ready && s.shuttle.state === 'parked' && !s.hologram.on;

// A tap aboard (point: where, in metres): on the captain's chair he sits in it; anywhere else he goes there.
function tapAboard(s, point) {
  if (!s.ready) return;
  if (!s.hologram.on && s.shuttle.tap(point)) return; // (S581, S587: a tap on the small ship or its helipad)
  if (s.shuttle.state !== 'parked') return;
  const g = s.grid, edge = g?.edge;
  if (g && edge && !s.hologram.on) {
    const half = g.size.across * g.cell / 2, onLeftBorder = point.x >= edge[0] - half - g.border * 1.4 && point.x <= edge[0] - half + 0.2;
    const row = Math.floor((edge[2] - g.border - point.z) / g.cell);
    if (onLeftBorder && (row === 6 || row === 7)) {
      const pick = row === 6 ? 'dig' : 'fence', cur = toolOf(s.site.save);
      if (cur === pick) s.site.hands?.pick?.('main', 'scanner');
      else s.site.hands?.build?.(pick);
      return;
    }
  }
  if (s.hologram.on && point.z > TUNING.aboard.front) return; // (down on the land, he goes only where the land is, S545)
  const b = TUNING.bed; // (S617: a tap on the bed on the bridge, and he goes over and changes his look)
  if (!s.hologram.on && ['x', 'y', 'z'].every(k => point[k] > b[k][0] && point[k] < b[k][1])) return void s.aboard.walkTo(b.stand, () => s.look());
  const c = s.decks.chair, near = 0.12;
  const chair = point.x > c.x0 - near && point.x < c.x1 + near && point.z > c.z0 - near && point.z < c.z1 + near && point.y > c.y0 - near;
  if (chair && !s.aboard.seated) s.aboard.sit();
  else if (s.aboard.seated) s.aboard.walkTo(s.aboard.place()); // (tap gets him out of the chair without floor-tap walking)
}

function play(world, load) {
  const { scene, game } = world;
  const node = name => { const n = new BABYLON.TransformNode(name, scene); n.setEnabled(false); return n; };
  const s = { ship: node('orbit-ship'), farm: node('orbit-farm'), planet: { land: node('orbit-land'), clouds: node('orbit-clouds') },
    painter: createPainter(scene), time: 0, ready: false, gone: false, fleet: new BABYLON.TransformNode('orbit-fleet', scene),
    board: node('orbit-board'), metres: new BABYLON.TransformNode('orbit-metres', scene) };
  s.metres.scaling.setAll(1 / K); // (what is in metres, at the site's size)
  for (const part of [s.fleet, s.planet.land, s.planet.clouds]) part.parent = s.metres;
  s.ship.parent = s.fleet; // (the big ship and all on it: left behind with the planet while the small ship flies, S580)
  s.farm.parent = s.fleet;
  s.board.parent = s.fleet;
  // Back up from a planet (S585): the big ship is over its white light, and he stands by the small ship on the helipad.
  s.arrive = () => {
    if (world.args?.from !== 'farm') return;
    const [name] = Object.entries(TUNING.sites).find(([, site]) => site.place === 'farm') ?? [];
    if (s.sites?.[name]) s.flight.bring(s.sites[name]);
    s.aboard.put(s.shuttle.spot());
    game?.keep?.(); // (the trip is over: S585)
  };
  const [lightName, light] = Object.entries(TUNING.sites)[0];
  s.descent = createPlaceCard(world.ui, light, () => game?.travel?.down?.(light.place)); // (the way down, S580, S584)
  s.overLight = () => !!s.sites?.[lightName] && s.flight.over(s.sites[lightName]) < TUNING.shuttle.light;
  s.view = createView(scene, p => s.toWorld?.(p) ?? p, K);
  s.projector = createProjector(scene, s.ship);
  s.landShown = false;
  s.showLand = on => { s.landShown = on; s.projector.show(on ? s.farm : null); };
  addLight(scene);
  s.stars = addStars(scene);
  s.stars.parent = s.metres;
  const parts = builder(scene, s, world);
  s.loading = Promise.all([load(SHIP), load(PLANET), load(FARM)]).then(files => {
    if (!s.gone) parts.start(...files.map(readPack));
    return true;
  }).catch(error => { s.error = String(error.message ?? error); return false; });

  s.tapAt = point => tapAboard(s, point);
  // The ship's own gestures come before the site's: the grid's hand, and the land on the board.
  const sizing = gesture => {
    if (!s.grid?.handle(gesture)) return false;
    if (gesture.type === 'dragEnd') { // (far enough back to keep the hand in sight)
      s.pod.sized();
      const goal = s.view.fit(s.grid.size) / K;
      if (goal > s.follow.distance) s.follow.back(goal);
    }
    return true;
  };
  s.first = gesture => s.ready && (sizing(gesture) || (s.landShown && s.land.handle(gesture)));
  s.gesture = gesture => s.first(gesture) || (s.ready && s.site.actions.handle(gesture));

  s.update = dtMs => {
    if (parts.step()) s.ready = true;
    if (!s.ready) return s.view.update(dtMs);
    s.time += dtMs;
    s.flight.update(dtMs);
    glowEngines(s);
    s.projector.update(dtMs);
    s.tvMenu?.update?.();
    s.garage.before();
    updateSite(s.site, s.follow, dtMs);
    s.garage.after(dtMs);
    s.pod.update(dtMs);
    s.aboard.update(dtMs);
    s.shuttle.update(dtMs);
    s.doors.forEach(door => door.update(dtMs));
    const away = ['flying', 'docking'].includes(s.shuttle.state);
    if (away !== !!s.following) { s.following = away; s.view.follow(away ? () => s.shuttle.place() : null); }
    s.descent.show(s.shuttle.state === 'flying' && s.overLight());
    s.hologram.update();
    if (s.grid.mode === 'hologram' && !s.hologram.on) s.grid.to('free'); // (he fell off, or was put home: as a tap would)
    s.view.flying(s.aboard.seated);
    scene.activeCamera = flies(s) ? s.view.camera : s.follow.camera; // (on foot, the site's camera)
    s.view.update(dtMs);
    s.grid.update(dtMs);
    s.land.update(dtMs);
    return undefined;
  };
  return s;
}

// Flying the big ship from its chair, or the small one: the orbit's own view looks on.
const flies = s => !!(s.aboard?.seated || s.following);

// load(url): gives a file's bytes (tests give their own).
export const makeOrbit = (load = loadBytes) => {
  let s = null;
  return {
    enter(world) { s = play(world, load); },
    update(dtMs) { s?.update(dtMs); },
    exit() { if (s) s.gone = true; s = null; },
    get ready() { return !!s?.ready; },
    get parts() { return s; },
  };
};

export default { make: () => makeOrbit() };
