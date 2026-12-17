// The orbit view (S495): the big ship over a low-poly planet, and the player on board (S534, aboard.js). The ship stays still and the
// planet turns under it, its clouds a little faster, so it flies round; adrift, only just to be seen. Sat in the captain's chair, the
// thumbstick flies it (S535, flight.js). Soft white beams stand where you can go (S499). The engines glow (S520). He walks with the
// thumbstick, a tap or a drag, and jets with his pad; a pinch comes nearer. A tap on the screen in the left room opens or shuts the
// projector (S521, S524), which shows the farm yard, cut out of chicken planet by tools/blender/cut-farm.py (S523), always at life size
// (S590, land.js), and the hand on the grid's corner resizes that square (S528, grid.js);
// a long press on the hand turns it purple and sends him down on the land as a
// hologram (S545, S568, hologram.js). Ship and planet are the owner's Blender file, packed by tools/blender/export-orbit.py;
// they come in while the stars are up, a few parts a frame.
import { loadBytes } from '../../core/assets.js';
import { createPainter, readPack } from '../../kit/packed.js';
import { attachGestures } from '../../kit/controls/gestures.js';
import { createActions, scenePicker } from '../../kit/controls/actions.js';
import { addTouch } from '../../kit/controls/touch.js';
import { areaOf, opacityOf } from '../../kit/controls/areas.js';
import { attachPads } from '../../kit/controls/pads.js';
import { createPlaceCard } from '../../kit/controls/place-card.js';
import { TUNING as STICK, attachKeys, attachStick, createStick } from '../../kit/controls/stick.js';
import { jacketColor } from '../../kit/site/taps.js';
import { createAboard } from './aboard.js';
import { createFlight } from './flight.js';
import { createGrid, createTable } from './grid.js';
import { createHologram } from './hologram.js';
import { createShuttle } from './shuttle.js';
import { createLand } from './land.js';
import { createProjector } from './projector.js';
import { addAir, addLight, addStars } from './sky.js';
import { createView } from './view.js';
import { TUNING } from './tuning.js';

const SHIP = 'assets/orbit/ship.bin', PLANET = 'assets/orbit/planet.bin', FARM = 'assets/orbit/farm.bin';

const named = part => part.name.startsWith('name-'); // (the names of the grid's squares)

// A tap finds the ship's own walls and floors (not its see-through parts and lights).
const solid = mesh => { mesh.isPickable = mesh.material.name === 'packed-lit'; return mesh; };

// Makes the files' parts, a few each call; nothing shows until all of it is there.
function builder(scene, s, game) {
  const { ship, planet, painter, projector, farm } = s, queue = [];
  let air = null;
  const jobs = {
    ship: part => {
      if (part.name === 'shuttle') return solid(painter.mesh(part, s.shuttle.inner));
      return projector.holds(part.name) ? projector.add(painter.mesh(part, ship)) : solid(painter.mesh(part, ship));
    },
    planet: part => painter.mesh(part, part.name.startsWith('cloud') ? planet.clouds : planet.land),
    // (only the white lights of the places there are to go to, S578)
    shown: part => !part.name.startsWith('beam-') || !!TUNING.sites[part.name.slice(5)],
  };
  return {
    start(shipPack, planetPack, farmPack) {
      projector.set(shipPack);
      for (const node of [planet.land, planet.clouds]) node.position.set(...planetPack.middle);
      air = addAir(scene, planetPack.middle, planetPack.radius, s.view.camera);
      air?.setEnabled(false);
      queue.push(...shipPack.parts.filter(part => !named(part)).map(part => () => jobs.ship(part)), ...farmPack.parts.map(part => () => s.land.add(part)),
        ...planetPack.parts.filter(jobs.shown).map(part => () => jobs.planet(part)));
      farm.position.set(...farmPack.middle);
      const table = createTable(scene, farmPack.middle[1]);
      s.land = createLand(scene, farm, farmPack, table, () => !!s.grid?.locked);
      const moded = mode => (mode === 'hologram' ? s.hologram.start() : s.hologram.stop()); // (the hand's purple mode, S568)
      s.grid = createGrid(scene, projector.parts.floor, shipPack, shipPack.parts.filter(named), table, s.land.open, moded);
      projector.show(farm);
      const underfoot = (x, z) => s.land.groundAt(x, z); // (he stands on the land's ground at every size, S571)
      s.aboard = createAboard(scene, shipPack, { projector, grid: s.grid, jacket: jacketColor(game.lists, game.save), underfoot });
      s.hologram = createHologram({ aboard: s.aboard, land: s.land });
      s.aboard.root.setEnabled(false);
      s.sites = planetPack.sites;
      s.decks = shipPack.decks;
      s.flight = createFlight({ planet, middle: planetPack.middle, turned: [s.stars] });
      s.aboard.root.parent = s.fleet;
      s.shuttle = createShuttle(scene, shipPack, { fleet: s.fleet, flight: s.flight, aboard: s.aboard });
      s.shuttle.node.setEnabled(false);
      s.arrive();
      s.painter.paint('lit').backFaceCulling = false; // (the ship's thin panels show from both sides)
    },
    step() {
      if (!queue.length) return false;
      for (const make of queue.splice(0, TUNING.perFrame)) make();
      if (!queue.length) for (const node of [ship, planet.land, planet.clouds, air, s.aboard.root, s.shuttle.node]) node?.setEnabled(true);
      return queue.length === 0;
    },
  };
}

