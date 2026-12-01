// Open space: the surprise after someone wins Space Rocks.
//
// The lines break apart and both ships fly free through space that goes on
// forever. The view follows the two of them (they can't fly off the screen,
// so they stay together). Out there:
//
//   🪨 asteroids   - the only way to earn points: shoot them to bits.
//                    Bigger ones take longer and are worth more.
//   ⛽ stations    - flying uses fuel (the red gauge). Fly into a space
//                    station to sell points for gas.
//   🔍 zoom        - pinch outwards (or the 🔍 button, or the mouse wheel)
//                    to see further: the view stays on your ship, everything
//                    just gets smaller. (There used to be a 🗺️ map and map
//                    stations instead; that's switched off - MAP_ON below.)
//   🪐 planets     - fly over one to discover it (it gets a name)
//   👽 a UFO       - say hi and it fills up your gas for free
//   🌀 a wormhole  - flies you both somewhere far away
//   ☄️ comets      - streak past now and then
//
// Space is made in squares (chunks) as you get near them, so it never ends.
// Each game makes a different universe; asteroids you've smashed stay smashed.
//
// Game planets: every other game is a planet out here (Zombie Planet,
// Mountain Planet - see travel.js), always in the same spots, and the map
// shows them. Fly over one and a rocket drops you off in that game.
//
// Your space station 🛠️ is out here too: fly in to dock, and you're in the
// Hangar, customizing your ship.
//
// How you arrive ({ spawn }): lifting off from a planet or out of your
// station, popping out of a wormhole next to a planet, or right where your
// ship was last (it's saved as you fly).
//
// Free flying ({ free }): you came by spaceship from one of those games. A
// calm trip: the ship lifts off from that game's planet, there's no gas to
// run out of (and no gas stations), and planets, UFOs and comets are out
// there straight away.
import { el } from './hud.js';
import { glowMaterial } from './world.js';
import * as stars from './stars.js';
import { PLANETS, STATION, chickenPlanetUnlocked, levelName, saveSpot, saveDamage, lastDamage } from './travel.js';
import ChickenFlight from './chickenflight.js';

const CHUNK = 900;            // size of one square of space (pixels)
const LOAD_EDGE = 500;        // make squares this far past the edge of the screen
// Asteroid sizes: how big, how many hits to smash, points for smashing it.
// Crashing your ship into one (no points for those):
//   smashAt   - flying at least this fast (pixels/second through space) you
//               smash straight through it, no bounce, losing smashCost blocks.
//               Zoomed out you fly faster: 🔍 ~440, all the way out ~590.
//   bumps     - slower than that you bounce off it (1 block each time), and
//               it breaks up after this many bumps.
const ROCK_SIZES = [
  { chance: 0.5, r: [22, 30], hits: 3, points: 1, smashAt: 0, smashCost: 0, bumps: 1 },
  { chance: 0.35, r: [38, 46], hits: 7, points: 3, smashAt: 350, smashCost: 2, bumps: 2 },
  { chance: 0.15, r: [60, 72], hits: 14, points: 6, smashAt: 550, smashCost: 3, bumps: 3 },
];
const TANK = 28000;           // a full tank flies this far (pixels)
// 💥 Bumping into asteroids: each bump knocks out one block of the damage
// meter (next to the gas). Lose them all and the ship blows up. Only your
// space station fixes it - or a 🔧 Repair Bot on the ship, as you fly.
const BUMP_SAFE_MS = 1000;    // after a bump, this long before another one counts (the ship blinks)
const BUMP_BOUNCE = 220;      // how hard a bump knocks the ship back (pixels/second)
const REPAIR_SECS = 8;        // a Repair Bot fixes one block this often (two bots: twice as fast)
const FILL_COST = 5;          // points for a full tank at a gas station
const FILL_MS = 900;          // how long the gauge takes to fill up
const FEET_PER_PIXEL = 0.5;   // for the "how far to the gas" countdown
const STATION_REACH = 115;
const RESERVE_SECS = 30;      // out of gas: the yellow reserve lasts this long, then boom
const COME_BACK_MS = 2500;    // after blowing up, back in action this long later
const STATION_FAR = [1600, 2400]; // how far away the first gas station is hidden
const MAP_REACH = 170;        // the map station's pad (both ships have to fit inside)
const MAP_SPAN = 8000;        // the map shows this many pixels of space across
const MORE_STATIONS_AWAY = 2600; // other stations only this far from the start (find the first one!)
const LOW_GAS = 0.3;          // below this the gauge pulses and an arrow points to the gas
// Zoom: pinch out to see further (the 🔍 button flips between the two).
const ZOOM_MIN = 0.15;        // (ship.js too) all the way out: you see ~7x as far each way (all the planets)
const ZOOM_OUT = 0.3;         // the 🔍 button's first step out: Zombie and Mountain Planet both in view (the second is all the way)
const ZOOM_SPEED = 8;         // how quickly the view follows the pinch
const MAP_ON = false;         // the old 🗺️ map and map stations (zoom replaced them)
// Stages: space fills up bit by bit.
//   1 = just asteroids, and one gas station to find
//   2 = planets, UFOs, wormholes, space clouds and comets too
const FIRST_STAGE = 1;
const WORMHOLE_JUMP = [4000, 7000]; // how far a wormhole throws you
const COMET_EVERY = [7000, 13000];
const ROCK_PUSH = 40;
// 🪝 The grappling hook (a part on the back of the ship):
const HOOK_REACH = 320;       // how far it can grab
const ROPE = 120;             // rope length (plus the size of what it holds)
const ROPE_SNAP = 3;          // pulled this many rope lengths away: snap!
const TOW_GAS = 1.3;          // towing uses a bit more gas
const COLORS = ['#ff7a45', '#2ec4ff', '#7bd389', '#c77dff', '#ffd84d', '#ff5d8f', '#4dd0e1', '#e0a96d'];
const NEBULA_COLORS = ['#7a3cff', '#ff3c8a', '#2e8bff', '#20c9a0'];
const NAME_A = ['Zor', 'Blip', 'Wum', 'Kip', 'Glo', 'Mib', 'Tazz', 'Noo', 'Quib', 'Fizz', 'Bon', 'Yay'];
const NAME_B = ['bo', 'ix', 'ula', 'on', 'ee', 'ar', 'op', 'zo', 'ly'];
// The game planets, and taking off from / landing on them.
const HOME_R = 170;           // how big a game planet is
const TAKEOFF_MS = 2600;      // lifting off and flying up away from it
const TAKEOFF_RISE = 380;     // ...ending this far above its middle
const LAND_MS = 1300;         // flying down onto it to go home
const HOME_ARM = 90;          // fly this far clear of it before you can land again

export default class Explore {
  constructor(game, { free = null, spawn = null } = {}) {
    this.game = game;
    this.free = free;
    this.world = game.world;
    this.scene = game.world.scene;
    const { scene } = this;
    this.root = new BABYLON.TransformNode('space', scene);
    this.root.parent = game.root;
    this.seed = Math.floor(Math.random() * 1e9);
    this.chunks = new Map();
    this.done = new Set();      // asteroids smashed and UFO gifts already given
    this.found = new Set();     // planets already discovered
    this.rocks = [];            // (the turrets aim at these)
    this.stations = [];         // the first gas and map stations, hidden somewhere nearby
    this.target = null;         // the gas station picked on the map (the arrow points to it)
    this.mapEl = null;          // the map, while it's open
    this.stage = free ? 2 : FIRST_STAGE; // (free flying: everything's out there already)
    this.comets = [];
    this.nextComet = performance.now() + 4000;
    this.holeReadyAt = 0;
    game.rocks = this.rocks;

    // Shared paint.
    this.glow = scene.getGlowLayerByName('glow');
    this.fog = makeFogTexture(scene);
    this.nebulaMats = {};
    this.ufoMats = {
      body: matte(scene, '#b8c0d8', 0.15),
      glass: matte(scene, '#7dffb0', 0.6),
    };
    this.holeMat = matte(scene, '#120624', 0);
    this.stationMats = {
      body: matte(scene, '#d7dbe8', 0.2),
      dark: matte(scene, '#4a5068', 0.1),
      panel: matte(scene, '#2e5bd6', 0.35),
    };

    // Everyone starts with a full tank, and there's always a station close by.
    // (Coming out of your space station: all fixed too.)
    this.fixedUp = spawn?.kind === 'station';
    for (const ship of game.ships) this.addShip(ship);
    // The gas station is out there somewhere: you have to go and find it.
    // The map station is a little way past it, off to one side.
    const { W, H } = this.world;
    this.start = { x: W / 2, y: H / 2 };
    if (!free) {
      const a = Math.random() * Math.PI * 2;
      const d = STATION_FAR[0] + Math.random() * (STATION_FAR[1] - STATION_FAR[0]);
      const b = a + (Math.random() < 0.5 ? 0.3 : -0.3);
      this.stations.push(this.makeStation(this.root, { x: W / 2 + Math.cos(a) * d, y: H / 2 + Math.sin(a) * d }, 'gas', 'g0'));
      if (MAP_ON) this.stations.push(this.makeStation(this.root, { x: W / 2 + Math.cos(b) * (d + 350), y: H / 2 + Math.sin(b) * (d + 350) }, 'map', 'm0'));
    }
    // The red arrow at the edge of the screen, with how far it is in feet.
    this.arrow = el('div', 'gas-pointer');
    this.arrowHead = this.arrow.appendChild(el('div', 'gas-arrowhead'));
    this.arrowHead.textContent = '➤';
    this.arrowFeet = this.arrow.appendChild(el('div', 'gas-feet'));
    this.arrow.style.display = 'none';
    game.ui.append(this.arrow);

    // The old stars only cover the first screen: hide them and use stars
    // that wrap around as the view moves (3 layers, far ones move slower).
    this.oldStars = scene.meshes.filter((m) => /^star\d+$/.test(m.name));
    for (const m of this.oldStars) m.setEnabled(false);
    this.starLayers = makeStarLayers(this);

    this.zoomTo = 1; // (the view eases towards this zoom)
    this.makeGamePlanets();
    this.arrive(spawn || (free ? { kind: 'planet', key: free.home } : null));
  }

  // A ship comes along: full tank, the map button and the Boost button.
  addShip(ship) {
    ship.fuel = 1;
    ship.reserve = null;
    ship.panel.setFuel(1);
    // Rock damage stays with you (between trips too) until the station fixes it.
    if (this.fixedUp) saveDamage(ship.name, 0);
    ship.health = Math.max(1, ship.maxHealth - lastDamage(ship.name));
    ship.repairT = 0;
    ship.onChange?.();
    ship.panel.spaceMode({
      mapIcon: MAP_ON ? '🗺️' : '🔍',
      onMap: () => {
        if (!MAP_ON) this.toggleZoom();
        else if (this.mapEl) this.closeMap();
        else this.openMap();
      },
      onBoost: (on) => { ship.boosting = on; },
      hook: ship.hasHook,
      onHook: () => this.toggleHook(ship),
    });
  }