// His thumbstick (W A S D on a PC) and the jetpack's pad (Space), where the player put them.
function addControls({ canvas, ui, cleanup, game }, s, scene) {
  const walker = () => s.aboard.walker, area = name => () => areaOf(game.save, name);
  // (sat in the captain's chair, the stick flies the ship: S535)
  const flying = () => s.aboard.seated || ['lifting', 'flying', 'docking'].includes(s.shuttle?.state), p = () => s.aboard.player.position;
  let pace = 1;
  const mover = { get node() { return s.aboard.player; },
    goTo: point => {
      const way = { x: point.x - p().x, z: point.z - p().z };
      if (['lifting', 'docking'].includes(s.shuttle?.state)) return undefined;
      return flying() ? s.flight.steer(way, pace) : s.aboard.steer(point); // (the small ship flies as the big one, S589)
    },
    stop: () => (flying() ? s.flight.stop() : walker().stop()),
    pace: k => { pace = k; if (!flying()) walker().pace(k); }, jetpack: () => undefined };
  // (a finger on the grid's hand is the hand's, also where the stick answers)
  const onFoot = (x, y) => s.ready && (x === undefined || !s.grid.holds(x, y));
  s.stick = createStick(mover, { view: () => s.view.axes(), onFoot, canFly: () => false });
  s.jet = on => s.ready && walker().jetpack(on);
  if (!canvas?.getBoundingClientRect || !ui) return;
  const stick = attachStick(canvas, ui, s.stick, STICK, { area: area('left'), rest: () => opacityOf(game.save, 'left') });
  const pads = attachPads(canvas, ui, [{ name: 'jet', icon: '🔥', area: area('jet'), alpha: () => opacityOf(game.save, 'jet'),
    down: () => s.jet(true), up: () => s.jet(false), lit: () => !!s.aboard?.walker.jetting,
    shown: () => s.ready && !s.aboard.seated && s.shuttle.state === 'parked' }]);
  s.refresh = () => { stick.refresh(); pads.update(); };
  cleanup(stick);
  cleanup(() => pads.dispose());
  cleanup(attachKeys(globalThis.window, s.stick, STICK, { boost: null }));
}

// The engines glow, breathing, brighter the harder it flies.
function glowEngines(s) {
  const { slow, fast, deep, flicker, rest } = TUNING.engines;
  const k = (1 - deep - flicker + deep * Math.sin(s.time / slow * 2 * Math.PI) + flicker * Math.sin(s.time / fast * 2 * Math.PI))
    * (rest + (1 - rest) * s.flight.power);
  s.painter.paint('add').emissiveColor = new BABYLON.Color3(k, k, k);
}