  destroy() {
    this.chickenFlight?.destroy();
    for (const c of this.chunks.values()) this.unload(c);
    for (const st of this.stations) st.label.remove();
    this.arrow.remove();
    this.mapEl?.remove();
    for (const c of this.comets) c.mesh.dispose();
    for (const layer of this.starLayers) layer.source.dispose();
    for (const m of this.oldStars) if (!m.isDisposed()) m.setEnabled(true);
    for (const m of [...Object.values(this.nebulaMats), ...Object.values(this.ufoMats), ...Object.values(this.stationMats), this.holeMat]) m.dispose();
    for (const p of this.gamePlanets) {
      p.label.remove();
      for (const m of p.mats) m.dispose(false, true);
    }
    this.hole?.dispose();
    if (!this.takeoff && !this.landing) this.saveSpot();
    this.world.setZoom(1);
    this.fog.dispose();
    this.root.dispose();
  }

  // ---------- Every frame ----------

  update(now, dt) {
    const s = dt / 1000;
    const ships = this.game.ships;
    this.easeZoom(s);
    this.animatePlanets(now, s);
    if (this.takeoff || this.landing) {
      // Taking off from the home planet (or landing on it): the game flies the ship.
      if (this.takeoff) this.flyTakeoff(now);
      else this.flyLanding(now);
      this.followCamera(s);
      this.chickenFlight?.update(now, s);
      this.loadNearby();
      this.moveStars();
      for (const c of this.chunks.values()) this.animateChunk(c, now, s);
      return;
    }
    if (!this.chickenFlight && this.free?.chickens && !this.place('chicken')) {
      this.chickenFlight = new ChickenFlight(this, this.free.chickens, now);
    }
    const before = ships.map((sh) => ({ x: sh.x, y: sh.y }));
    for (const ship of ships) ship.update(now, dt);
    for (const ship of ships) this.pullRope(ship, s);
    this.followCamera(s);
    this.chickenFlight?.update(now, s);
    ships.forEach((sh, k) => this.burnFuel(sh, Math.hypot(sh.x - before[k].x, sh.y - before[k].y)));
    for (const sh of ships) this.reserveGas(sh, s);
    this.moveMapShips();
    this.loadNearby();
    this.moveStars();

    for (const c of this.chunks.values()) this.animateChunk(c, now, s);
    for (const st of this.allStations(null)) this.animateStation(st, now, s);

    // Remember where the ship is (Space Rocks starts you here next time).
    if (now > (this.nextSave || 0)) {
      this.nextSave = now + 1500;
      this.saveSpot();
    }

    for (const ship of ships) {
      this.shootRocks(ship);
      if (!ship.alive) continue;
      this.bumpRocks(ship, now);
      if (!ship.alive) continue;
      this.repairShip(ship, s);
      this.visitStations(ship, now);
      this.visitPlanets(ship);
      this.visitUfos(ship, now);
      if (this.chickenFlight?.phase !== 'boarding' && this.visitGamePlanets(ship)) return;
      if (this.enterWormhole(ship, now)) break;
    }
    if (this.stage >= 2) this.moveComets(now, s);
    this.visitMapStations();
    if (this.free) this.pointHome();
    else this.pointToGas();
  }

  // ---------- Zoom ----------

  // z: 1 = normal, smaller = further out (ZOOM_MIN at most).
  setZoom(z) {
    this.zoomTo = clamp(z, ZOOM_MIN, 1);
  }

  // 🔍: out, all the way out, then back in again.
  toggleZoom() {
    const z = this.zoomTo;
    this.setZoom(z > (1 + ZOOM_OUT) / 2 ? ZOOM_OUT : z > (ZOOM_OUT + ZOOM_MIN) / 2 ? ZOOM_MIN : 1);
  }

  easeZoom(s) {
    const z = this.world.zoom;
    if (Math.abs(z - this.zoomTo) < 0.002) {
      if (z !== this.zoomTo) this.world.setZoom(this.zoomTo);
      return;
    }
    this.world.setZoom(z + (this.zoomTo - z) * Math.min(1, s * ZOOM_SPEED));
  }

  // ---------- The game planets (Zombie Planet, Mountain Planet...) ----------

  // Every game has a planet out here, always in the same spot (see travel.js).
  // Fly over one and you land: a rocket drops you off in that game.
  // Your space station is in the same list (it's a place you can fly into),
  // with key 'station'.
  makeGamePlanets() {
    this.gamePlanets = Object.entries(PLANETS).filter(([key]) => key !== 'chicken' || (!this.free?.replayChickenFlight && chickenPlanetUnlocked()))
      .map(([key, look]) => this.makeGamePlanet(key, look));
    const at = { x: this.start.x + STATION.dx, y: this.start.y + STATION.dy };
    const st = this.makeStation(this.root, at, 'home', 'home');
    this.gamePlanets.push({ key: 'station', x: at.x, y: at.y, r: st.reach, look: STATION, station: st, label: st.label, mats: [], level: '', armed: true });
    this.home = this.free ? this.place(this.free.home) : null;
  }

  showChickenPlanet() {
    const existing = this.place('chicken');
    if (existing) return existing;
    const planet = this.makeGamePlanet('chicken', PLANETS.chicken);
    this.gamePlanets.push(planet);
    return planet;
  }

  tapChickenPlanet(x, y) {
    const p = this.place('chicken');
    return !!p && Math.hypot(x - p.x, y - p.y) <= p.r && this.beginLanding(p);
  }

  place(key) {
    return this.gamePlanets.find((p) => p.key === key);
  }

  saveSpot() {
    if (this.free?.replayChickenFlight) return;
    const sh = this.game.ships[0];
    if (sh) saveSpot(sh.x, sh.y);
  }

  // How the ships arrive in space:
  //   { kind: 'planet', key }  - lift off from that game's planet
  //   { kind: 'station' }      - fly out of your space station
  //   { kind: 'wormhole', key } - pop out of a wormhole next to that planet
  //   { kind: 'chicken' }     - replay the chicken rescue after lift-off
  //   { kind: 'here', x, y }   - right where the ship was last
  arrive(spawn) {
    if (!spawn) return;
    if (spawn.kind === 'chicken') {
      const p = this.place('mountain');
      spawn = { kind: 'here', x: p.x, y: p.y - TAKEOFF_RISE, quiet: true };
    }
    if (spawn.kind === 'middle') {
      // The middle of space, between Zombie and Mountain Planet (zoom out and
      // you see them both). Starting from the co-op lobby.
      spawn = { kind: 'here', x: this.start.x, y: this.start.y, quiet: true };
      this.banner('✨ Fly to a planet! Pinch out 🔍 to see them', '#7dffb0');
    }
    if (spawn.kind === 'planet' || spawn.kind === 'station') {
      const p = this.place(spawn.kind === 'station' ? 'station' : spawn.key) || this.place('station');
      this.startTakeoff(p, spawn.kind === 'station' ? '🛠️ Off you go!' : '🚀 Lift off!');
    } else if (spawn.kind === 'wormhole') {
      const p = this.place(spawn.key);
      this.startWormhole({ x: p.x, y: p.y - p.r - 320 }, p);
    } else {
      const ships = this.game.ships;
      ships.forEach((sh, k) => {
        sh.x = spawn.x + k * 120;
        sh.y = spawn.y;
        sh.target = { x: sh.x, y: sh.y };
        sh.place();
      });
      this.setCamera(spawn.x - this.world.W / 2, spawn.y - this.world.H / 2);
      // (Not straight back down onto a planet you were sitting over.)
      for (const p of this.gamePlanets) {
        if (Math.hypot(spawn.x - p.x, spawn.y - p.y) < p.r + HOME_ARM) p.armed = false;
      }
      if (!spawn.quiet) this.banner('🚀 Back where you were!', '#ffd84d');
    }
  }

  makeGamePlanet(key, look) {
    const { scene } = this;
    const r = HOME_R;
    const x = this.start.x + look.dx;
    const y = this.start.y + look.dy;
    const rand = random(hash(7, key.length, 12345));
    const mats = [];
    const tilt = new BABYLON.TransformNode('game-planet', scene);
    tilt.parent = this.root;
    tilt.position.copyFrom(this.world.at(x, y, -260 - r));
    tilt.rotation.x = Math.PI / 2;
    tilt.rotation.z = 0.3;
    const body = BABYLON.MeshBuilder.CreateSphere('game-planet', { diameter: r * 2, segments: 32 }, scene);
    body.parent = tilt;
    const mat = new BABYLON.StandardMaterial('game-planet', scene);
    const tex = planetTexture(scene, look.color, look.kind, rand);
    mat.diffuseTexture = tex;
    mat.emissiveTexture = tex;
    mat.emissiveColor = new BABYLON.Color3(0.3, 0.3, 0.3);
    mat.specularColor = new BABYLON.Color3(0.1, 0.1, 0.1);
    body.material = mat;
    mats.push(mat);
    this.glow?.addExcludedMesh(body);
    // A glowing ring round it: the landing circle.
    const ring = BABYLON.MeshBuilder.CreateTorus('game-planet', { diameter: r * 2 + 50, thickness: 6, tessellation: 64 }, scene);
    ring.material = glowMaterial(scene, '#7dffb0');
    ring.parent = this.root;
    ring.position.copyFrom(this.world.at(x, y, -40));
    // Its name, and how far you've got in that game ("Wave 9").
    const label = el(key === 'chicken' ? 'button' : 'div', 'station-label home-label');
    const lvl = levelName(key);
    label.innerHTML = `${look.icon} ${look.name}${lvl ? `<div class="planet-level">⭐ ${lvl}</div>` : ''}`;
    if (key === 'chicken') {
      label.classList.add('tap');
      label.addEventListener('pointerdown', (e) => e.stopPropagation());
      label.addEventListener('pointerup', () => this.beginLanding(this.place(key)));
    }
    this.game.ui.append(label);
    return { key, x, y, r, body, ring, label, mats, look, level: lvl, armed: true };
  }

  animatePlanets(now, s) {
    const { W, H } = this.world;
    for (const p of this.gamePlanets) {
      if (p.station) {
        this.animateStation(p.station, now, s);
        continue;
      }
      p.body.rotation.y += 0.15 * s;
      p.ring.scaling.setAll(1 + 0.03 * Math.sin(now / 300));
      const at = this.world.toScreen(p.x, p.y - p.r - 50);
      const { x, y } = at;
      p.label.style.left = `${x}px`;
      p.label.style.top = `${y}px`;
      p.label.style.display = x < -160 || x > W + 160 || y < -60 || y > H + 60 ? 'none' : '';
    }
  }