// A tap aboard (point: where, in metres): on the captain's chair he sits in it; anywhere else he goes there.
function tapAboard(s, point) {
  if (!s.ready) return;
  if (!s.hologram.on && s.shuttle.tap(point)) return; // (S581, S587: a tap on the small ship or its helipad)
  if (s.shuttle.state !== 'parked') return;
  if (s.hologram.on && point.z > TUNING.aboard.front) return; // (down on the land, he goes only where the land is, S545)
  const c = s.decks.chair, near = 0.12;
  const chair = point.x > c.x0 - near && point.x < c.x1 + near && point.z > c.z0 - near && point.z < c.z1 + near && point.y > c.y0 - near;
  if (chair && !s.aboard.seated) s.aboard.sit();
  else if (!chair) s.aboard.walkTo(point);
}

function play(world, load) {
  const { scene, canvas, cleanup, game } = world;
  const node = name => { const n = new BABYLON.TransformNode(name, scene); n.setEnabled(false); return n; };
  const s = { ship: node('orbit-ship'), farm: node('orbit-farm'), planet: { land: node('orbit-land'), clouds: node('orbit-clouds') },
    painter: createPainter(scene), time: 0, ready: false, gone: false, fleet: new BABYLON.TransformNode('orbit-fleet', scene) };
  s.ship.parent = s.fleet; // (the big ship and all on it: left behind with the planet while the small ship flies, S580)
  s.farm.parent = s.fleet;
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
  s.view = createView(scene, () => s.aboard?.place());
  s.projector = createProjector(scene, s.ship);
  addLight(scene);
  s.stars = addStars(scene);
  const parts = builder(scene, s, game);
  s.loading = Promise.all([load(SHIP), load(PLANET), load(FARM)]).then(files => {
    if (!s.gone) parts.start(...files.map(readPack));
    return true;
  }).catch(error => { s.error = String(error.message ?? error); return false; });

  s.actions = createActions(scenePicker(scene));
  s.signals = { projector: () => undefined }; // (it shows its touch by starting to move)
  const touch = addTouch(s.actions, s.signals);
  s.actions.on('projector', { tap: () => s.projector.toggle() });
  s.tapAt = point => tapAboard(s, point);
  s.actions.on('ground', { tap: ({ point }) => s.tapAt(point) });
  const follow = ({ point }) => { if (s.ready && !s.aboard.seated && point) s.aboard.follow(point); }; // (as in the station, S543)
  s.actions.on('ground', { dragStart: follow, drag: follow, hold: follow, holdMove: follow });
  addControls(world, s, scene);
  const sizing = gesture => {
    if (!s.grid?.handle(gesture)) return false;
    if (gesture.type === 'dragEnd') s.view.fit(s.grid.size);
    return true;
  };
  s.gesture = gesture => sizing(gesture) || s.land?.handle(gesture) || s.view.handle(gesture) || s.actions.handle(gesture);
  if (canvas?.getBoundingClientRect) cleanup(attachGestures(canvas, s.gesture, { area: () => areaOf(game.save, 'zoom') }));

  s.update = dtMs => {
    if (parts.step()) s.ready = true;
    touch.update(dtMs);
    s.refresh?.();
    s.view.update(dtMs);
    if (!s.ready) return;
    const before = s.time;
    s.time += dtMs;
    s.flight.update(dtMs);
    glowEngines(s);
    if (before < TUNING.projector.first && s.time >= TUNING.projector.first) s.projector.open();
    s.projector.update(dtMs);
    s.stick.update();
    s.aboard.update(dtMs);
    s.shuttle.update(dtMs);
    const away = ['flying', 'docking'].includes(s.shuttle.state);
    if (away !== !!s.following) { s.following = away; s.view.follow(away ? () => s.shuttle.place() : null); }
    s.descent.show(s.shuttle.state === 'flying' && s.overLight());
    s.hologram.update();
    if (s.grid.mode === 'hologram' && !s.hologram.on) s.grid.to('free'); // (he fell off, or was put home: as a tap would)
    if (!s.following) s.view.flying(s.aboard.seated);
    s.grid.update(dtMs);
    s.land.update(dtMs);
  };
  return s;
}

// load(url): gives a file's bytes (tests give their own).
export const makeOrbit = (load = loadBytes) => {
  let s = null;
  return {
    enter(world) { s = play(world, load); },
    update(dtMs) { s?.update(dtMs); },
    exit() { if (s) s.gone = true; s = null; },
    get parts() { return s; },
  };
};

export default { make: () => makeOrbit() };