  // Free flying: lift off from the planet you came from. The ship starts
  // small, down on the planet, and climbs up and away from it, getting
  // bigger (closer) as it goes.
  startTakeoff(home, text) {
    const ships = this.game.ships;
    home.armed = false; // (fly away from it before you can land on it again)
    this.takeoff = { t0: performance.now(), puff: 0 };
    ships.forEach((sh, k) => {
      sh.scale0 = sh.model.scaling.clone();
      sh.liftFrom = { x: home.x + (k - (ships.length - 1) / 2) * 60, y: home.y };
      sh.liftTo = { x: home.x + (k - (ships.length - 1) / 2) * 140, y: home.y - TAKEOFF_RISE };
      sh.controlsOff = true;
      sh.heading = 0;
      sh.vx = 0;
      sh.vy = 0;
    });
    this.setCamera(home.x - this.world.W / 2, home.y - this.world.H / 2);
    this.flyTakeoff(this.takeoff.t0);
    this.banner(text, '#ffd84d');
  }

  // Whoosh: a wormhole opens and the ships spin out of it, right next to a
  // planet (the Zombie Jeep and Mountain tiles bring you here).
  startWormhole(at, p) {
    const ships = this.game.ships;
    this.takeoff = { t0: performance.now(), puff: 0, wormhole: true, near: p };
    ships.forEach((sh, k) => {
      sh.scale0 = sh.model.scaling.clone();
      sh.liftFrom = { x: at.x + (k - (ships.length - 1) / 2) * 50, y: at.y };
      sh.liftTo = { x: at.x + (k - (ships.length - 1) / 2) * 140, y: at.y - 40 };
      sh.controlsOff = true;
      sh.vx = 0;
      sh.vy = 0;
    });
    // The wormhole: a glowing purple ring with a swirl of bits going round.
    const { scene } = this;
    const hole = new BABYLON.TransformNode('arrive-hole', scene);
    hole.parent = this.root;
    hole.position.copyFrom(this.world.at(at.x, at.y, -20));
    const ring = BABYLON.MeshBuilder.CreateTorus('arrive-hole', { diameter: 170, thickness: 16, tessellation: 40 }, scene);
    ring.material = glowMaterial(scene, '#c77dff');
    ring.parent = hole;
    const disc = BABYLON.MeshBuilder.CreateDisc('arrive-hole', { radius: 78, tessellation: 32 }, scene);
    disc.material = this.holeMat;
    disc.rotation.x = Math.PI / 2;
    disc.parent = hole;
    disc.position.y = -2;
    const swirl = new BABYLON.TransformNode('arrive-hole', scene);
    swirl.parent = hole;
    for (let k = 0; k < 22; k++) {
      const bit = BABYLON.MeshBuilder.CreateSphere('arrive-hole', { diameter: 5 + k * 0.4, segments: 4 }, scene);
      bit.material = glowMaterial(scene, k % 2 ? '#c77dff' : '#ffffff');
      bit.parent = swirl;
      bit.position.set(Math.cos(k * 0.9) * (10 + k * 3), 2, Math.sin(k * 0.9) * (10 + k * 3));
    }
    hole.swirl = swirl;
    hole.scaling.setAll(0.05);
    this.hole = hole;
    this.setCamera(at.x - this.world.W / 2, at.y + 140 - this.world.H / 2);
    this.flash();
    this.flyTakeoff(this.takeoff.t0);
    this.banner('🌀 Whoosh!', '#c77dff');
  }

  flyTakeoff(now) {
    const T = this.takeoff;
    const t = Math.min(1, (now - T.t0) / TAKEOFF_MS);
    const e = t * t * (3 - 2 * t); // slow, faster, then slowing down at the top
    const puff = now > T.puff;
    if (puff) T.puff = now + 70;
    if (this.hole) {
      // The wormhole opens up, swirls, and closes again at the end.
      this.hole.scaling.setAll(Math.max(0.05, Math.min(1, t * 4, (1 - t) * 3)));
      this.hole.swirl.rotation.y -= 0.15;
    }
    for (const sh of this.game.ships) {
      sh.x = sh.liftFrom.x + (sh.liftTo.x - sh.liftFrom.x) * e;
      sh.y = sh.liftFrom.y + (sh.liftTo.y - sh.liftFrom.y) * e;
      if (T.wormhole) {
        // Spinning out of the wormhole, growing as it comes.
        const k = Math.max(0, (t - 0.2) / 0.8);
        sh.model.scaling.copyFrom(sh.scale0.scale(0.02 + 0.98 * k));
        sh.heading = (1 - k) * Math.PI * 4;
        if (puff && t > 0.2 && t < 0.9) this.world.burst(sh.x, sh.y, { count: 3, color: Math.random() < 0.5 ? '#c77dff' : '#ffffff', size: [5, 12], dist: [30, 90], ms: 450, h: 10 });
      } else {
        sh.model.scaling.copyFrom(sh.scale0.scale(0.2 + 0.8 * e));
        // Rocket smoke out the back.
        if (puff && t < 0.95) this.world.burst(sh.x, sh.y + 30 * (0.2 + 0.8 * e), { count: 3, color: Math.random() < 0.5 ? '#ffb347' : '#fff2c4', size: [5, 12], dist: [10, 40], ms: 450, h: 10 });
      }
      sh.place();
    }
    if (t < 1) return;
    this.takeoff = null;
    this.hole?.dispose();
    this.hole = null;
    for (const sh of this.game.ships) {
      sh.model.scaling.copyFrom(sh.scale0);
      sh.heading = 0;
      sh.controlsOff = false;
      sh.target = { x: sh.x, y: sh.y };
      sh.place();
    }
    if (T.near) this.banner(`⬇ Fly down to ${T.near.look.icon}!`, '#7dffb0');
    else if (!this.free?.chickens) this.banner('✨ Fly to a planet! Pinch out 🔍 to see them', '#7dffb0');
  }

  // Over a game planet (one you've flown clear of): land on it.
  visitGamePlanets(ship) {
    for (const p of this.gamePlanets) {
      if (!p.armed) {
        if (this.game.ships.every((sh) => Math.hypot(sh.x - p.x, sh.y - p.y) > p.r + HOME_ARM)) p.armed = true;
        continue;
      }
      const over = (sh) => Math.hypot(sh.x - p.x, sh.y - p.y) <= p.r * 0.7;
      if (!over(ship)) continue;
      // Two players on two devices: you both have to be on top of it.
      const net = this.game.net;
      if (net) {
        if (net.planets && !net.planets.includes(p.key)) {
          this.netHint(`${p.look.icon} ${p.look.name} is one player for now. Try 🧟 Zombie Planet!`, '#ffd84d');
          continue;
        }
        if (!this.game.ships.every(over)) {
          this.netHint(`${p.look.icon} Both ships on top of ${p.look.name} to land!`, '#7fe3ff');
          continue;
        }
      }
      return this.beginLanding(p);
    }
    return false;
  }

  // A hint that doesn't keep popping up while you wait on a planet.
  netHint(text, color) {
    const now = performance.now();
    if (this.netHintText === text && now < this.netHintAt) return;
    this.netHintText = text;
    this.netHintAt = now + 4000;
    this.banner(text, color);
  }

  beginLanding(p) {
    const onLand = this.free?.onLand || this.game.onPlanet;
    if (!p || !onLand || this.landing || this.takeoff || this.chickenFlight?.phase === 'boarding') return false;
    this.closeMap();
    const t0 = performance.now();
    this.landing = { t0, planet: p, onLand, from: this.game.ships.map((sh) => ({ sh, x: sh.x, y: sh.y, scale: sh.model.scaling.clone() })) };
    for (const sh of this.game.ships) {
      sh.controlsOff = true;
      sh.boosting = false;
      sh.firing = false;
      if (p.station) saveDamage(sh.name, 0);
    }
    if (p.key === 'chicken') this.chickenFlight?.land(t0);
    this.banner(p.station ? '🛠️ Docking!' : `${p.look.icon} Landing on ${p.look.name}!`, '#7dffb0');
    return true;
  }

  // Down onto the planet, getting smaller (further away), then into its game.
  flyLanding(now) {
    const L = this.landing;
    const p = L.planet;
    const t = Math.min(1, (now - L.t0) / LAND_MS);
    const e = t * t;
    for (const f of L.from) {
      f.sh.x = f.x + (p.x - f.x) * e;
      f.sh.y = f.y + (p.y - f.y) * e;
      f.sh.model.scaling.copyFrom(f.scale.scale(1 - 0.85 * e));
      f.sh.place();
    }
    if (t < 1 || L.done) return;
    L.done = true;
    this.world.burst(p.x, p.y, { count: 20, color: '#7dffb0', size: [8, 16], dist: [40, 160], ms: 600, h: 40 });
    setTimeout(() => { if (!this.game.destroyed) L.onLand(p.key); }, 250);
  }

  // Free flying: the arrow at the edge of the screen points to the planet
  // picked on the map (or the one you came from).
  pointHome() {
    const p = this.target || this.home;
    if (this.target && this.game.ships.some((sh) => Math.hypot(sh.x - p.x, sh.y - p.y) < (p.r || STATION_REACH))) this.target = null;
    const { W, H, cameraX: cx, cameraY: cy, zoom: z } = this.world;
    // (dx, dy: from the middle of the screen, in screen pixels)
    const dx = (p.x - cx - W / 2) * z;
    const dy = (p.y - cy - H / 2) * z;
    const r = (p.r || STATION_REACH) * z;
    if (Math.abs(dx) < W / 2 + r * 0.5 && Math.abs(dy) < H / 2 + r * 0.5) {
      this.arrow.style.display = 'none';
      return;
    }
    const k = Math.min((W / 2 - 150) / Math.abs(dx || 1), (H / 2 - 70) / Math.abs(dy || 1));
    this.arrow.style.display = '';
    this.arrow.classList.add('home-pointer');
    this.arrow.style.left = `${W / 2 + dx * k}px`;
    this.arrow.style.top = `${H / 2 + dy * k}px`;
    this.arrowHead.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
    const feet = Math.max(0, Math.hypot(dx, dy) - r) / z * FEET_PER_PIXEL;
    this.arrowFeet.textContent = `${p.look?.icon || '⛽'} ${Math.round(feet / 10) * 10} ft`;
  }

  // The view follows the middle of the two ships, and keeps both on the screen.
  followCamera(s) {
    const { W, H } = this.world;
    const ships = this.game.ships;
    const midX = ships.reduce((t, sh) => t + sh.x, 0) / ships.length;
    const midY = ships.reduce((t, sh) => t + sh.y, 0) / ships.length;
    const k = 1 - Math.pow(0.03, s);
    const cx = this.world.cameraX + (midX - W / 2 - this.world.cameraX) * k;
    const cy = this.world.cameraY + (midY - H / 2 - this.world.cameraY) * k;
    this.setCamera(cx, cy);
    // The edge of the screen is a wall, so neither ship gets lost.
    const v = this.world.view();
    for (const sh of ships) {
      const mx = sh.halfW + 10;
      const my = sh.halfH + 10;
      const x = clamp(sh.x, v.left + mx, v.right - mx);
      const y = clamp(sh.y, v.top + my, v.bottom - my);
      if (x !== sh.x) sh.vx = 0;
      if (y !== sh.y) sh.vy = 0;
      sh.x = x;
      sh.y = y;
      sh.place();
    }
  }

  setCamera(cx, cy) {
    this.world.cameraX = cx;
    this.world.cameraY = cy;
    this.world.camera.position.x = cx;
    this.world.camera.position.z = -cy;
  }

  // (Zoomed out, the stars spread over the bigger view but stay the same
  // size on the screen.)
  moveStars() {
    const { W, H, cameraX: cx, cameraY: cy, zoom: z } = this.world;
    const v = this.world.view();
    const tw = (W + 100) / z;
    const th = (H + 100) / z;
    for (const layer of this.starLayers) {
      for (const st of layer.stars) {
        const sx = mod(st.x / z - cx * layer.p, tw) - 50 / z;
        const sy = mod(st.y / z - cy * layer.p, th) - 50 / z;
        st.mesh.position.copyFrom(this.world.at(v.left + sx, v.top + sy, layer.h));
        if (st.z !== z) {
          st.z = z;
          st.mesh.scaling.setAll(st.size / z);
        }
      }
    }
  }

  // ---------- Squares of space ----------

  loadNearby() {
    const v = this.world.view();
    const x0 = Math.floor((v.left - LOAD_EDGE) / CHUNK);
    const x1 = Math.floor((v.right + LOAD_EDGE) / CHUNK);
    const y0 = Math.floor((v.top - LOAD_EDGE) / CHUNK);
    const y1 = Math.floor((v.bottom + LOAD_EDGE) / CHUNK);
    for (let i = x0; i <= x1; i++) {
      for (let j = y0; j <= y1; j++) {
        const key = `${i},${j}`;
        if (!this.chunks.has(key)) this.chunks.set(key, this.makeChunk(i, j));
      }
    }
    // Throw away squares that are well off the screen.
    for (const [key, c] of this.chunks) {
      if (c.i < x0 - 1 || c.i > x1 + 1 || c.j < y0 - 1 || c.j > y1 + 1) {
        this.unload(c);
        this.chunks.delete(key);
      }
    }
  }

  makeChunk(i, j) {
    const rand = random(hash(i, j, this.seed));
    const c = { i, j, node: new BABYLON.TransformNode(`chunk${i},${j}`, this.scene), mats: [], planets: [], rocks: [], ufos: [], holes: [], stations: [] };
    c.node.parent = this.root;
    const ox = i * CHUNK;
    const oy = j * CHUNK;
    const spot = (edge = 100) => ({ x: ox + edge + rand() * (CHUNK - 2 * edge), y: oy + edge + rand() * (CHUNK - 2 * edge) });
    // Keep the spot right where the ships are clear (when space first opens).
    const clear = (p, room) => this.game.ships.every((sh) => Math.hypot(sh.x - p.x, sh.y - p.y) > room)
      && [...Object.values(PLANETS), STATION].every((g) => Math.hypot(this.start.x + g.dx - p.x, this.start.y + g.dy - p.y) > room + HOME_R + 60); // (and off the game planets and the station)
    let n = 0;
    const id = () => `${i},${j},${n++}`;

    const later = this.stage >= 2; // planets and the rest come in stage 2
    if (rand() < 0.4 && later) this.makeNebula(c, spot(0), rand);
    if (rand() < 0.55 && later) {
      const p = spot(220);
      const pid = id();
      if (clear(p, 260)) this.makePlanet(c, p, pid, rand);
    }
    // Asteroids: the only thing worth points, so there are plenty.
    const rocks = 2 + Math.floor(rand() * 4);
    for (let k = 0; k < rocks; k++) {
      const p = spot(90);
      const rid = id();
      let roll = rand();
      const size = ROCK_SIZES.find((sz) => (roll -= sz.chance) < 0) || ROCK_SIZES[0];
      if (!this.done.has(rid) && clear(p, 170)) this.makeRock(c, p, size, rid, rand);
    }
    for (const p of this.layoutAt(i, j)) c.stations.push(this.makeStation(c.node, p, p.kind, p.key));
    const uid = id();
    if (rand() < 0.16 && later && !this.done.has(uid)) {
      const p = spot(150);
      if (clear(p, 220)) this.makeUfo(c, p, uid);
    }
    // (Free flying: no wormholes, so the way home is never lost.)
    if (rand() < 0.09 && later && (i || j) && !this.free) this.makeWormhole(c, spot(150));
    return c;
  }

  unload(c) {
    for (const r of c.rocks) {
      const k = this.rocks.indexOf(r);
      if (k >= 0) this.rocks.splice(k, 1);
    }
    for (const st of c.stations) st.label.remove();
    c.node.dispose(false, false);
    for (const m of c.mats) m.dispose(false, true);
  }

  // Everything that moves on its own: planets turn, moons go round, rocks
  // drift, the UFO bobs, wormholes swirl.
  animateChunk(c, now, s) {
    for (const p of c.planets) {
      p.body.rotation.y += p.spin * s;
      if (p.moon) {
        p.moonAngle += p.moonSpeed * s;
        p.moon.position.x = Math.cos(p.moonAngle) * p.r * 1.75;
        p.moon.position.z = Math.sin(p.moonAngle) * p.r * 1.75;
      }
    }
    for (const r of c.rocks) {
      r.x += r.vx * s;
      r.y += r.vy * s;
      r.vx *= Math.pow(0.6, s);
      r.vy *= Math.pow(0.6, s);
      r.vx += r.drift.x * s;
      r.vy += r.drift.y * s;
      r.model.rotation.y += r.turn * s;
      r.model.position.copyFrom(this.world.at(r.x, r.y, 0));
    }
    for (const u of c.ufos) {
      const t = now / 1000 + u.phase;
      u.x = u.home.x + Math.cos(t * 0.7) * 60;
      u.y = u.home.y + Math.sin(t * 1.1) * 35;
      u.node.position.copyFrom(this.world.at(u.x, u.y, 5));
      u.node.rotation.y += (now < u.danceUntil ? 12 : 1.5) * s;
      u.lights.forEach((l, k) => l.setEnabled(Math.floor(now / 200 + k) % 2 === 0));
    }
    for (const h of c.holes) {
      h.swirl.rotation.y -= 2.5 * s;
      h.ring.scaling.setAll(1 + 0.06 * Math.sin(now / 200));
    }
  }

  // ---------- Planets ----------

  makePlanet(c, p, pid, rand) {
    const { scene } = this;
    const r = 70 + rand() * 120;
    const color = pick(COLORS, rand);
    const name = pick(NAME_A, rand) + pick(NAME_B, rand);
    // Tip the planet over so its stripes run across the screen, then spin it.
    const tilt = new BABYLON.TransformNode('planet', scene);
    tilt.parent = c.node;
    tilt.position.copyFrom(this.world.at(p.x, p.y, -260 - r));
    tilt.rotation.x = Math.PI / 2;
    tilt.rotation.z = (rand() - 0.5) * 0.8;
    const body = BABYLON.MeshBuilder.CreateSphere('planet', { diameter: r * 2, segments: 24 }, scene);
    body.parent = tilt;
    const mat = new BABYLON.StandardMaterial('planet', scene);
    const tex = planetTexture(scene, color, rand() < 0.5 ? 'bands' : 'craters', rand);
    mat.diffuseTexture = tex;
    mat.emissiveTexture = tex;
    mat.emissiveColor = new BABYLON.Color3(0.25, 0.25, 0.25);
    mat.specularColor = new BABYLON.Color3(0.1, 0.1, 0.1);
    body.material = mat;
    c.mats.push(mat);
    this.glow?.addExcludedMesh(body);

    const planet = { id: pid, x: p.x, y: p.y, r, name, color, body, spin: 0.2 + rand() * 0.4 };
    if (rand() < 0.4) {
      const ring = BABYLON.MeshBuilder.CreateTorus('ring', { diameter: r * 3.2, thickness: r * 0.22, tessellation: 48 }, scene);
      ring.parent = c.node;
      ring.position.copyFrom(tilt.position);
      ring.scaling.y = 0.12;
      ring.rotation.x = 0.9;
      ring.rotation.y = rand() * Math.PI;
      const rm = matte(scene, shade(color, 0.35), 0.35);
      rm.alpha = 0.85;
      ring.material = rm;
      c.mats.push(rm);
      this.glow?.addExcludedMesh(ring);
    }
    if (rand() < 0.45) {
      const moon = BABYLON.MeshBuilder.CreateSphere('moon', { diameter: r * 0.4, segments: 12 }, scene);
      const holder = new BABYLON.TransformNode('moons', scene);
      holder.parent = c.node;
      holder.position.copyFrom(this.world.at(p.x, p.y, -100));
      moon.parent = holder;
      const mm = matte(scene, '#c9c9d6', 0.2);
      moon.material = mm;
      c.mats.push(mm);
      this.glow?.addExcludedMesh(moon);
      planet.moon = moon;
      planet.moonAngle = rand() * Math.PI * 2;
      planet.moonSpeed = 0.5 + rand() * 0.6;
    }
    c.planets.push(planet);
  }

  visitPlanets(ship) {
    for (const c of this.chunks.values()) {
      for (const p of c.planets) {
        if (this.found.has(p.id) || Math.hypot(ship.x - p.x, ship.y - p.y) > p.r + 10) continue;
        this.found.add(p.id);
        this.banner(`🪐 Planet ${p.name}!`, p.color);
        for (let k = 0; k < 3; k++) {
          setTimeout(() => {
            if (!this.game.destroyed) this.world.burst(p.x, p.y, { count: 16, color: p.color, size: [8, 16], dist: [p.r, p.r + 90], ms: 700, h: 60 });
          }, k * 220);
        }
      }
    }
  }

  makeNebula(c, p, rand) {
    const color = pick(NEBULA_COLORS, rand);
    if (!this.nebulaMats[color]) {
      const m = new BABYLON.StandardMaterial('nebula', this.scene);
      m.emissiveColor = BABYLON.Color3.FromHexString(color);
      m.diffuseColor = BABYLON.Color3.Black();
      m.disableLighting = true;
      m.opacityTexture = this.fog;
      m.alpha = 0.3;
      m.backFaceCulling = false;
      this.nebulaMats[color] = m;
    }
    for (let k = 0; k < 4; k++) {
      const size = 350 + rand() * 450;
      const blob = BABYLON.MeshBuilder.CreatePlane('nebula', { size }, this.scene);
      blob.parent = c.node;
      blob.rotation.x = Math.PI / 2;
      blob.position.copyFrom(this.world.at(p.x + (rand() - 0.5) * 400, p.y + (rand() - 0.5) * 300, -800 - k));
      blob.material = this.nebulaMats[color];
      this.glow?.addExcludedMesh(blob);
    }
  }

  // ---------- Rocks ----------

  makeRock(c, p, size, rid, rand) {
    const r = size.r[0] + rand() * (size.r[1] - size.r[0]);
    const model = this.world.spawn(rand() < 0.5 ? 'rock' : 'piece', r * 2.3);
    model.parent = c.node;
    model.rotation.y = rand() * Math.PI * 2;
    for (const mesh of model.getChildMeshes()) if (mesh.material && !c.mats.includes(mesh.material)) c.mats.push(mesh.material);
    const a = rand() * Math.PI * 2;
    const rock = {
      id: rid, x: p.x, y: p.y, r, model, hp: size.hits, points: size.points, bumps: size.bumps, smashAt: size.smashAt, smashCost: size.smashCost, scored: false,
      vx: 0, vy: 0, drift: { x: Math.cos(a) * 6, y: Math.sin(a) * 6 }, turn: (rand() - 0.5) * 0.8,
    };
    model.position.copyFrom(this.world.at(p.x, p.y, 0));
    c.rocks.push(rock);
    this.rocks.push(rock);
  }

  shootRocks(ship) {
    for (const b of [...ship.bullets]) {
      const rock = this.rocks.find((r) => Math.hypot(r.x - b.x, r.y - b.y) < r.r + b.r * 0.8);
      if (!rock) continue;
      ship.removeBullet(b);
      if (b.power === 'iceblast') {
        // The ice blast smashes everything near it.
        for (const r of [...this.rocks]) if (Math.hypot(r.x - b.x, r.y - b.y) < 140 + r.r) this.breakRock(r, ship);
        this.world.burst(b.x, b.y, { count: 22, color: '#dff8ff', size: [8, 18], dist: [60, 200], ms: 550 });
        this.world.shake(200, 6);
        continue;
      }
      rock.hp -= b.power === 'lava' ? 3 : 1;
      const d = Math.hypot(rock.x - b.x, rock.y - b.y) || 1;
      rock.vx += (rock.x - b.x) / d * ROCK_PUSH * b.push;
      rock.vy += (rock.y - b.y) / d * ROCK_PUSH * b.push;
      this.world.burst(b.x, b.y, { count: 5, color: b.power === 'lava' ? '#ff8a1f' : '#ffe14d', size: [4, 8], dist: [15, 40], ms: 250 });
      if (rock.hp <= 0) this.breakRock(rock, ship);
    }
  }

  // The asteroid under a tap (board spot), or null. A little extra room
  // round each one so small rocks are easy to hit with a finger.
  rockAt(x, y) {
    const pad = 30 / (this.world.zoom || 1); // (30 pixels on the screen)
    let best = null;
    let bestD = Infinity;
    for (const r of this.rocks) {
      const d = Math.hypot(r.x - x, r.y - y) - r.r;
      if (!r.scored && d < pad && d < bestD) { best = r; bestD = d; }
    }
    return best;
  }

  // Ship into a rock. Fast enough for that size (see ROCK_SIZES): smash
  // straight through it, losing its smashCost blocks. Too slow: bounce off,
  // and (unless it just got bumped) lose a block.
  bumpRocks(ship, now) {
    const me = (ship.hitW + ship.hitH) / 2;
    const z = this.world.zoom || 1;
    const speed = Math.hypot(ship.vx || 0, ship.vy || 0) / z; // (through space, not on the screen)
    for (const rock of [...this.rocks]) { // (a copy: bumps can break rocks)
      if (ship.tow?.obj === rock) continue; // (the rock on your hook doesn't hurt)
      const dx = ship.x - rock.x;
      const dy = ship.y - rock.y;
      const d = Math.hypot(dx, dy) || 1;
      const reach = rock.r + me;
      if (d >= reach) continue;
      const nx = dx / d;
      const ny = dy / d;
      if (speed >= rock.smashAt) {
        // Smash! It explodes and the ship keeps going. Every rock counts,
        // even one right after another (but not while coming back after a crash).
        this.breakRock(rock, ship, { points: false });
        if (rock.smashCost) {
          this.world.burst(rock.x, rock.y, { count: 10, color: '#ff8a1f', size: [6, 14], dist: [rock.r, rock.r + 70], ms: 400 });
          if (now >= (ship.comebackUntil || 0)) this.hurt(ship, now, rock.smashCost);
          if (!ship.alive) return;
        }
        continue;
      }
      // Too slow: push them apart and knock the ship back (the rock gets a shove too).
      ship.x += nx * (reach - d);
      ship.y += ny * (reach - d);
      ship.vx = nx * BUMP_BOUNCE * z; // (ship speeds are screen speeds)
      ship.vy = ny * BUMP_BOUNCE * z;
      ship.target = { x: ship.x, y: ship.y };
      rock.vx -= nx * 90;
      rock.vy -= ny * 90;
      ship.place();
      if (now < ship.safeUntil) continue;
      this.world.burst(rock.x + nx * rock.r, rock.y + ny * rock.r, { count: 10, color: '#c8a27a', size: [5, 11], dist: [20, 60], ms: 350 });
      // The rock takes the bump too: medium ones break up after 2 bumps,
      // big ones after 3. (No points for crashing!)
      rock.bumps -= 1;
      if (rock.bumps <= 0) this.breakRock(rock, ship, { points: false });
      this.hurt(ship, now);
      if (!ship.alive) return;
    }
  }

  // n blocks off the damage meter. None left: boom.
  hurt(ship, now, n = 1) {
    const before = ship.health;
    ship.health = Math.max(0, ship.health - n);
    ship.iceCharge = 0;
    ship.repairT = 0;
    ship.flashUntil = now + 140;
    ship.safeUntil = now + BUMP_SAFE_MS;
    saveDamage(ship.name, ship.maxHealth - ship.health);
    ship.onChange?.();
    this.world.shake(150, 6);
    if (ship.health <= 0) {
      this.blowUp(ship, 'crash');
    } else if (before > 3 && ship.health <= 3) {
      this.banner(ship.repair ? '⚠️ Lots of damage! Your 🔧 is fixing it' : '⚠️ Lots of damage! Fly to 🛠️ your space station', '#ff4d4d');
    }
  }

  // 🔧 Repair Bots fix the ship bit by bit (not straight after a bump).
  repairShip(ship, s) {
    if (!ship.repair || ship.health >= ship.maxHealth || performance.now() < ship.safeUntil) return;
    ship.repairT = (ship.repairT || 0) + s * ship.repair;
    if (ship.repairT < REPAIR_SECS) return;
    ship.repairT = 0;
    ship.health += 1;
    saveDamage(ship.name, ship.maxHealth - ship.health);
    ship.onChange?.();
    this.popup('+1 🔧', ship.x, ship.y - 50, '#2ecc71', 30);
  }

  // ---------- The grappling hook ----------

  // Where the hook is on the ship (its back), on the board.
  hookPoint(ship) {
    const a = ship.hookAt || { ox: 0, oy: ship.halfH };
    const o = ship.turn(a.ox, a.oy);
    return { x: ship.x + o.x, y: ship.y + o.y };
  }

  // 🪝 button: grab the other ship (or the nearest rock), or let go.
  toggleHook(ship) {
    if (ship.tow) {
      this.letGo(ship);
      return;
    }
    if (!ship.alive) return;
    const from = this.hookPoint(ship);
    const near = (o) => Math.hypot(o.x - from.x, o.y - from.y);
    const friend = this.game.ships.find((o) => o !== ship && o.alive && near(o) < HOOK_REACH);
    let tow = friend ? { kind: 'ship', obj: friend, r: Math.max(friend.halfW, friend.halfH) } : null;
    if (!tow) {
      const rock = this.rocks.filter((r) => !r.scored && near(r) < HOOK_REACH + r.r).sort((a, b) => near(a) - near(b))[0];
      if (rock) tow = { kind: 'rock', obj: rock, r: rock.r };
    }
    if (!tow) {
      this.popup('🪝 Too far!', from.x, from.y, '#ffe9a8', 30);
      return;
    }
    ship.tow = tow;
    tow.rope = BABYLON.MeshBuilder.CreateBox('rope', { width: 3, height: 3, depth: 1 }, this.scene);
    tow.rope.material = glowMaterial(this.scene, '#ffe9a8');
    tow.rope.parent = this.root;
    this.world.burst(tow.obj.x, tow.obj.y, { count: 8, color: '#ffe9a8', size: [4, 9], dist: [20, 50], ms: 300 });
  }

  letGo(ship, snap = false) {
    if (!ship.tow) return;
    ship.tow.rope.dispose();
    if (snap) {
      const o = ship.tow.obj;
      this.popup('💥 Snap!', o.x, o.y, '#ffe9a8', 34);
    }
    ship.tow = null;
  }

  // The rope: like a stretchy string. When it's pulled tight it drags what
  // it's holding along behind (swinging round corners like a balloon).
  pullRope(ship, s) {
    const tow = ship.tow;
    if (!tow) return;
    const o = tow.obj;
    if (!ship.alive || (tow.kind === 'ship' && !o.alive) || (tow.kind === 'rock' && o.scored)) {
      this.letGo(ship);
      return;
    }
    const h = this.hookPoint(ship);
    const dx = o.x - h.x;
    const dy = o.y - h.y;
    const d = Math.hypot(dx, dy) || 1;
    const len = ROPE + tow.r;
    if (d > len * ROPE_SNAP) {
      this.letGo(ship, true);
      return;
    }
    if (d > len) {
      const k = 1 - Math.pow(0.0005, s);
      const pullX = -dx / d * (d - len) * k;
      const pullY = -dy / d * (d - len) * k;
      o.x += pullX;
      o.y += pullY;
      // It keeps the speed it's dragged at (so it swings and coasts).
      o.vx = pullX / Math.max(s, 0.001);
      o.vy = pullY / Math.max(s, 0.001);
      if (tow.kind === 'ship') {
        if (!o.finger && !o.stick) o.target = { x: o.x, y: o.y }; // not steering: just get pulled
        o.place();
      } else {
        o.model.position.copyFrom(this.world.at(o.x, o.y, 0));
      }
    }
    // Draw the rope from the hook to what it's holding.
    const a = this.world.at(h.x, h.y, 15);
    const b = this.world.at(o.x, o.y, 15);
    const r = tow.rope;
    r.position.set((a.x + b.x) / 2, 15, (a.z + b.z) / 2);
    r.scaling.z = Math.max(1, BABYLON.Vector3.Distance(a, b));
    r.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
    // A rock towed into a gas station gets sold: double points!
    if (tow.kind === 'rock') {
      const st = this.allStations().find((t) => Math.hypot(o.x - t.x, o.y - t.y) < STATION_REACH);
      if (st) {
        this.letGo(ship);
        this.breakRock(o, ship);
        this.addPoints(ship, o.points, st.x, st.y - 60);
        this.banner('🪨 Sold a rock! Double points!', '#ffd84d');
      }
    }
  }

  // points: false = it broke up from crashing into it (no points).
  breakRock(rock, ship, { points = true } = {}) {
    if (rock.scored) return;
    rock.scored = true;
    this.done.add(rock.id);
    this.rocks.splice(this.rocks.indexOf(rock), 1);
    for (const c of this.chunks.values()) {
      const k = c.rocks.indexOf(rock);
      if (k >= 0) c.rocks.splice(k, 1);
    }
    rock.model.setEnabled(false); // (its paint is thrown away with its square)
    this.world.burst(rock.x, rock.y, { count: 14, color: '#c8a27a', size: [6, 14], dist: [rock.r, rock.r + 80], ms: 500 });
    this.world.burst(rock.x, rock.y, { count: 8, color: '#ffd84d', size: [5, 10], dist: [20, 70], ms: 450 });
    if (points) this.addPoints(ship, rock.points, rock.x, rock.y);
  }

  // ---------- Fuel and space stations ----------

  // Flying uses gas. With an empty tank the ship can only crawl.
  // Flying uses gas by how far you go: cruising 1x, boosting 2x, and
  // coasting is free.
  burnFuel(ship, dist) {
    if (this.free) return; // (free flying: the tank never runs down)
    let use = ship.engine ?? 1;
    if (!dist || !use || ship.fuel <= 0) return;
    if (ship.tow) use *= TOW_GAS;
    // Bigger tanks go farther; more boosters drink more.
    this.setFuel(ship, ship.fuel - dist / (TANK * (ship.gasCap || 1)) * use * (ship.burn || 1));
  }

  setFuel(ship, f) {
    ship.fuel = clamp(f, 0, 1);
    if (ship.fuel > 0) ship.reserve = null;
    ship.panel.setFuel(ship.fuel);
  }

  // Out of gas: you don't blow up straight away. The gauge turns yellow and
  // counts down 30 seconds of reserve - get to a gas station before it's gone!
  reserveGas(ship, s) {
    if (this.free) return;
    if (!ship.alive || ship.fuel > 0) return;
    if (ship.reserve == null) {
      ship.reserve = 1;
      this.banner(`⚠️ ${ship.name}: reserve gas! 30 seconds`, '#ffd84d');
    }
    ship.reserve = Math.max(0, ship.reserve - s / RESERVE_SECS);
    ship.panel.setFuel(0, { frac: ship.reserve, secs: ship.reserve * RESERVE_SECS });
    if (ship.reserve <= 0) this.blowUp(ship);
  }

  // The reserve ran out (or, why = 'crash', too many rock bumps): boom.
  // Back a moment later, next to the other ship (or at the nearest gas
  // station), with a little gas. After a crash it's towed home to your space
  // station instead and comes out all fixed.
  blowUp(ship, why = 'gas') {
    const crash = why === 'crash';
    ship.reserve = null;
    ship.boosting = false;
    ship.explode();
    this.banner(crash ? `💥 ${ship.name} smashed into too many rocks!` : `💥 ${ship.name} ran out of gas!`, '#ff4d4d');
    setTimeout(() => {
      if (this.game.destroyed) return;
      const other = this.game.ships.find((o) => o !== ship && o.alive);
      const home = crash && this.place('station');
      let spot;
      if (home) {
        spot = { x: home.x, y: home.y + home.r + 120 };
        this.setCamera(spot.x - this.world.W / 2, spot.y - this.world.H / 2);
        ship.health = ship.maxHealth;
        saveDamage(ship.name, 0);
        ship.onChange?.();
      } else if (other) {
        spot = { x: other.x + 120, y: other.y };
      } else {
        const st = this.allStations().sort((p, q) => Math.hypot(p.x - ship.x, p.y - ship.y) - Math.hypot(q.x - ship.x, q.y - ship.y))[0];
        spot = { x: st.x, y: st.y + STATION_REACH + 70 };
        this.setCamera(spot.x - this.world.W / 2, spot.y - this.world.H / 2);
      }
      ship.x = spot.x;
      ship.y = spot.y;
      ship.target = { ...spot };
      ship.vx = 0;
      ship.vy = 0;
      ship.alive = true;
      ship.safeUntil = performance.now() + 2000; // (a moment to get clear of any rocks)
      ship.comebackUntil = ship.safeUntil;
      ship.model.setEnabled(true);
      ship.jet?.setEnabled(true);
      ship.place();
      this.setFuel(ship, crash ? Math.max(0.25, ship.fuel) : 0.25); // (a crash keeps your gas)
      this.world.burst(ship.x, ship.y, { count: 14, color: ship.color, size: [8, 16], dist: [40, 110], ms: 500 });
      this.banner(home ? `🛠️ ${ship.name} is fixed and back!` : `🚀 ${ship.name} is back!`, ship.color);
    }, COME_BACK_MS);
  }

  // Stations that are built right now. kind = 'gas', 'map' or null for both.
  allStations(kind = 'gas') {
    const list = [...this.stations];
    for (const c of this.chunks.values()) list.push(...c.stations);
    return kind ? list.filter((st) => st.kind === kind) : list;
  }

  // Which stations a square of space has. Worked out on its own (not by
  // building the square), so the map can show stations far away too.
  layoutAt(i, j) {
    if (this.free) return []; // (free flying: no gas needed, so no stations)
    const rand = random(hash(i, j, this.seed ^ 0x5bd1e995));
    const spot = () => ({ x: i * CHUNK + 200 + rand() * (CHUNK - 400), y: j * CHUNK + 200 + rand() * (CHUNK - 400) });
    const far = (p) => Math.hypot(p.x - this.start.x, p.y - this.start.y) > MORE_STATIONS_AWAY;
    const out = [];
    const gas = rand() < 0.12;
    const gp = spot();
    const map = rand() < 0.04 && MAP_ON;
    const mp = spot();
    if (gas && far(gp)) out.push({ ...gp, kind: 'gas', key: `g${i},${j}` });
    if (map && far(mp) && Math.hypot(mp.x - gp.x, mp.y - gp.y) > 400) out.push({ ...mp, kind: 'map', key: `m${i},${j}` });
    return out;
  }

  // kind: 'gas', 'map', or 'home' (your own space station, where you
  // customize your ship: bigger, gold).
  makeStation(parent, p, kind = 'gas', key = '') {
    const isMap = kind === 'map';
    const isHome = kind === 'home';
    const reach = isMap ? MAP_REACH : isHome ? 150 : STATION_REACH;
    const lights = isMap ? '#7fe3ff' : isHome ? '#ffd84d' : '#ffe9a8';
    const { scene } = this;
    const m = this.stationMats;
    const node = new BABYLON.TransformNode('station', scene);
    node.parent = parent;
    node.position.copyFrom(this.world.at(p.x, p.y, -10));
    const spinner = new BABYLON.TransformNode('station', scene);
    spinner.parent = node;
    const hub = BABYLON.MeshBuilder.CreateCylinder('station', { diameter: 70, height: 34, tessellation: 24 }, scene);
    hub.material = m.body;
    hub.parent = spinner;
    const top = BABYLON.MeshBuilder.CreateCylinder('station', { diameter: 40, height: 12, tessellation: 24 }, scene);
    top.material = m.dark;
    top.parent = spinner;
    top.position.y = 22;
    const ring = BABYLON.MeshBuilder.CreateTorus('station', { diameter: 170, thickness: 16, tessellation: 40 }, scene);
    ring.material = m.body;
    ring.parent = spinner;
    for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
      const spoke = BABYLON.MeshBuilder.CreateBox('station', { width: 8, height: 8, depth: 85 }, scene);
      spoke.material = m.dark;
      spoke.parent = spinner;
      spoke.rotation.y = a;
      spoke.position.set(Math.sin(a) * 42, 0, Math.cos(a) * 42);
    }
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2;
      const win = BABYLON.MeshBuilder.CreateSphere('station', { diameter: 7, segments: 4 }, scene);
      win.material = glowMaterial(scene, lights);
      win.parent = spinner;
      win.position.set(Math.cos(a) * 85, 8, Math.sin(a) * 85);
    }
    let dish = null;
    if (isMap) {
      // A big radar dish on top that sweeps round (it can see far away).
      dish = new BABYLON.TransformNode('station', scene);
      dish.parent = node;
      dish.position.y = 40;
      const bowl = BABYLON.MeshBuilder.CreateCylinder('station', { diameterTop: 80, diameterBottom: 14, height: 16, tessellation: 24 }, scene);
      bowl.material = m.body;
      bowl.parent = dish;
      bowl.rotation.x = 0.6;
      const tip = BABYLON.MeshBuilder.CreateSphere('station', { diameter: 12, segments: 6 }, scene);
      tip.material = glowMaterial(scene, '#2ec4ff');
      tip.parent = dish;
      tip.position.set(0, 18, 10);
    } else {
      // Solar panels sticking out each side (these don't spin).
      for (const side of [-1, 1]) {
        const panel = BABYLON.MeshBuilder.CreateBox('station', { width: 70, height: 3, depth: 34 }, scene);
        panel.material = m.panel;
        panel.parent = node;
        panel.position.set(side * 135, -6, 0);
      }
    }
    // A glowing pad round it: fly in here (red = gas, blue = map).
    const pad = BABYLON.MeshBuilder.CreateTorus('station', { diameter: reach * 2, thickness: 5, tessellation: 48 }, scene);
    pad.material = glowMaterial(scene, isMap ? '#2ec4ff' : isHome ? '#ffd84d' : '#ff4d4d');
    pad.parent = node;
    pad.position.y = -20;
    const label = el('div', isMap ? 'station-label map-label' : isHome ? 'station-label my-station-label' : 'station-label');
    label.textContent = isMap ? '🗺️ MAP' : isHome ? `${STATION.icon} ${STATION.name.toUpperCase()}` : '⛽ GAS';
    this.game.ui.append(label);
    return { kind, key, reach, x: p.x, y: p.y, spinner, dish, pad, label };
  }

  animateStation(st, now, s) {
    st.spinner.rotation.y += 0.4 * s;
    if (st.dish) st.dish.rotation.y -= 1.2 * s;
    st.pad.scaling.setAll(1 + 0.04 * Math.sin(now / 250));
    const { W, H } = this.world;
    const { x, y } = this.world.toScreen(st.x, st.y - st.reach - 10);
    st.label.style.left = `${x}px`;
    st.label.style.top = `${y}px`;
    st.label.style.display = x < -80 || x > W + 80 || y < -60 || y > H + 60 ? 'none' : '';
  }

  // Low on gas and the station is off the screen: an arrow at the edge of
  // the screen points the way.
  pointToGas() {
    const { W, H, cameraX: cx, cameraY: cy } = this.world;
    const ships = this.game.ships;
    // Got to the station picked on the map: done, stop pointing at it.
    if (this.target && ships.some((sh) => Math.hypot(sh.x - this.target.x, sh.y - this.target.y) < (this.target.r || STATION_REACH))) this.target = null;
    const low = ships.some((sh) => sh.fuel < LOW_GAS);
    let st = this.target;
    if (!st && low) {
      st = this.allStations().sort((p, q) => Math.hypot(p.x - cx - W / 2, p.y - cy - H / 2) - Math.hypot(q.x - cx - W / 2, q.y - cy - H / 2))[0];
    }
    const z = this.world.zoom;
    const dx = st ? (st.x - cx - W / 2) * z : 0;
    const dy = st ? (st.y - cy - H / 2) * z : 0;
    const onScreen = Math.abs(dx) < W / 2 && Math.abs(dy) < H / 2;
    if (!st || onScreen) {
      this.arrow.style.display = 'none';
      return;
    }
    // Where the line from the middle to the station meets the screen edge
    // (kept clear of the buttons down each side).
    const k = Math.min((W / 2 - 150) / Math.abs(dx || 1), (H / 2 - 70) / Math.abs(dy || 1));
    this.arrow.style.display = '';
    this.arrow.style.left = `${W / 2 + dx * k}px`;
    this.arrow.style.top = `${H / 2 + dy * k}px`;
    this.arrowHead.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
    // Counts down as you get closer.
    const feet = Math.max(0, Math.hypot(dx, dy) - STATION_REACH) * FEET_PER_PIXEL;
    this.arrowFeet.textContent = `${Math.round(feet / 10) * 10} ft`;
  }

  // ---------- The map ----------

  // Both ships in a map station: open the map (once per visit).
  visitMapStations() {
    if (!MAP_ON) return;
    const ships = this.game.ships;
    const maps = this.allStations('map');
    const inside = (sh, t) => Math.hypot(sh.x - t.x, sh.y - t.y) < t.reach;
    const both = maps.find((t) => ships.every((sh) => inside(sh, t)));
    if (both) {
      if (this.mapAt !== both) {
        this.mapAt = both;
        this.openMap();
      }
      return;
    }
    this.mapAt = null;
    const one = maps.find((t) => ships.some((sh) => inside(sh, t)));
    if (one && this.mapHint !== one) this.banner('🗺️ Both ships inside to see the map!', '#7fe3ff');
    this.mapHint = one || null;
  }

  // A big see-through map over the whole screen: space from far above,
  // like looking at the ship's console. The game keeps going (the ships
  // drift), but you can't steer while it's open. The ships are tiny, and
  // every gas station near by shows up. Tap one to go there.
  openMap() {
    if (this.mapEl) return;
    const { W, H } = this.world;
    const ships = this.game.ships;
    for (const sh of ships) {
      sh.controlsOff = true;
      sh.boosting = false;
    }
    const mid = {
      x: ships.reduce((t, sh) => t + sh.x, 0) / ships.length,
      y: ships.reduce((t, sh) => t + sh.y, 0) / ships.length,
    };
    const scale = W / MAP_SPAN;
    const toMap = (x, y) => ({ x: W / 2 + (x - mid.x) * scale, y: H / 2 + (y - mid.y) * scale });
    const map = el('div', 'space-map');
    map.addEventListener('pointerdown', (e) => e.stopPropagation());

    // Background: stars and a faint grid (one square = one square of space).
    const canvas = map.appendChild(el('canvas', 'map-canvas'));
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(8, 10, 32, 0.6)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(220, 228, 255, 0.5)';
    for (let k = 0; k < 220; k++) ctx.fillRect(Math.random() * W, Math.random() * H, 1.5, 1.5);
    ctx.strokeStyle = 'rgba(46, 196, 255, 0.12)';
    ctx.lineWidth = 1;
    const x0 = mid.x - MAP_SPAN / 2;
    const y0 = mid.y - (H / scale) / 2;
    for (let gx = Math.ceil(x0 / CHUNK) * CHUNK; gx < x0 + MAP_SPAN; gx += CHUNK) {
      const p = toMap(gx, 0).x;
      ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, H); ctx.stroke();
    }
    for (let gy = Math.ceil(y0 / CHUNK) * CHUNK; gy < y0 + H / scale; gy += CHUNK) {
      const p = toMap(0, gy).y;
      ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(W, p); ctx.stroke();
    }
    // The screen you can see now, as a box round the ships.
    const tl = toMap(this.world.cameraX, this.world.cameraY);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.setLineDash([6, 6]);
    ctx.strokeRect(tl.x, tl.y, W * scale, H * scale);

    const title = map.appendChild(el('div', 'map-title'));
    title.textContent = this.free ? '🗺️ Tap a planet to fly there' : '🗺️ Tap a ⛽ or a planet to fly there';

    // Every station on the map: the first ones, plus what's in each square.
    const list = this.stations.map((st) => ({ x: st.x, y: st.y, kind: st.kind, key: st.key }));
    const halfY = H / scale / 2;
    for (let i = Math.floor(x0 / CHUNK); i <= Math.floor((x0 + MAP_SPAN) / CHUNK); i++) {
      for (let j = Math.floor((mid.y - halfY) / CHUNK); j <= Math.floor((mid.y + halfY) / CHUNK); j++) {
        list.push(...this.layoutAt(i, j));
      }
    }
    for (const st of list) {
      const p = toMap(st.x, st.y);
      if (p.x < 20 || p.x > W - 20 || p.y < 20 || p.y > H - 20) continue;
      // (The map station you're in is where the ships are: they show instead.)
      if (st.kind === 'map' && Math.hypot(st.x - mid.x, st.y - mid.y) < MAP_REACH) continue;
      const mark = map.appendChild(el('div', st.kind === 'gas' ? 'map-mark map-gas tap' : 'map-mark map-map'));
      mark.style.left = `${p.x}px`;
      mark.style.top = `${p.y}px`;
      mark.textContent = st.kind === 'gas' ? '⛽' : '🗺️';
      if (st.kind !== 'gas') continue;
      const feet = Math.round(Math.max(0, Math.hypot(st.x - mid.x, st.y - mid.y) - STATION_REACH) * FEET_PER_PIXEL / 10) * 10;
      const tag = mark.appendChild(el('div', 'map-feet'));
      tag.textContent = `${feet} ft`;
      if (this.target && this.target.key === st.key) mark.classList.add('chosen');
      mark.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.target = { x: st.x, y: st.y, key: st.key };
        for (const m of map.querySelectorAll('.chosen')) m.classList.remove('chosen');
        mark.classList.add('chosen');
        setTimeout(() => {
          this.closeMap();
          this.banner('➤ Follow the red arrow!', '#ff6b6b');
        }, 450);
      });
    }

    // The game planets (always on the map, however far away: at the edge if
    // they're off it). Tap one and the arrow points the way.
    for (const p of this.gamePlanets) {
      const at = toMap(p.x, p.y);
      at.x = clamp(at.x, 70, W - 70);
      at.y = clamp(at.y, 110, H - 160);
      const mark = map.appendChild(el('div', 'map-mark map-planet tap'));
      mark.style.left = `${at.x}px`;
      mark.style.top = `${at.y}px`;
      mark.style.setProperty('--planet', p.look.color);
      mark.textContent = p.look.icon;
      const tag = mark.appendChild(el('div', 'map-feet'));
      const feet = Math.round(Math.max(0, Math.hypot(p.x - mid.x, p.y - mid.y) - p.r) * FEET_PER_PIXEL / 10) * 10;
      tag.textContent = `${p.look.name}${p.level ? ` · ${p.level}` : ''} · ${feet} ft`;
      if (this.target && this.target.key === p.key) mark.classList.add('chosen');
      mark.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.target = { x: p.x, y: p.y, key: p.key, r: p.r, look: p.look };
        for (const m of map.querySelectorAll('.chosen')) m.classList.remove('chosen');
        mark.classList.add('chosen');
        setTimeout(() => {
          this.closeMap();
          this.banner(`➤ Follow the arrow to ${p.look.icon}!`, '#7dffb0');
        }, 450);
      });
    }

    // The ships: little arrows, pointing the way they face (they keep
    // moving on the map while it's open - see moveMapShips).
    this.mapShips = ships.map((sh) => {
      const mark = map.appendChild(el('div', 'map-ship'));
      mark.textContent = '▲';
      mark.style.color = sh.color;
      const you = map.appendChild(el('div', 'map-you'));
      you.textContent = ships.length > 1 ? sh.name.toUpperCase() : 'YOU';
      you.style.borderColor = sh.color;
      return { sh, mark, you };
    });
    this.toMap = toMap;

    const close = map.appendChild(el('div', 'btn tap map-close'));
    close.textContent = '✕ Close';
    close.style.left = `${W / 2}px`;
    close.style.top = `${H - 80}px`;
    close.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.closeMap();
    });
    this.game.ui.append(map);
    this.mapEl = map;
    this.moveMapShips();
  }

  closeMap() {
    this.mapEl?.remove();
    this.mapEl = null;
    for (const sh of this.game.ships) sh.controlsOff = false;
  }

  moveMapShips() {
    if (!this.mapEl) return;
    for (const { sh, mark, you } of this.mapShips) {
      const p = this.toMap(sh.x, sh.y);
      mark.style.left = `${p.x}px`;
      mark.style.top = `${p.y}px`;
      mark.style.transform = `translate(-50%, -50%) rotate(${sh.heading}rad)`;
      mark.style.opacity = sh.alive ? 1 : 0.3;
      you.style.left = `${p.x}px`;
      you.style.top = `${p.y + 26}px`;
    }
  }

  // In a station: 5 points fills the tank right up.
  visitStations(ship, now) {
    const st = this.allStations().find((t) => Math.hypot(ship.x - t.x, ship.y - t.y) < STATION_REACH);
    if (!st) {
      ship.atStation = null;
      return;
    }
    if (ship.atStation !== st) {
      ship.atStation = st;
      if (!st.found) {
        st.found = true;
        this.banner('⛽ You found the gas station!', '#ff6b6b');
        this.world.burst(st.x, st.y, { count: 24, color: '#ff4d4d', size: [8, 16], dist: [STATION_REACH, STATION_REACH + 100], ms: 700, h: 60 });
      } else if (ship.fuel > 0.95) {
        this.banner('⛽ Tank is full!', '#ff8a8a');
      } else if (ship.score < FILL_COST) {
        this.banner(`Gas costs ${FILL_COST} points! Shoot asteroids 🪨`, '#ffd84d');
      }
    }
    // Fill up (also if you earn the points while you're still here).
    if (ship.filling || ship.fuel > 0.95 || ship.score < FILL_COST) return;
    ship.filling = true;
    ship.score -= FILL_COST;
    ship.panel.setScore(ship.score);
    this.popup(`-${FILL_COST} ⛽`, st.x, st.y, '#ff6b6b', 56);
    this.banner('⛽ Filled up!', '#ff6b6b');
    const from = ship.fuel;
    this.world.animate(FILL_MS, (t) => this.setFuel(ship, from + (1 - from) * t), () => { ship.filling = false; });
    for (let k = 0; k < 4; k++) {
      setTimeout(() => {
        if (!this.game.destroyed) this.world.burst(ship.x, ship.y, { count: 6, color: '#ff4d4d', size: [4, 9], dist: [20, 60], ms: 300 });
      }, k * 200);
    }
  }

  // ---------- The UFO ----------

  makeUfo(c, p, uid) {
    const { scene } = this;
    const node = new BABYLON.TransformNode('ufo', scene);
    node.parent = c.node;
    const disc = BABYLON.MeshBuilder.CreateCylinder('ufo', { diameter: 110, diameterTop: 80, height: 16, tessellation: 32 }, scene);
    disc.material = this.ufoMats.body;
    disc.parent = node;
    const under = BABYLON.MeshBuilder.CreateCylinder('ufo', { diameter: 60, diameterTop: 110, height: 10, tessellation: 32 }, scene);
    under.material = this.ufoMats.body;
    under.parent = node;
    under.position.y = -12;
    const dome = BABYLON.MeshBuilder.CreateSphere('ufo', { diameter: 50, segments: 16, slice: 0.5 }, scene);
    dome.material = this.ufoMats.glass;
    dome.parent = node;
    dome.position.y = 6;
    const lights = [];
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2;
      const l = BABYLON.MeshBuilder.CreateSphere('ufo', { diameter: 11, segments: 6 }, scene);
      l.material = glowMaterial(scene, k % 2 ? '#ff5d8f' : '#4dd0e1');
      l.parent = node;
      l.position.set(Math.cos(a) * 50, 2, Math.sin(a) * 50);
      lights.push(l);
    }
    c.ufos.push({ id: uid, home: p, x: p.x, y: p.y, node, lights, phase: Math.random() * 10, danceUntil: 0 });
  }

  visitUfos(ship, now) {
    for (const c of this.chunks.values()) {
      for (const u of c.ufos) {
        if (this.done.has(u.id) || Math.hypot(ship.x - u.x, ship.y - u.y) > 150) continue;
        this.done.add(u.id);
        u.danceUntil = now + 2500;
        this.banner('👽 Free gas, friend!', '#7dffb0');
        for (const sh of this.game.ships) this.setFuel(sh, 1);
        this.world.burst(u.x, u.y, { count: 18, color: '#7dffb0', size: [6, 12], dist: [60, 140], ms: 600, h: 40 });
      }
    }
  }

  // ---------- Wormholes ----------

  makeWormhole(c, p) {
    const { scene } = this;
    const node = new BABYLON.TransformNode('wormhole', scene);
    node.parent = c.node;
    node.position.copyFrom(this.world.at(p.x, p.y, -20));
    const ring = BABYLON.MeshBuilder.CreateTorus('wormhole', { diameter: 130, thickness: 14, tessellation: 40 }, scene);
    ring.material = glowMaterial(scene, '#c77dff');
    ring.parent = node;
    const hole = BABYLON.MeshBuilder.CreateDisc('wormhole', { radius: 60, tessellation: 32 }, scene);
    hole.material = this.holeMat;
    hole.rotation.x = Math.PI / 2;
    hole.parent = node;
    hole.position.y = -2;
    // A swirl of glowing bits spiralling into the middle.
    const swirl = new BABYLON.TransformNode('swirl', scene);
    swirl.parent = node;
    for (let k = 0; k < 18; k++) {
      const a = k * 0.9;
      const d = 8 + k * 3;
      const bit = BABYLON.MeshBuilder.CreateSphere('wormhole', { diameter: 4 + k * 0.4, segments: 4 }, scene);
      bit.material = glowMaterial(scene, k % 2 ? '#c77dff' : '#ffffff');
      bit.parent = swirl;
      bit.position.set(Math.cos(a) * d, 2, Math.sin(a) * d);
    }
    c.holes.push({ x: p.x, y: p.y, ring, swirl });
  }

  // Fly into a wormhole: whoosh, both ships come out somewhere far away.
  enterWormhole(ship, now) {
    if (now < this.holeReadyAt) return false;
    for (const c of this.chunks.values()) {
      for (const h of c.holes) {
        if (Math.hypot(ship.x - h.x, ship.y - h.y) > 55) continue;
        this.holeReadyAt = now + 3000;
        const a = Math.random() * Math.PI * 2;
        const d = WORMHOLE_JUMP[0] + Math.random() * (WORMHOLE_JUMP[1] - WORMHOLE_JUMP[0]);
        const dx = Math.round(Math.cos(a) * d);
        const dy = Math.round(Math.sin(a) * d);
        for (const sh of this.game.ships) {
          sh.x += dx;
          sh.y += dy;
          sh.target.x += dx;
          sh.target.y += dy;
          sh.vx = 0;
          sh.vy = 0;
          for (const b of [...sh.bullets]) sh.removeBullet(b);
          sh.place();
        }
        this.setCamera(this.world.cameraX + dx, this.world.cameraY + dy);
        this.flash();
        this.banner('🌀 Whoosh!', '#c77dff');
        this.world.burst(ship.x, ship.y, { count: 24, color: '#c77dff', size: [8, 18], dist: [60, 220], ms: 700 });
        return true;
      }
    }
    return false;
  }

  flash() {
    const f = el('div', 'space-flash');
    this.game.ui.append(f);
    setTimeout(() => f.remove(), 700);
  }

  // ---------- Comets ----------

  moveComets(now, s) {
    const { W, H, cameraX: cx, cameraY: cy } = this.world;
    if (now > this.nextComet) {
      this.nextComet = now + COMET_EVERY[0] + Math.random() * (COMET_EVERY[1] - COMET_EVERY[0]);
      // From off one side of the screen, across, to off the other side.
      const a = Math.random() * Math.PI * 2;
      const far = Math.hypot(W, H) / 2 / this.world.zoom + 100;
      const mid = { x: cx + W / 2 + (Math.random() - 0.5) * W * 0.6, y: cy + H / 2 + (Math.random() - 0.5) * H * 0.6 };
      const mesh = BABYLON.MeshBuilder.CreateSphere('comet', { diameter: 22, segments: 8 }, this.scene);
      mesh.material = glowMaterial(this.scene, '#e8fbff');
      mesh.parent = this.root;
      const speed = 700;
      this.comets.push({
        x: mid.x - Math.cos(a) * far, y: mid.y - Math.sin(a) * far,
        vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        left: (2 * far) / speed, mesh, puff: 0,
      });
    }
    for (const c of [...this.comets]) {
      c.x += c.vx * s;
      c.y += c.vy * s;
      c.left -= s;
      c.mesh.position.copyFrom(this.world.at(c.x, c.y, 60));
      c.puff -= s;
      if (c.puff <= 0) {
        c.puff = 0.035;
        this.world.burst(c.x, c.y, { count: 2, color: Math.random() < 0.5 ? '#8fe3ff' : '#ffffff', size: [6, 14], dist: [4, 16], ms: 700, h: 58 });
      }
      if (c.left <= 0) {
        c.mesh.dispose();
        this.comets.splice(this.comets.indexOf(c), 1);
      }
    }
  }

  // ---------- Points and messages ----------

  addPoints(ship, n, x, y) {
    ship.score += n;
    stars.add(n); // (the shared ⭐ pile, for the ship builder)
    ship.panel.setScore(ship.score);
    this.popup(`+${n}`, x, y, ship.color, 40 + n * 8);
  }

  popup(text, x, y, color, size = 40) {
    const plus = el('div', 'plus');
    plus.textContent = text;
    const at = this.world.toScreen(x, y);
    plus.style.left = `${at.x}px`;
    plus.style.top = `${at.y}px`;
    plus.style.color = color;
    plus.style.fontSize = `${size}px`;
    plus.style.setProperty('--rise', '-60px');
    this.game.ui.append(plus);
    setTimeout(() => plus.remove(), 900);
  }

  banner(text, color) {
    const { W, H } = this.world;
    this.lastBanner = { text, color, n: (this.lastBanner?.n || 0) + 1, at: performance.now() }; // (net games show it on the other device too)
    this.game.ui.querySelector('.space-banner')?.remove();
    const b = el('div', 'wave-banner space-banner');
    b.textContent = text;
    b.style.left = `${W / 2}px`;
    b.style.top = `${H / 2}px`;
    b.style.color = color;
    this.game.ui.append(b);
    setTimeout(() => b.remove(), 1800);
  }
}

// ---------- Helpers ----------

function makeStarLayers(ex) {
  const { scene, world } = ex;
  const layers = [];
  for (const [p, count, size, h, color] of [
    [0.15, 110, [1.5, 3], -900, '#aab4ff'],
    [0.4, 70, [2, 4], -890, '#dfe4ff'],
    [0.75, 35, [3, 5.5], -880, '#ffffff'],
  ]) {
    const source = BABYLON.MeshBuilder.CreateSphere('spacestar', { diameter: 1, segments: 3 }, scene);
    source.material = glowMaterial(scene, color);
    source.isVisible = false;
    source.parent = ex.root;
    const stars = [];
    for (let i = 0; i < count; i++) {
      const mesh = source.createInstance('spacestar');
      mesh.parent = ex.root;
      const s = size[0] + Math.random() * (size[1] - size[0]);
      mesh.scaling.setAll(s);
      stars.push({ x: Math.random() * (world.W + 100), y: Math.random() * (world.H + 100), mesh, size: s, z: 1 });
    }
    layers.push({ p, h, source, stars });
  }
  return layers;
}

// A soft round blob, see-through at the edges (for space clouds).
function makeFogTexture(scene) {
  const t = new BABYLON.DynamicTexture('fog', { width: 128, height: 128 }, scene, false);
  const ctx = t.getContext();
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  t.hasAlpha = true;
  t.update();
  return t;
}

// A planet's surface: stripes (like Jupiter) or spots (like the Moon).
function planetTexture(scene, color, kind, rand) {
  const t = new BABYLON.DynamicTexture('planet', { width: 256, height: 128 }, scene, true);
  const ctx = t.getContext();
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 256, 128);
  if (kind === 'bands') {
    let y = 0;
    while (y < 128) {
      const h = 6 + rand() * 18;
      ctx.fillStyle = shade(color, (rand() - 0.5) * 0.6);
      ctx.fillRect(0, y, 256, h);
      y += h;
    }
  } else {
    for (let k = 0; k < 22; k++) {
      ctx.fillStyle = shade(color, -0.15 - rand() * 0.25);
      ctx.beginPath();
      ctx.arc(rand() * 256, 15 + rand() * 98, 4 + rand() * 12, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  t.update();
  return t;
}

function matte(scene, color, glow) {
  const m = new BABYLON.StandardMaterial('space', scene);
  m.diffuseColor = BABYLON.Color3.FromHexString(color);
  m.emissiveColor = m.diffuseColor.scale(glow);
  m.specularColor = new BABYLON.Color3(0.15, 0.15, 0.15);
  return m;
}

// Lighter (amount > 0) or darker (< 0) version of a colour.
function shade(color, amount) {
  const c = BABYLON.Color3.FromHexString(color);
  const to = amount > 0 ? BABYLON.Color3.White() : BABYLON.Color3.Black();
  return BABYLON.Color3.Lerp(c, to, Math.abs(amount)).toHexString();
}

function pick(list, rand) {
  return list[Math.floor(rand() * list.length)];
}

function hash(i, j, seed) {
  return (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ seed) >>> 0;
}

// Random numbers that come out the same every time for the same seed
// (so a square of space looks the same when you come back to it).
function random(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mod(a, n) {
  return ((a % n) + n) % n;
}

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}
