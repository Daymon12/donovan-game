// Mountain Climb: run up a big round mountain on a path of ledges that
// spirals AROUND it. At the top, a rope bridge takes you across to the next,
// taller peak - and on it goes, peak after peak (each one a new look, and a
// little harder).
//
// Two ways to move (the AUTO RUN button switches between them):
//   Auto run   - tap ahead of your climber (or behind to turn round) and they
//                run round the path that way, and keep going.
//   Point & go - tap a spot and they walk to it, then stop.
// Double-tap to stop. Hold the screen (or BOOST) for the jetpack - wide gaps
// need it. The bar at the top is its fuel; it fills up again while you're
// standing on something. The path has 2 lanes (4 in the wide bits): swipe up
// to move in towards the mountain, down to move out towards the edge. Out in
// lane 3 or 4 when the path narrows again and you go over the edge (you drop
// to the loop below). Steps up are climbed on their own.
// With two players the screen is split: left half Blue, right half Orange.
//
// The cart 🛒: a mine cart on a rope that follows you. You need it with you
// at the top before the bridge to the next peak opens. Walk into it to grab
// it. It can't fly: jetpack over a gap and the rope lets go. So collect
// coins 🪙 on the way - stand at a gap with 3 and a plank bridge gets built
// across it. Then fetch the cart and pull it over.
//
// Zombies 🧟: 15 seconds into a peak the camera pulls back, the sky goes
// dusky, and a swarm of zombies pours out of the forest all round the
// mountain. (The swarm is hundreds of simple zombies, all drawn in one go, so
// it isn't heavy.) At the bottom of the path they turn into the proper
// Zombie Jeep zombies - up to 20 at a time - and climb after you: there's no
// going back down. They can't fly, so they
// fall off at any gap that hasn't got a bridge (but your coin bridges let them
// across too!). They follow you over the rope bridge to the next peak. One
// bumps into you and you get knocked back, drop the cart and lose a coin.
// Jetpack over them or swipe to another lane to get past. If the zombies get
// to your cart, you lose! (Zombies can be switched off at the start.)
//
// Chickens 🐔: 5 little chickens follow you everywhere (over the rope
// bridges too). Run past a coin and one of them squawks and dashes off to
// get it for you. They fly when they have to - over gaps, and up or down to
// another loop of the path to keep up with you.
//
// The spaceship 🚀: a Space Rocks ship is parked on top of every peak, at
// the far end of the summit. Walk into it, or tap it once you're up near the
// top, and you fly off into space (Space Rocks, just flying about, to any
// planet). Land on Mountain Planet and the rocket drops you off on top of the
// highest peak you got to, with the cart, your coins and stars, then flies
// away - and off you go over the bridge (see travel.js).
//
// The camera follows you round the mountain from a little above, so the
// mountain turns as you go. Pinch (or the mouse wheel) to zoom in close, or
// all the way out to see the whole mountain.
//
// "Mountain units": the climber is about 2 tall, the first mountain 80. Where
// a climber is on the path is an angle round the mountain (a) and a height (y).
import { button, el } from './hud.js';
import { glowMaterial, hex } from './world.js';
import * as stars from './stars.js';
import { makeZombie, bobZombieArms } from './zombie.js';
import { cluck, bawk, flap } from './sound.js';

const FIRST_PEAK = 80;        // how tall the first mountain is
const TALLER = 35;            // each next mountain is this much taller
const MAX_PEAK = 260;
const WIDE = 0.475;           // a mountain's radius at the bottom = its height x this
const TOP_R = 7;              // the path goes up until the mountain is this thin
const LOOP_RISE = 7;          // one time round the mountain climbs this much
const RUN = 7;                // running speed
const CROSS = 11;             // walking speed across a bridge
const GRAVITY = 30;
const BOOST_UP = 48;          // jetpack push (stronger than gravity)
const FUEL_SECS = 1.6;        // a full jetpack lasts this long
const REFILL = 0.7;           // ...and fills up this fast (per second) standing on a ledge
const HOLD_MS = 180;          // a press longer than this fires the jetpack
const DOUBLE_TAP_MS = 320;    // two taps this close together = stop
const STEP = 1.5;             // steps up this high are just climbed (no jumping)
const LANE_W = 1.5;           // how wide one lane is
const LANE0 = 0.95;           // the inside lane is this far out from the rock
const MAX_LANES = 4;
const SWIPE = 0.035;          // a swipe is a flick this far (share of the screen height)
const OUT = LANE0 + LANE_W / 2; // (the middle of a 2-lane path)
const METERS = 10;            // height shown = units x this
const COINS_PER_BRIDGE = 3;   // coins to build a plank bridge over a gap
const TRAIL = 2.6;            // the cart rolls this far behind (or in front of) you
const NEAR_GAP = 1.8;         // standing this close to a gap's edge builds the bridge
const ZOMBIES_AFTER = 15;     // seconds into the first peak before the horde starts coming
const ZOMBIES_FOLLOW = 6;     // on later peaks: they start coming over the bridge this long after you
const ZOMBIE_EVERY = 1.8;     // a new one this often (seconds)...
const MAX_ZOMBIES = 20;       // ...up to this many at once
const ZOMBIE_H = 2.3;         // how tall a zombie is (the climbers are about 2.4)
const ZOMBIE_SPEED = { slow: 1.7, fast: 2.5 }; // really slow (you run at 7)
const ZOMBIE_BRIDGE = 3;      // ...quicker walking over a rope bridge (so they catch up)
const SWARM = 220;            // zombies in the swarm that comes out of the forest
const SWARM_SPEED = [1.2, 2.4];
const TO_TRAIL_MS = 900;      // at the bottom of the path, one joins the trail this often
const FOREST = 150;           // trees in the ring of forest round each mountain
const NIGHT = { sky: '#1b2647', fog: '#263357', light: 0.42 }; // how dark dusk gets
const BRIDGE_CROWD = 70;      // zombies streaming over the rope bridge after you
const LAMP = 1.5;             // how bright a climber's headlamp is (at dusk)
const BUMPED_SAFE = 1.6;      // after a bump, zombies can't get you again for this long (seconds)
const CHICKENS = [            // (feathers, and which lane each likes)
  { body: '#ffffff', lane: 0.2 },
  { body: '#c97b3d', lane: 1.0 },
  { body: '#fff4dc', lane: 0.6 },
  { body: '#e8a33a', lane: 0.1 },
  { body: '#3b3434', lane: 0.9 },
];
const FLOCK_BEHIND = 4.2;     // the first chicken walks this far behind you...
const FLOCK_GAP = 1.1;        // ...and each next one this much further back
const HEN_RUN = 9;            // a chicken's top running speed (you run at 7)
const HEN_FLY = 11;           // ...and flying speed
const COIN_SEEN = 28;         // a coin you ran past this close (along the path) gets fetched
const SHIP_SIZE = 5.5;        // the spaceship on each summit (the climber is about 2 tall)
const SHIP_LANE = 2.3;        // it's parked out towards the edge of the summit...
const SHIP_REACH = 2.2;       // ...walk this close to it to get in
const SHIP_TAP_LOOPS = 1.5;   // tapping it works once you're this many loops from the top
const ZOOM = { near: 8, start: 34 };
const PLAYERS = [
  { name: 'Blue', color: '#2ec4ff' },
  { name: 'Orange', color: '#ff7a45' },
];
const TAU = Math.PI * 2;

// Each peak has its own look. After the last one they start again (but
// keep getting taller and harder).
const THEMES = [
  { name: 'Green Peak', icon: '🌲', rock: '#a8724e', path: '#7cc04a', lines: '#e9f5b8', stone: '#b98a62', base: '#5f9a3a', top: '#f4f8ff', trees: 0.22 },
  { name: 'Rocky Peak', icon: '🪨', rock: '#8c8f98', path: '#a9b07c', lines: '#eef0d8', stone: '#9a9aa4', base: '#7f8a5c', top: '#f4f8ff', trees: 0.08 },
  { name: 'Snow Peak', icon: '❄️', rock: '#b9c8dc', path: '#eef5ff', lines: '#8fb4e0', stone: '#a7b9d2', base: '#dfe9f5', top: '#ffffff', trees: 0.12 },
  { name: 'Volcano', icon: '🌋', rock: '#4a3a38', path: '#7a6650', lines: '#ffb070', stone: '#3c302e', base: '#5a4a3c', top: '#ff6a1a', glowTop: true, trees: 0 },
  { name: 'Crystal Peak', icon: '💎', rock: '#6a50a0', path: '#c4a4ff', lines: '#ffffff', stone: '#7d62b8', base: '#8f78c8', top: '#e6d6ff', glowTop: true, trees: 0 },
];

// ---- A peak's shape: P = { cx, cz, peak, baseR } ----
const rockR = (P, y) => P.baseR * (1 - Math.min(P.peak, Math.max(0, y)) / P.peak);
// The mountain isn't a perfect cone: it bulges out and dips in as you go
// round (ridges and gullies), and the bumps drift as you go up. wave() is
// how much (as a share of the cone's radius: about -0.2 .. 0.2). The rock,
// the path, the climbers and the cart all use the same shape.
const wave = (P, a, y) => 0.09 * Math.sin(3 * a + P.wave[0] + y * 0.06)
  + 0.06 * Math.sin(5 * a + P.wave[1] - y * 0.09)
  + 0.05 * Math.sin(2 * a + P.wave[2] + y * 0.03);
// How far out the rock really is, at angle a and height y.
const rockAt = (P, y, a) => rockR(P, y) * (1 + wave(P, a, y));
const runR = (P, y) => rockR(P, y) + OUT; // (an average: for turning distances into angles)
// How far out lane `lane` (0 = inside, can be in between while moving) is at height y.
const laneR = (P, y, lane, a) => rockAt(P, y, a) + LANE0 + lane * LANE_W;
// Where angle a, height y is (angle 0 = the side facing -z).
const spot = (P, a, y, r = rockAt(P, y, a) + OUT) => new BABYLON.Vector3(P.cx + Math.sin(a) * r, y, P.cz - Math.cos(a) * r);
const wrap = (a) => ((a % TAU) + TAU) % TAU;               // 0 .. 2π
const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));  // -π .. π (the short way round)

export default class Mountain {
  // resume: back from space - carry on from the top of the peak you left
  // ({ peak, coins, collected, zombiesOn, players }, see toTrip()).
  // onSpace(state): got in a spaceship (screens.js flies you off to space).
  // dropOff: you came by rocket from space - it lands and drops you off.
  constructor(world, ui, { onBack, onRestart, onSpace = null, resume = null, dropOff = false }) {
    this.world = world;
    this.ui = ui;
    this.scene = world.scene;
    this.onBack = onBack;
    this.onRestart = onRestart;
    this.onSpace = onSpace;
    const { scene } = this;
    this.root = new BABYLON.TransformNode('mountain', scene);
    this.mats = [];
    this.crossing = null; // walking across a bridge (the game does that bit)

    // A sky, with fog far away so the distance fades into it.
    this.saved = {
      camera: scene.activeCamera, clear: scene.clearColor.clone(),
      fogMode: scene.fogMode, fogColor: scene.fogColor.clone(), fogStart: scene.fogStart, fogEnd: scene.fogEnd,
    };
    const sky = hex('#8fd3ff');
    scene.clearColor = new BABYLON.Color4(sky.r, sky.g, sky.b, 1);
    scene.fogMode = BABYLON.Scene.FOGMODE_LINEAR;
    scene.fogColor = hex('#b9e4ff');
    scene.fogStart = 300;
    scene.fogEnd = 1300;
    this.oldStars = scene.meshes.filter((m) => /^star\d+$/.test(m.name) && m.isEnabled());
    for (const m of this.oldStars) m.setEnabled(false);
    this.glow = scene.getGlowLayerByName('glow');
    // Softer daylight than space (the space lights are strong for dark colours).
    this.lights = ['sky', 'sun'].map((n) => scene.getLightByName(n)).filter(Boolean);
    this.saved.light = this.lights.map((l) => l.intensity);
    this.saved.sunDir = scene.getLightByName('sun')?.direction.clone();
    for (const l of this.lights) l.intensity *= l.name === 'sun' ? 0.5 : 0.75;
    this.dayLight = this.lights.map((l) => l.intensity);

    // Our own camera: perspective, from above, circling the mountain with you.
    this.camera = new BABYLON.TargetCamera('climb-cam', new BABYLON.Vector3(0, 20, -120), scene);
    this.camera.fov = 0.8;
    this.camera.minZ = 0.5;
    this.camera.maxZ = 4000;
    scene.activeCamera = this.camera;
    this.zoom = ZOOM.start;
    this.look = null;
    this.camAngle = 0;

    this.makeBackdrop();
    // The peaks: the one you're on, and the next one (with a bridge to it).
    this.peaks = [];
    this.cur = 0;
    // (Back from space: build the peaks up to the one you were on. Only the
    // one before, that one and the next are kept, like when you climb them.)
    const first = resume ? Math.max(0, Math.floor(resume.peak) || 0) : 0;
    for (let k = 0; k <= first + 1; k++) {
      this.makePeak(k);
      if (this.peaks[k - 3]) this.dropPeak(this.peaks[k - 3]);
    }
    this.cur = first;
    this.backdrop.position.set(this.P.cx, 0, this.P.cz);
    this.collected = resume?.collected || 0;
    this.coins = resume?.coins || 0;
    this.zombies = [];
    this.zClock = 0;          // seconds on this peak (zombies start after a while)
    this.nextZombie = ZOMBIES_AFTER;

    this.runners = [];
    this.addRunner(0);
    this.makeCart();
    this.makeChickens();
    this.makeHud();
    this.started = false;
    this.lost = false;
    if (resume) this.resumeAtTop(resume);
    else if (dropOff) this.startClimbing();
    else this.askZombies();
    this.setUpTouch();
    if (dropOff) this.dropOff(!!resume);
    this.stopFrames = world.onFrame((now, dt) => this.update(now, dt));
    window.mountain = this; // for testing from the browser console
  }

  get P() { return this.peaks[this.cur]; }

  destroy() {
    this.destroyed = true;
    this.stopFrames();
    this.stopTouch();
    const { scene } = this;
    scene.activeCamera = this.saved.camera;
    scene.clearColor = this.saved.clear;
    scene.fogMode = this.saved.fogMode;
    scene.fogColor = this.saved.fogColor;
    scene.fogStart = this.saved.fogStart;
    scene.fogEnd = this.saved.fogEnd;
    this.lights.forEach((l, i) => { l.intensity = this.saved.light[i]; });
    if (this.saved.sunDir) scene.getLightByName('sun').direction.copyFrom(this.saved.sunDir);
    for (const m of this.oldStars) if (!m.isDisposed()) m.setEnabled(true);
    this.clearZombies();
    this.clearSwarm();
    this.clearBridgeCrowd();
    for (const L of this.lamps) L.dispose();
    for (const P of this.peaks) if (P) this.dropPeak(P);
    this.root.dispose(false, false);
    for (const m of this.mats) m.dispose(false, true);
    this.camera.dispose();
    this.ui.innerHTML = '';
  }

  mat(color, { glow = 0, alpha = 1, shiny = 0.08 } = {}, list = this.mats) {
    const m = new BABYLON.StandardMaterial('climb', this.scene);
    m.diffuseColor = hex(color);
    m.specularColor = new BABYLON.Color3(shiny, shiny, shiny);
    if (glow) m.emissiveColor = hex(color).scale(glow);
    if (alpha < 1) m.alpha = alpha;
    list.push(m);
    return m;
  }

  // ---------- Ground, far mountains, clouds (they move along with you) ----------

  makeBackdrop() {
    const { scene } = this;
    this.backdrop = new BABYLON.TransformNode('backdrop', scene);
    this.backdrop.parent = this.root;
    const ground = BABYLON.MeshBuilder.CreateGround('fields', { width: 4000, height: 4000 }, scene);
    ground.position.y = -0.6;
    ground.material = this.mat('#6fae45');
    ground.parent = this.backdrop;
    const river = BABYLON.MeshBuilder.CreateGround('river', { width: 26, height: 4000 }, scene);
    river.position.set(180, -0.5, 0);
    river.rotation.y = 0.5;
    river.material = this.mat('#4aa8e0', { glow: 0.2, shiny: 0.6 });
    river.parent = this.backdrop;
    // Far away mountains with snowy tops, all the way round.
    const far = this.mat('#7d93b8');
    const farSnow = this.mat('#eef4ff', { glow: 0.3 });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU;
      const d = 620 + (i % 3) * 160;
      const h = 110 + ((i * 37) % 90);
      const x = Math.sin(a) * d;
      const z = Math.cos(a) * d;
      const m = BABYLON.MeshBuilder.CreateCylinder('far', { diameterTop: 0, diameterBottom: h * 1.8, height: h, tessellation: 5 }, scene);
      m.position.set(x, h / 2 - 1, z);
      m.rotation.y = i;
      m.material = far;
      m.parent = this.backdrop;
      const cap = BABYLON.MeshBuilder.CreateCylinder('farsnow', { diameterTop: 0, diameterBottom: h * 0.5, height: h * 0.28, tessellation: 5 }, scene);
      cap.position.set(x, h * 0.86 - 1, z);
      cap.rotation.y = i;
      cap.scaling.setAll(1.03);
      cap.material = farSnow;
      cap.parent = this.backdrop;
    }
    // Fluffy clouds drifting round the mountain you're on.
    const cloudMat = this.mat('#ffffff', { glow: 0.75, alpha: 0.92 });
    this.clouds = [];
    for (let i = 0; i < 16; i++) {
      const c = new BABYLON.TransformNode('cloud', scene);
      c.parent = this.root;
      c.angle = Math.random() * TAU;
      c.spread = Math.random();
      c.lift = Math.random();
      for (let k = 0; k < 5; k++) {
        const puff = BABYLON.MeshBuilder.CreateSphere('puff', { diameter: 6 + Math.random() * 6, segments: 8 }, scene);
        puff.material = cloudMat;
        puff.parent = c;
        puff.position.set((k - 2) * 3.5, Math.random() * 2, Math.random() * 3);
        puff.scaling.y = 0.6;
        this.glow?.addExcludedMesh(puff);
      }
      c.speed = 0.02 + Math.random() * 0.03;
      this.clouds.push(c);
    }
  }

  // ---------- A peak: the mountain, its spiral path, stars, and the bridge on ----------

  makePeak(k) {
    const { scene } = this;
    const theme = THEMES[k % THEMES.length];
    const peak = Math.min(MAX_PEAK, FIRST_PEAK + TALLER * k);
    const P = { k, theme, peak, baseR: peak * WIDE, mats: [], trees: [], ledges: [], gems: [], gaps: [], coins: [],
      wave: [k * 1.7 + 0.4, k * 2.3 + 1, k * 0.9 + 2] };
    // Where it stands: the first at the middle, each next one beyond the last
    // one's summit (far enough that their bottoms don't bump).
    const prev = this.peaks[k - 1];
    if (prev) {
      const D = (prev.baseR + P.baseR) * 1.22 + 16; // (room for the bulges too)
      P.cx = prev.cx + Math.sin(prev.outA) * D;
      P.cz = prev.cz - Math.cos(prev.outA) * D;
      P.startA = prev.outA + Math.PI; // the path starts on the side facing the old peak
      P.startY = prev.summitY;        // ...at the height of the bridge
    } else {
      P.cx = 0;
      P.cz = 0;
      P.startA = 0.25;
      P.startY = 0.6; // (the first ledge is one step up from the ground)
    }
    P.node = new BABYLON.TransformNode(`peak${k}`, scene);
    P.node.parent = this.root;
    const m = (c, o) => this.mat(c, o, P.mats);

    // The mountain: a big cone of rock, grass round the bottom.
    const rock = new BABYLON.StandardMaterial('rock', scene);
    rock.diffuseTexture = rockTexture(scene, theme.rock, k + 3);
    rock.diffuseTexture.uScale = 8;
    rock.diffuseTexture.vScale = 3;
    rock.specularColor = new BABYLON.Color3(0.05, 0.05, 0.05);
    P.mats.push(rock);
    const cone = BABYLON.MeshBuilder.CreateCylinder('peak', { diameterTop: 0, diameterBottom: P.baseR * 2, height: peak, tessellation: 72, subdivisions: 40, updatable: true }, scene);
    cone.position.set(P.cx, peak / 2, P.cz);
    bend(cone, P);
    cone.material = rock;
    cone.parent = P.node;
    const grassTop = peak * 0.16;
    const grassCone = BABYLON.MeshBuilder.CreateCylinder('grassy', { diameterTop: rockR(P, grassTop) * 2 + 0.6, diameterBottom: P.baseR * 2 + 1, height: grassTop, tessellation: 72, subdivisions: 8, updatable: true }, scene);
    grassCone.position.set(P.cx, grassTop / 2 - 0.4, P.cz);
    bend(grassCone, P);
    grassCone.material = m(theme.base);
    grassCone.parent = P.node;

    this.makePath(P);

    // The tip above the summit platform: snow (or lava, or crystal).
    const tipFrom = P.summitY - 1;
    const tip = BABYLON.MeshBuilder.CreateCylinder('tip', { diameterTop: 0, diameterBottom: rockR(P, tipFrom) * 2 + 0.6, height: peak - tipFrom, tessellation: 72, subdivisions: 10, updatable: true }, scene);
    tip.position.set(P.cx, (peak + tipFrom) / 2, P.cz);
    bend(tip, P);
    tip.material = m(theme.top, { glow: theme.glowTop ? 0.6 : 0.25 });
    tip.parent = P.node;

    // A ring of forest all the way round the bottom (where the zombies come from).
    this.makeForest(P);
    this.peaks[k] = P;
    // The bridge from the peak before to this one.
    if (prev) this.makeBridge(prev, P);
    this.makeShip(P);
    return P;
  }

  // ---------- The spaceship 🚀 (and coming back from space) ----------

  // Parked at the far end of the summit, out towards the edge, nose pointing
  // along the path.
  makeShip(P) {
    const S = P.summit;
    const a = P.outA + (S.a1 - S.a0) * 0.32;
    const pos = spot(P, a, P.summitY, laneR(P, P.summitY, SHIP_LANE, a));
    const model = this.world.spawn('ship', SHIP_SIZE);
    model.parent = P.node;
    model.position.set(pos.x, P.summitY + 0.9, pos.z);
    model.rotation.y = -a + Math.PI / 2;
    P.trees.push(model); // (its own paint: thrown away with the peak)
    // A glowing ring on the ground round it.
    const ring = BABYLON.MeshBuilder.CreateTorus('ship-ring', { diameter: SHIP_SIZE * 1.15, thickness: 0.18, tessellation: 40 }, this.scene);
    ring.material = this.mat('#7fe3ff', { glow: 1 }, P.mats);
    ring.parent = P.node;
    ring.position.set(pos.x, P.summitY + 0.1, pos.z);
    P.ship = { a, lane: SHIP_LANE, pos, model, ring, y: P.summitY + 0.9 };
  }

  // Back from space: on the summit by the ship, with the cart, chickens
  // just behind. (The game then carries on over the bridge to the next peak.)
  resumeAtTop(R) {
    const P = this.P;
    if (R.players > 1) this.addPlayer2();
    const R0 = runR(P, P.summitY);
    const a = P.ship.a - 3.2 / R0;
    this.runners.forEach((r, i) => {
      Object.assign(r, { a: a - i * 1.6 / R0, y: P.summitY + 0.2, vy: 0, ground: false, dir: 1, lane: 1 - i, laneF: 1 - i, fuel: 1 });
    });
    Object.assign(this.cart, { a: a - TRAIL / R0, y: P.summitY, held: this.runners[0] });
    for (const ch of this.chickens) {
      ch.a = a - (FLOCK_BEHIND + ch.i * FLOCK_GAP) / R0;
      ch.y = P.summitY;
      ch.flying = true; // (they flutter down onto whatever's there)
    }
    this.camAngle = P.ship.a - 0.4;
    this.shipArmed = false; // (walk away from it before it'll take you again)
    this.zombiesOn = R.zombiesOn !== false;
    this.started = true;
    this.zClock = 0;
    this.nextZombie = ZOMBIES_FOLLOW;
  }

  // Came by rocket to the bottom (never been up a peak yet): no question
  // about zombies, it uses the last choice.
  startClimbing() {
    let on = true;
    try { on = localStorage.getItem('donovan-mountain-zombies') !== 'off'; } catch { /* fine */ }
    this.zombiesOn = on;
    this.started = true;
  }

  // The rocket drops you off: down it comes, out hop the climbers, and off it
  // flies again. On top of a peak (top = true) it's that peak's ship (the
  // next peak has its own); at the bottom it's a rocket just for the ride.
  dropOff(top) {
    const P = this.P;
    let sh = P.ship;
    if (!top) {
      const r = this.runners[0];
      const a = r.a + 0.05;
      const pos = spot(P, a, 0, laneR(P, 0, 1, a) + 4.5);
      const model = this.world.spawn('ship', SHIP_SIZE);
      model.parent = this.root;
      model.rotation.y = -a + Math.PI / 2;
      sh = { model, y: 0.9, pos };
    }
    this.arriving = true;
    for (const r of this.runners) r.model.setEnabled(false);
    const { x, z } = sh.pos;
    this.world.animate(1600, (t) => {
      const e = 1 - (1 - t) * (1 - t); // fast, then slowing down to land
      const y = sh.y + 60 * (1 - e);
      sh.model.position.set(x, y, z);
      this.rocketSmoke(x, y - 1, z);
    }, () => {
      if (this.destroyed) return;
      this.arriving = false;
      for (const r of this.runners) r.model.setEnabled(true);
      bawk(0.25, 1);
      this.banner(`🚀 ${P.theme.icon} Mountain Planet!`, top ? `Peak ${this.cur + 1} - on to the next one!` : 'Pull the cart 🛒 to the top!');
      // Off it goes again.
      if (top) {
        P.ship = null;
        sh.ring.dispose();
      }
      this.world.animate(1600, (t) => {
        const y = sh.y + 60 * t * t;
        sh.model.position.set(x, y, z);
        this.rocketSmoke(x, y - 1, z);
      }, () => sh.model.dispose(false, true));
    });
  }

  // A puff of rocket smoke at (x, y, z) that fades away.
  rocketSmoke(x, y, z) {
    if (this.destroyed) return;
    if (!this.smokeMats) this.smokeMats = [this.mat('#ffb347', { glow: 1 }), this.mat('#fff2c4', { glow: 1 })];
    const b = BABYLON.MeshBuilder.CreateSphere('smoke', { diameter: 0.6 + Math.random() * 0.8, segments: 4 }, this.scene);
    b.material = this.smokeMats[Math.random() < 0.5 ? 0 : 1];
    b.position.set(x + (Math.random() - 0.5) * 1.5, y, z + (Math.random() - 0.5) * 1.5);
    this.world.animate(500, (q) => { b.visibility = 1 - q; }, () => b.dispose());
  }

  // Where the game is up to, to carry on after a trip to space.
  toTrip() {
    return { peak: this.cur, coins: this.coins, collected: this.collected, zombiesOn: this.zombiesOn, players: this.runners.length };
  }

  // Bob the ship, and get in if a climber walks into it.
  updateShip(now) {
    const P = this.P;
    const sh = P.ship;
    if (!sh) return false;
    sh.model.position.y = sh.y + Math.sin(now / 500) * 0.25;
    sh.ring.scaling.setAll(1 + 0.06 * Math.sin(now / 250));
    if (this.crossing) return false;
    const near = (r) => Math.abs(turn(r.a - sh.a)) * runR(P, r.y) < SHIP_REACH && Math.abs(r.y - P.summitY) < 1.5
      && Math.abs(r.laneF - sh.lane) < 1.4;
    if (!this.shipArmed) {
      if (!this.runners.some(near)) this.shipArmed = true;
      return false;
    }
    const r = this.runners.find(near);
    if (!r) return false;
    this.blastOff();
    return true;
  }

  // A tap on the ship (from near the top): get in. at = canvas pixels.
  tapShip(at) {
    const P = this.P;
    const sh = P?.ship;
    if (!sh || this.leaving || this.lost || !this.started || !this.onSpace) return false;
    const high = this.crossing || this.runners.some((r) => r.y > P.summitY - LOOP_RISE * SHIP_TAP_LOOPS);
    if (!high) return false;
    const eng = this.scene.getEngine();
    const view = this.camera.viewport.toGlobal(eng.getRenderWidth(), eng.getRenderHeight());
    const p = BABYLON.Vector3.Project(sh.model.position, BABYLON.Matrix.Identity(), this.scene.getTransformMatrix(), view);
    const onScreen = p.z > 0 && p.z < 1 && p.x > 0 && p.y > 0 && p.x < eng.getRenderWidth() && p.y < eng.getRenderHeight();
    if (!onScreen || Math.hypot(p.x - at.x, p.y - at.y) > eng.getRenderWidth() * 0.08) return false;
    this.blastOff();
    return true;
  }

  // Everyone climbs aboard, and up and away it goes!
  blastOff() {
    if (this.leaving || !this.onSpace) return;
    this.leaving = true;
    const P = this.P;
    const sh = P.ship;
    const trip = this.toTrip();
    for (const r of this.runners) r.model.setEnabled(false);
    this.banner('🚀 3, 2, 1... Blast off!', 'Off to space!');
    const from = sh.model.position.clone();
    const size = sh.model.scaling.clone();
    this.world.animate(1600, (t) => {
      sh.model.position.set(from.x, from.y + 60 * t * t, from.z);
      sh.model.scaling.copyFrom(size.scale(1 + t));
      this.rocketSmoke(from.x, from.y + 60 * t * t - 1, from.z);
    }, () => {
      if (!this.destroyed) this.onSpace(trip);
    });
  }

  // The forest round a peak: lots of simple pine trees, all drawn in one go
  // (so it's light). A clearing where the path starts on the first peak.
  makeForest(P) {
    const { scene } = this;
    const leaf = { 'Green Peak': '#2f7d4a', 'Rocky Peak': '#3d6a48', 'Snow Peak': '#dfeaf6', Volcano: '#3a302c', 'Crystal Peak': '#9a72ee' }[P.theme.name] || '#2f7d4a';
    const tree = coloredMesh(scene, [
      ['cyl', { diameterTop: 0, diameterBottom: 2.6, height: 2.6, tessellation: 7 }, 0, 3.3, leaf],
      ['cyl', { diameterTop: 0.4, diameterBottom: 3.4, height: 2.8, tessellation: 7 }, 0, 2.2, leaf],
      ['cyl', { diameterTop: 0.6, diameterBottom: 4.2, height: 2.6, tessellation: 7 }, 0, 1.2, shadeHex(leaf, 0.85)],
      ['cyl', { diameter: 0.55, height: 1.2, tessellation: 6 }, 0, 0.1, '#6b4a2e'],
    ]);
    tree.parent = P.node;
    const mats = [];
    for (let i = 0; i < FOREST; i++) {
      const a = Math.random() * TAU;
      const d = P.baseR * 1.18 + 6 + Math.random() * 26;
      if (P.k === 0 && Math.abs(turn(a - 0.05)) < 0.42 && d < P.baseR * 1.18 + 22) continue; // (the clearing where you start)
      const x = P.cx + Math.sin(a) * d;
      const z = P.cz - Math.cos(a) * d;
      if (this.peaks.some((Q) => Q && Q !== P && Math.hypot(x - Q.cx, z - Q.cz) < Q.baseR * 1.2 + 4)) continue;
      const k = 0.8 + Math.random() * 0.7;
      mats.push(BABYLON.Matrix.Compose(new BABYLON.Vector3(k, k * (0.9 + Math.random() * 0.4), k),
        BABYLON.Quaternion.RotationYawPitchRoll(Math.random() * 6, 0, 0), new BABYLON.Vector3(x, 0, z)));
    }
    const buf = new Float32Array(mats.length * 16);
    mats.forEach((m, i) => m.copyToArray(buf, i * 16));
    tree.thinInstanceSetBuffer('matrix', buf, 16, true);
    P.mats.push(tree.material);
  }

  // Throw a peak away (it's far behind you now).
  dropPeak(P) {
    for (const t of P.trees) t.dispose(false, true);
    P.node.dispose(false, false);
    for (const m of P.mats) m.dispose(false, true);
    this.peaks[P.k] = null;
  }

  tree(P, x, y, z, tall) {
    const t = this.world.spawn(Math.random() < 0.5 ? 'pine' : 'pineCrooked', tall, { by: 'height' });
    t.parent = P.node;
    t.position.set(x, y, z);
    t.rotation.y = Math.random() * 6;
    P.trees.push(t); // (each tree has its own paint, thrown away with it)
    return t;
  }

  // The path: ledges spiralling up round the mountain, then a wide summit
  // platform (where the bridge to the next peak starts).
  makePath(P) {
    const { scene } = this;
    const theme = P.theme;
    const stone = this.mat(theme.stone, {}, P.mats);
    const grass = this.mat(theme.path, {}, P.mats);
    const lines = this.mat(theme.lines, {}, P.mats);
    const built = []; // (all the pieces, joined up at the end so the iPad draws them fast)
    // A ledge from angle a0 to a1 at height y, `lanes` wide (2 or 4): a curved
    // shelf made of short straight pieces, from a bit inside the rock out past
    // the last lane.
    const addLedge = (a0, a1, y, lanes) => {
      const r = runR(P, y);
      if ((a1 - a0) * r < 1.5) return null;
      const wide0 = LANE0 - LANE_W / 2 + lanes * LANE_W + 0.15; // (from the rock to the outside edge)
      const pieces = Math.max(1, Math.ceil((a1 - a0) * (rockR(P, y) + wide0) / 1.6)); // (short pieces, so the curve is smooth)
      for (let k = 0; k < pieces; k++) {
        const b0 = a0 + (a1 - a0) * k / pieces;
        const b1 = a0 + (a1 - a0) * (k + 1) / pieces;
        const mid = (b0 + b1) / 2;
        const inner = rockAt(P, y, mid) - 0.6;
        const outer = rockAt(P, y, mid) + wide0;
        const depth = outer - inner;
        const len = 2 * Math.sin((b1 - b0) / 2) * outer + 0.3;
        const at = spot(P, mid, y, (inner + outer) / 2);
        const body = BABYLON.MeshBuilder.CreateBox('ledge', { width: len, height: 1.4, depth }, scene);
        body.position.set(at.x, y - 0.7, at.z);
        body.rotation.y = -mid;
        body.material = stone;
        body.parent = P.node;
        built.push(body);
        const top = BABYLON.MeshBuilder.CreateBox('path', { width: len + 0.05, height: 0.3, depth: depth + 0.1 }, scene);
        top.position.set(at.x, y - 0.1, at.z);
        top.rotation.y = -mid;
        top.material = grass;
        top.parent = P.node;
        built.push(top);
        for (let l = 1; l < lanes; l++) {
          const lineAt = spot(P, mid, y, rockAt(P, y, mid) + LANE0 - LANE_W / 2 + l * LANE_W);
          const line = BABYLON.MeshBuilder.CreateBox('lane', { width: len * 0.55, height: 0.05, depth: 0.14 }, scene);
          line.position.set(lineAt.x, y + 0.07, lineAt.z);
          line.rotation.y = -mid;
          line.material = lines;
          line.parent = P.node;
          built.push(line);
        }
      }
      const L = { a0, a1, y, r, lanes };
      P.ledges.push(L);
      return L;
    };

    // Round and round: each ledge a bit higher than the last (one time round
    // climbs LOOP_RISE). Between ledges: a step up, or now and then a gap for
    // the jetpack. Later peaks have more gaps and more wide bits.
    const rand = seeded(7 + P.k * 31);
    const gapChance = Math.min(0.3, 0.15 + 0.04 * P.k);
    let a = P.startA;
    let y = P.startY;
    let wide = P.k ? 2 : 0; // (a wide landing where the bridge comes in)
    let lastY = y;
    // On a peak you reached by bridge, the first ledge reaches back past where
    // the bridge lands (so there's ground under you there), and that's where
    // the path starts - you can't walk off the back of it.
    const back = P.k ? 5 / runR(P, y) : 0;
    P.pathStart = P.k ? a - back + 0.6 / runR(P, y) : -Infinity;
    while (rockR(P, y) > TOP_R) {
      const r = runR(P, y);
      const len = (5 + rand() * 6) / r;            // (angles: arc length / radius)
      if (!wide && rand() < 0.15 + 0.02 * P.k) wide = 2 + Math.floor(rand() * 3);
      addLedge(P.ledges.length ? a : a - back, a + len, y, wide ? 4 : 2);
      lastY = y;
      if (wide) wide -= 1;
      const gap = rand() < gapChance && P.ledges.length > 2 ? 4.5 + rand() * 1.5 : 0;
      const step = len + gap / r;
      if (gap) P.gaps.push({ a0: a + len, a1: a + step, y: lastY, built: false }); // (a coin bridge can go here)
      a += step;
      // (never more than a step the cart can roll up - even after a gap)
      y += Math.min(LOOP_RISE * step / TAU, STEP - 0.15);
      if (rand() < P.theme.trees) {
        const ta = a - step + len * rand();
        const t = spot(P, ta, lastY, rockAt(P, lastY, ta) + 0.3);
        this.tree(P, t.x, lastY, t.z, 2.5 + rand() * 2);
      }
    }
    // The summit: one step up, a wide platform with a flag. (Just another
    // ledge - so you land ON it, not under it.)
    const sy = lastY + 0.6;
    const sLen = 9 / runR(P, sy);
    const S = addLedge(a, a + sLen, sy, 4);
    S.summit = true;
    P.summitY = sy;
    P.summit = S;
    P.outA = a + sLen / 2; // the bridge leaves from the middle of it
    const flagAt = spot(P, P.outA - sLen * 0.3, sy, laneR(P, sy, 0, P.outA - sLen * 0.3));
    const pole = BABYLON.MeshBuilder.CreateCylinder('pole', { diameter: 0.25, height: 6 }, scene);
    pole.position.set(flagAt.x, sy + 3, flagAt.z);
    pole.material = this.mat('#dddddd', {}, P.mats);
    pole.parent = P.node;
    P.flag = BABYLON.MeshBuilder.CreateBox('flag', { width: 3, height: 1.8, depth: 0.1 }, scene);
    P.flag.position.set(flagAt.x, sy + 5, flagAt.z);
    P.flag.material = this.mat('#ff4d4d', { glow: 0.3 }, P.mats);
    P.flag.parent = P.node;

    merge(built, P.node);

    // Gold stars along the way, in different lanes.
    const gemMat = glowMaterial(scene, '#ffd84d');
    P.ledges.forEach((L, i) => {
      if (i % 3 !== 1 || L.summit) return;
      const g = BABYLON.MeshBuilder.CreatePolyhedron('star', { type: 1, size: 0.55 }, scene);
      g.material = gemMat;
      g.parent = P.node;
      const ga = (L.a0 + L.a1) / 2;
      const gy = L.y + 1.4;
      const lane = Math.floor(seededPick(i + P.k * 100) * L.lanes);
      g.position.copyFrom(spot(P, ga, gy, laneR(P, L.y, lane, ga)));
      P.gems.push({ a: ga, y: gy, lane, m: g });
    });

    // Coins 🪙 (for building bridges over gaps): on every other ledge, in the
    // middle of the path so you pick them up whichever lane you're in. And
    // always enough: if you've picked up every coin so far, you have the 3 you
    // need at each gap (extra coins go on the ledges just before a gap).
    const coinMat = glowMaterial(scene, '#ffae1f');
    const gapAfter = (L) => P.gaps.some((g) => Math.abs(g.a0 - L.a1) < 1e-6);
    let bank = 0;
    P.ledges.forEach((L, i) => {
      if (L.summit) return;
      let n = i % 2 ? 0 : 1;
      bank += n;
      if (gapAfter(L)) {
        if (bank < COINS_PER_BRIDGE) {
          n += COINS_PER_BRIDGE - bank;
          bank = COINS_PER_BRIDGE;
        }
        bank -= COINS_PER_BRIDGE;
      }
      for (let k = 0; k < n; k++) {
        const c = BABYLON.MeshBuilder.CreateCylinder('coin', { diameter: 0.9, height: 0.14, tessellation: 18 }, scene);
        c.material = coinMat;
        c.parent = P.node;
        const ca = L.a0 + (L.a1 - L.a0) * (n > 1 ? 0.15 + 0.6 * k / (n - 1) : 0.3);
        const cy = L.y + 1.2;
        c.position.copyFrom(spot(P, ca, cy, laneR(P, L.y, (L.lanes - 1) / 2, ca)));
        P.coins.push({ a: ca, y: cy, m: c });
      }
    });
  }

  // A plank bridge over gap g (built with coins).
  buildGapBridge(P, g) {
    const { scene } = this;
    g.built = true;
    const wood = this.mat('#a8743f', {}, P.mats);
    const dark = this.mat('#6a4424', {}, P.mats);
    const y = g.y;
    const wide0 = LANE0 - LANE_W / 2 + MAX_LANES * LANE_W + 0.15; // (as wide as the widest path)
    const planks = Math.max(3, Math.ceil((g.a1 - g.a0) * (rockR(P, y) + wide0) / 0.8));
    for (let i = 0; i < planks; i++) {
      const mid = g.a0 + (g.a1 - g.a0) * (i + 0.5) / planks;
      const inner = rockAt(P, y, mid) - 0.2;
      const outer = rockAt(P, y, mid) + wide0;
      const at = spot(P, mid, y, (inner + outer) / 2);
      const plank = BABYLON.MeshBuilder.CreateBox('plank', { width: 0.65, height: 0.25, depth: outer - inner }, scene);
      plank.position.set(at.x, y - 0.12, at.z);
      plank.rotation.y = -mid;
      plank.material = i % 3 ? wood : dark;
      plank.parent = P.node;
    }
    P.ledges.push({ a0: g.a0 - 0.02, a1: g.a1 + 0.02, y, r: runR(P, y), lanes: MAX_LANES });
    this.pop('🌉 Bridge built!', '#ffd84d');
  }

  // A rope bridge from the top of peak A to the start of the path on peak B:
  // wooden planks with a little sag, rope rails, posts at each end.
  makeBridge(A, B) {
    const { scene } = this;
    const from = spot(A, A.outA, A.summitY, laneR(A, A.summitY, 3, A.outA) + 0.6);
    const to = spot(B, B.startA, B.startY, laneR(B, B.startY, 3, B.startA) + 0.6);
    const len = BABYLON.Vector3.Distance(from, to);
    const sag = Math.min(4, len * 0.04);
    const dir = to.subtract(from).normalize();
    const side = new BABYLON.Vector3(dir.z, 0, -dir.x);
    const at = (t) => BABYLON.Vector3.Lerp(from, to, t).add(new BABYLON.Vector3(0, -sag * Math.sin(Math.PI * t), 0));
    A.bridge = { from, to, len, at };
    const built = [];
    const wood = this.mat('#9a6a3c', {}, A.mats);
    const dark = this.mat('#6a4424', {}, A.mats);
    const rope = this.mat('#d8c08a', {}, A.mats);
    const turnY = Math.atan2(dir.x, dir.z);
    const planks = Math.ceil(len / 0.9);
    for (let i = 0; i <= planks; i++) {
      const p = at(i / planks);
      const plank = BABYLON.MeshBuilder.CreateBox('plank', { width: 3.4, height: 0.2, depth: 0.7 }, scene);
      plank.position.set(p.x, p.y - 0.1, p.z);
      plank.rotation.y = turnY;
      plank.material = i % 3 ? wood : dark;
      plank.parent = A.node;
      built.push(plank);
    }
    // Rope rails on both sides, in short straight bits that follow the sag.
    for (const s of [-1, 1]) {
      const bits = 24;
      for (let i = 0; i < bits; i++) {
        const p0 = at(i / bits).add(side.scale(s * 1.7)).add(new BABYLON.Vector3(0, 1.1, 0));
        const p1 = at((i + 1) / bits).add(side.scale(s * 1.7)).add(new BABYLON.Vector3(0, 1.1, 0));
        const piece = BABYLON.MeshBuilder.CreateCylinder('rope', { diameter: 0.12, height: BABYLON.Vector3.Distance(p0, p1) + 0.05, tessellation: 6 }, scene);
        piece.position.copyFrom(p0.add(p1).scale(0.5));
        piece.lookAt(p1);
        piece.rotation.x += Math.PI / 2;
        piece.material = rope;
        piece.parent = A.node;
        built.push(piece);
      }
      for (const end of [from, to]) {
        const post = BABYLON.MeshBuilder.CreateCylinder('post', { diameter: 0.35, height: 2.4, tessellation: 8 }, scene);
        post.position.copyFrom(end.add(side.scale(s * 1.8)).add(new BABYLON.Vector3(0, 0.8, 0)));
        post.material = dark;
        post.parent = A.node;
        built.push(post);
      }
    }
    merge(built, A.node);
  }

  // Is angle a over ledge L? (Any time round - angles wrap.)
  over(L, a, y) {
    const pad = 0.3 / runR(this.P, y);
    return wrap(a - L.a0 + pad) <= L.a1 - L.a0 + 2 * pad;
  }

  // ---------- Climbers ----------

  addRunner(i) {
    const P = PLAYERS[i];
    const r = {
      i, name: P.name, color: P.color,
      a: -0.1 - i * 0.08, y: 0, vy: 0, dir: 1, running: false, goal: null, mode: 'auto', lane: 0, laneF: 0, ground: true,
      fuel: 1, boosting: false,
    };
    r.model = this.makeRunnerModel(P.color);
    this.runners.push(r);
    return r;
  }

  // A little climber: body in the player's colour, a jetpack on the back.
  // Built facing +x (to the right); turned to face along the path.
  makeRunnerModel(color) {
    const { scene } = this;
    const node = new BABYLON.TransformNode('runner', scene);
    node.parent = this.root;
    const jacket = this.mat(color);
    const skin = this.mat('#f0c39a');
    const pants = this.mat('#4b3a2a');
    const metal = this.mat('#8a8f9c', { shiny: 0.5 });
    const part = (mesh, mat, x, y, z) => { mesh.material = mat; mesh.parent = node; mesh.position.set(x, y, z); return mesh; };
    part(BABYLON.MeshBuilder.CreateCapsule('body', { radius: 0.32, height: 1.1, tessellation: 10 }, scene), jacket, 0, 1.25, 0);
    part(BABYLON.MeshBuilder.CreateSphere('head', { diameter: 0.6, segments: 10 }, scene), skin, 0.04, 2.05, 0);
    part(BABYLON.MeshBuilder.CreateSphere('hair', { diameter: 0.62, segments: 10, slice: 0.55 }, scene), pants, 0.0, 2.1, 0);
    // Jetpack and its flame.
    part(BABYLON.MeshBuilder.CreateBox('pack', { width: 0.36, height: 0.7, depth: 0.5 }, scene), metal, -0.42, 1.35, 0);
    const flame = part(BABYLON.MeshBuilder.CreateCylinder('jet', { diameterTop: 0.34, diameterBottom: 0, height: 0.9, tessellation: 10 }, scene),
      glowMaterial(scene, '#ff9a2e'), -0.42, 0.6, 0);
    node.flame = flame;
    // A headlamp (it gets dark when the zombies come).
    part(BABYLON.MeshBuilder.CreateSphere('lamp', { diameter: 0.2, segments: 6 }, scene), glowMaterial(scene, '#fff3b0'), 0.3, 2.15, 0);
    const lamp = new BABYLON.PointLight('headlamp', new BABYLON.Vector3(0.6, 2.6, 0), scene);
    lamp.parent = node;
    lamp.diffuse = hex('#ffe7b0');
    lamp.specular = hex('#ffe7b0').scale(0.3);
    lamp.range = 16;
    lamp.intensity = 0;
    this.lamps = this.lamps || [];
    this.lamps.push(lamp);
    // Legs and arms swing from the hips and shoulders.
    const limb = (mat, x, y, len, w) => {
      const pivot = new BABYLON.TransformNode('limb', scene);
      pivot.parent = node;
      pivot.position.set(x, y, 0);
      const m = BABYLON.MeshBuilder.CreateBox('l', { width: w, height: len, depth: w }, scene);
      m.material = mat;
      m.parent = pivot;
      m.position.y = -len / 2;
      return pivot;
    };
    node.legs = [limb(pants, 0, 0.75, 0.75, 0.2), limb(pants, 0, 0.75, 0.75, 0.2)];
    node.legs[0].position.z = -0.14;
    node.legs[1].position.z = 0.14;
    node.arms = [limb(jacket, 0.05, 1.62, 0.65, 0.16), limb(jacket, 0.05, 1.62, 0.65, 0.16)];
    node.arms[0].position.z = -0.36;
    node.arms[1].position.z = 0.36;
    return node;
  }

  // ---------- Zombies ----------

  // Every frame (not on a bridge): bring on zombies now and then, move them,
  // and see if they bump anyone.
  zombieTime(s, now) {
    this.zClock += s;
    // 15 seconds in: here they come, out of the forest.
    if (!this.swarm && this.zClock >= ZOMBIES_AFTER) this.startSwarm(now);
    if (this.swarm) this.moveSwarm(s, now);
    // On later peaks, a whole crowd follows you over the rope bridge.
    if (this.cur > 0 && !this.bridgeCrowd && this.zClock >= ZOMBIES_FOLLOW) this.startBridgeCrowd(now);
    if (this.bridgeCrowd) this.moveBridgeCrowd(s, now);
    for (const z of [...this.zombies]) this.moveZombie(z, s, now);
  }

  // ---------- The swarm ----------

  // The camera pulls back, dusk falls, and the swarm comes out of the trees
  // from all round the mountain.
  // A simple zombie (for crowds: drawn many times at once).
  crowdMesh() {
    const mesh = coloredMesh(this.scene, [
      ['box', { width: 0.22, height: 0.75, depth: 0.25 }, -0.17, 0.38, '#3e3a33'],   // legs
      ['box', { width: 0.22, height: 0.75, depth: 0.25 }, 0.17, 0.38, '#3e3a33'],
      ['box', { width: 0.72, height: 0.95, depth: 0.42 }, 0, 1.2, '#55658a'],       // shirt
      ['sph', { diameter: 0.6, segments: 6 }, 0, 1.95, '#86b07e'],                  // head
      ['box', { width: 0.16, height: 0.16, depth: 0.8, z: 0.38 }, -0.3, 1.5, '#86b07e'], // arms out in front
      ['box', { width: 0.16, height: 0.16, depth: 0.8, z: 0.38 }, 0.3, 1.5, '#86b07e'],
    ]);
    mesh.parent = this.root;
    return mesh;
  }

  startSwarm(now) {
    const P = this.P;
    const mesh = this.crowdMesh();
    const crowd = [];
    for (let i = 0; i < SWARM; i++) {
      crowd.push({
        a: Math.random() * TAU,
        d: P.baseR * 1.2 + 8 + Math.random() * 24, // (in among the trees)
        speed: SWARM_SPEED[0] + Math.random() * (SWARM_SPEED[1] - SWARM_SPEED[0]),
        wait: Math.random() * 6,                    // (they don't all come at once)
        phase: Math.random() * 10,
        gone: false,
      });
    }
    this.swarm = { P, mesh, crowd, buf: new Float32Array(SWARM * 16), nextToTrail: now };
    mesh.thinInstanceSetBuffer('matrix', this.swarm.buf, 16, false);
    // The big moment: pull back to see the whole mountain, and get dark.
    if (!this.nightfall) {
      this.nightfall = { t: 0 };
      this.zoomOverride = { until: now + 4500, dist: Math.max(150, P.peak * 2.2) };
      this.banner('🧟 Here they come!', 'Zombies from the forest - keep climbing!');
    }
  }

  moveSwarm(s, now) {
    const S = this.swarm;
    const P = S.P;
    if (P !== this.P) return;
    const m = new BABYLON.Matrix();
    const q = new BABYLON.Quaternion();
    const one = new BABYLON.Vector3(1, 1, 1);
    const pos = new BABYLON.Vector3();
    for (let i = 0; i < S.crowd.length; i++) {
      const z = S.crowd[i];
      if (z.gone) {
        BABYLON.Matrix.ScalingToRef(0, 0, 0, m);
        m.copyToArray(S.buf, i * 16);
        continue;
      }
      z.wait -= s;
      const edge = rockAt(P, 0, z.a) + 3; // (the foot of the mountain)
      let moving = false;
      if (z.wait <= 0) {
        if (z.d > edge) {
          z.d = Math.max(edge, z.d - z.speed * s);   // shuffle in towards the mountain
          moving = true;
        } else if (P.k === 0) {
          // At the bottom: shuffle round towards where the path starts.
          const toStart = turn(P.startA - 0.1 - z.a);
          if (Math.abs(toStart) > 0.02) {
            z.a += Math.sign(toStart) * Math.min(Math.abs(toStart), z.speed * 0.5 * s / z.d);
            moving = true;
          }
          // ...and there, one at a time, they join the trail (up to 20 on it).
          if (Math.abs(toStart) < 0.3 && this.zombies.length < MAX_ZOMBIES && now >= S.nextToTrail) {
            S.nextToTrail = now + TO_TRAIL_MS;
            z.gone = true;
            this.addZombie(now, { a: z.a, y: 0 });
            continue;
          }
        }
      }
      const bob = moving ? Math.abs(Math.sin(now / 180 + z.phase)) * 0.15 : 0;
      pos.set(P.cx + Math.sin(z.a) * z.d, bob, P.cz - Math.cos(z.a) * z.d);
      BABYLON.Quaternion.RotationYawPitchRollToRef(-z.a + Math.sin(now / 400 + z.phase) * 0.25, 0, Math.sin(now / 300 + z.phase) * 0.06, q);
      BABYLON.Matrix.ComposeToRef(one, q, pos, m);
      m.copyToArray(S.buf, i * 16);
    }
    S.mesh.thinInstanceBufferUpdated('matrix');
  }

  // The rope bridge you just came over, packed with zombies following you.
  // At this end they step off one at a time and climb after you (up to 20
  // on the path); the rest wait their turn on the bridge.
  startBridgeCrowd(now) {
    const B = this.peaks[this.cur - 1]?.bridge;
    if (!B) return;
    const mesh = this.crowdMesh();
    const list = [];
    for (let i = 0; i < BRIDGE_CROWD; i++) {
      list.push({ t: -i * 0.028 - Math.random() * 0.02, side: (Math.random() - 0.5) * 2.6, phase: Math.random() * 10, gone: false });
    }
    this.bridgeCrowd = { mesh, list, B, buf: new Float32Array(BRIDGE_CROWD * 16), next: now };
    mesh.thinInstanceSetBuffer('matrix', this.bridgeCrowd.buf, 16, false);
  }

  moveBridgeCrowd(s, now) {
    const C = this.bridgeCrowd;
    const P = this.P;
    const { B } = C;
    const along = B.to.subtract(B.from).normalize();
    const perp = new BABYLON.Vector3(along.z, 0, -along.x);
    const yaw = Math.atan2(along.x, along.z);
    const m = new BABYLON.Matrix();
    const q = new BABYLON.Quaternion();
    const one = new BABYLON.Vector3(1, 1, 1);
    let waiting = 0;
    C.list.forEach((z, i) => {
      if (!z.gone) {
        const end = 0.97 - waiting * 0.006; // (a queue at the far end)
        if (z.t < end) z.t = Math.min(end, z.t + ZOMBIE_BRIDGE * s / B.len);
        if (z.t >= end - 1e-6) {
          if (this.zombies.length < MAX_ZOMBIES && now >= C.next && waiting === 0) {
            C.next = now + TO_TRAIL_MS * 0.7;
            z.gone = true;
            this.addZombie(now, { a: P.startA + 0.02, y: P.startY });
          } else {
            waiting += 1;
          }
        }
      }
      if (z.gone || z.t < 0) {
        BABYLON.Matrix.ScalingToRef(0, 0, 0, m);
      } else {
        const pos = B.at(z.t).add(perp.scale(z.side));
        pos.y += Math.abs(Math.sin(now / 180 + z.phase)) * 0.12;
        BABYLON.Quaternion.RotationYawPitchRollToRef(yaw + Math.sin(now / 400 + z.phase) * 0.25, 0, 0, q);
        BABYLON.Matrix.ComposeToRef(one, q, pos, m);
      }
      m.copyToArray(C.buf, i * 16);
    });
    C.mesh.thinInstanceBufferUpdated('matrix');
  }

  clearBridgeCrowd() {
    if (!this.bridgeCrowd) return;
    this.bridgeCrowd.mesh.material?.dispose();
    this.bridgeCrowd.mesh.dispose();
    this.bridgeCrowd = null;
  }

  clearSwarm() {
    if (!this.swarm) return;
    this.swarm.mesh.material?.dispose();
    this.swarm.mesh.dispose();
    this.swarm = null;
  }

  // Dusk: the sky, fog and light fade darker over a few seconds.
  darken(s) {
    const N = this.nightfall;
    if (N) for (const L of this.lamps) L.intensity = LAMP * N.t; // (headlamps on as it gets dark)
    if (!N || N.t >= 1) return;
    N.t = Math.min(1, N.t + s / 3);
    const { scene } = this;
    const sky = BABYLON.Color3.Lerp(hex('#8fd3ff'), hex(NIGHT.sky), N.t);
    scene.clearColor = new BABYLON.Color4(sky.r, sky.g, sky.b, 1);
    scene.fogColor = BABYLON.Color3.Lerp(hex('#b9e4ff'), hex(NIGHT.fog), N.t);
    this.lights.forEach((l, i) => { l.intensity = this.dayLight[i] * (1 - (1 - NIGHT.light) * N.t); });
  }

  // A zombie comes from the bottom: on the first peak, up out of the ground
  // where the path starts; on later peaks, walking over the rope bridge
  // after you.
  addZombie(now, at = null) {
    const P = this.P;
    const kind = Math.random() < 0.2 + 0.05 * this.cur ? 'fast' : 'slow';
    const model = makeZombie(this, kind);
    model.scaling.setAll(ZOMBIE_H / (kind === 'fast' ? 106 : 112));
    model.walk();
    const z = { a: 0, y: 0, vy: 0, ground: true, lane: 0, laneF: 0, kind, speed: ZOMBIE_SPEED[kind], model, born: now, pausedUntil: now + 700 };
    const before = this.peaks[this.cur - 1];
    if (at) {
      // (out of the swarm, at the foot of the path)
      z.a = at.a;
      z.y = at.y;
      z.lane = z.laneF = Math.random() < 0.5 ? 0 : 1;
      z.born = now - 1000;
    } else if (before?.bridge) {
      z.onBridge = { t: 0, B: before.bridge, side: (Math.random() - 0.5) * 2.4 };
      z.born = now - 1000; // (no climbing out of the ground: they walk on)
    } else {
      z.a = P.startA - (6 + Math.random() * 10) / runR(P, 0);
      z.y = 0;
      z.lane = z.laneF = Math.random() < 0.5 ? 0 : 1;
    }
    this.zombies.push(z);
  }

  moveZombie(z, s, now) {
    const P = this.P;
    // Walking over the rope bridge from the last peak.
    if (z.onBridge) {
      const W = z.onBridge;
      W.t += ZOMBIE_BRIDGE * s / W.B.len;
      if (W.t >= 1) {
        z.onBridge = null;
        z.a = P.startA + 0.02;
        z.y = P.startY;
        z.lane = z.laneF = Math.floor(Math.random() * 4);
      } else {
        const along = W.B.to.subtract(W.B.from).normalize();
        const side = new BABYLON.Vector3(along.z, 0, -along.x).scale(W.side);
        z.model.position.copyFrom(W.B.at(W.t).add(side));
        z.model.rotation.y = Math.atan2(along.x, along.z);
        bobZombieArms(z.model, z.kind);
        return;
      }
    }
    // Go after the nearest climber (along the path).
    let r = this.runners[0];
    let best = Infinity;
    for (const q of this.runners) {
      const d = Math.abs(q.a - z.a) * runR(P, q.y) + Math.abs(q.y - z.y) * 3;
      if (d < best) { best = d; r = q; }
    }
    const R = laneR(P, z.y, z.laneF, z.a);
    if (now > z.pausedUntil) {
      // Up the path if you're above it, down if you're below, else straight at you.
      const dir = r.y > z.y + 2 ? 1 : r.y < z.y - 2 ? -1 : Math.sign(r.a - z.a) || 1;
      z.dir = dir;
      z.a += dir * z.speed * s / R;
      // Slowly drift over to your lane.
      z.laneF += Math.max(-0.6 * s, Math.min(0.6 * s, r.laneF - z.laneF));
    }
    // Falling, and landing on the path (no flying: a gap with no bridge = down it goes).
    z.vy = Math.max(-28, z.vy - GRAVITY * s);
    const wasGround = z.ground;
    if (wasGround) z.fallFrom = z.y;
    const oldY = z.y;
    z.y += z.vy * s;
    z.ground = false;
    for (const L of P.ledges) {
      if (Math.abs(L.y - z.y) > 3 || !this.over(L, z.a, z.y)) continue;
      if (z.laneF > L.lanes - 0.5) continue;
      const falling = z.vy <= 0 && oldY >= L.y - 0.05 && z.y <= L.y;
      const stepUp = wasGround && z.vy <= 0 && L.y > oldY && L.y - oldY <= STEP;
      if (falling || stepUp) {
        z.y = L.y;
        z.vy = 0;
        z.ground = true;
      }
    }
    if (z.y <= 0) {
      z.y = 0;
      z.vy = 0;
      z.ground = true;
    }
    // Fallen off (a gap with no bridge)? It's out of the game.
    if (z.fallFrom - z.y > 3 || (this.cur > 0 && z.y < P.startY - 10)) {
      this.dropZombie(z);
      return;
    }
    // Put it there: climbing up out of the path when it first comes.
    const m = z.model;
    m.position.copyFrom(spot(P, z.a, z.y - 0.15, laneR(P, z.y, z.laneF, z.a)));
    const grow = Math.min(1, (now - z.born) / 600);
    m.position.y -= (1 - grow) * ZOMBIE_H;
    const t = (z.dir || 1);
    m.rotation.y = Math.atan2(Math.cos(z.a) * t, Math.sin(z.a) * t); // (facing along the path)
    bobZombieArms(m, z.kind);
    // Got to the cart? Then they've got it - you lose!
    const c = this.cart;
    if (Math.abs(turn(c.a - z.a)) * runR(P, c.y) < 1.3 && Math.abs(c.y - z.y) < 1.5) {
      this.lose();
      return;
    }
    // Bumped into a climber?
    for (const q of this.runners) {
      if (now < (q.safeUntil || 0)) continue;
      if (Math.abs(turn(q.a - z.a)) * runR(P, q.y) < 1.1 && Math.abs(q.y - z.y) < 1.6 && Math.abs(q.laneF - z.laneF) < 0.8) {
        this.bump(q, z, now);
      }
    }
  }

  // A zombie got you: knocked back (up and away), the cart lets go, a coin
  // drops. Then a moment where they can't get you again.
  bump(r, z, now) {
    const P = this.P;
    r.safeUntil = now + BUMPED_SAFE * 1000;
    r.vy = 9;
    r.ground = false;
    r.a += (Math.sign(r.a - z.a) || -z.dir || 1) * 2.2 / runR(P, r.y);
    r.running = false;
    r.goal = null;
    z.pausedUntil = now + 1200;
    if (this.cart.held === r) this.letGoCart('🧟 Bonk! You dropped the cart');
    else this.pop('🧟 Bonk!', r.color);
    if (this.coins > 0) {
      this.coins -= 1;
      setTimeout(() => this.pop('-1 🪙', '#ffae1f'), 500);
    }
  }

  dropZombie(z) {
    z.model.dispose();
    this.zombies.splice(this.zombies.indexOf(z), 1);
  }

  clearZombies() {
    for (const z of [...this.zombies]) this.dropZombie(z);
  }

  // ---------- The cart ----------

  makeCart() {
    const { scene } = this;
    const node = new BABYLON.TransformNode('cart', scene);
    node.parent = this.root;
    const wood = this.mat('#8a5a2b');
    const metal = this.mat('#5a5f6e', { shiny: 0.5 });
    const gold = glowMaterial(scene, '#ffd84d');
    const box = (w, h, d, m, x, y, z) => {
      const b = BABYLON.MeshBuilder.CreateBox('cart', { width: w, height: h, depth: d }, scene);
      b.material = m;
      b.parent = node;
      b.position.set(x, y, z);
      return b;
    };
    box(1.7, 0.8, 1.2, wood, 0, 0.75, 0);         // the tub
    box(1.8, 0.12, 1.3, metal, 0, 1.18, 0);       // rim
    box(1.8, 0.12, 1.3, metal, 0, 0.36, 0);       // bottom band
    for (const [x, z] of [[-0.55, -0.62], [0.55, -0.62], [-0.55, 0.62], [0.55, 0.62]]) {
      const w = BABYLON.MeshBuilder.CreateCylinder('wheel', { diameter: 0.55, height: 0.14, tessellation: 12 }, scene);
      w.rotation.x = Math.PI / 2;
      w.material = metal;
      w.parent = node;
      w.position.set(x, 0.28, z);
    }
    // Treasure inside!
    for (let i = 0; i < 6; i++) {
      const n = BABYLON.MeshBuilder.CreateSphere('nugget', { diameter: 0.32 + Math.random() * 0.15, segments: 6 }, scene);
      n.material = gold;
      n.parent = node;
      n.position.set((Math.random() - 0.5) * 1.1, 1.15 + Math.random() * 0.12, (Math.random() - 0.5) * 0.7);
    }
    const rope = BABYLON.MeshBuilder.CreateCylinder('cartRope', { diameter: 0.07, height: 1, tessellation: 6 }, scene);
    rope.material = this.mat('#d8c08a');
    rope.parent = this.root;
    const r = this.runners[0];
    this.cart = { a: r.a - TRAIL / runR(this.P, 0), y: 0, lane: 0, held: r, model: node, rope };
  }

  // Where the cart can stand at angle a, near height y (a ledge, a coin
  // bridge, or the ground) - or null if there's nothing there (a gap!).
  cartGround(P, a, y) {
    let best = null;
    for (const L of P.ledges) {
      if (Math.abs(L.y - y) > STEP + 0.05 || !this.over(L, a, y)) continue;
      if (best === null || L.y > best) best = L.y;
    }
    if (best === null && y <= STEP) best = 0;
    return best;
  }

  letGoCart(why) {
    this.cart.dropped = this.cart.held;
    this.cart.held = null;
    this.pop(why, '#ffd84d');
  }

  // Every frame: the cart rolls along behind whoever's holding it. If it
  // would roll into a gap (or they fly or fall away), the rope lets go.
  // Walk into it to grab it again.
  moveCart(s) {
    const c = this.cart;
    const P = this.P;
    const r = c.held;
    if (r) {
      if (Math.abs(r.y - c.y) > 3.2) {
        this.letGoCart(this.coins >= COINS_PER_BRIDGE || r.vy > 0
          ? '🛒 The cart can\'t fly! Build a bridge'
          : '🛒 The cart let go!');
      } else {
        const R = laneR(P, r.y, r.laneF, r.a);
        const side = Math.sign(turn(c.a - r.a)) || -r.dir;   // (it stays on the side it's on: pulled or pushed)
        const want = Math.max(P.pathStart, r.a + side * TRAIL / R);
        if (Math.abs(turn(want - c.a)) * R > 0.01) {
          const gy = this.cartGround(P, want, c.y);
          if (gy === null) this.letGoCart(`🛒 Stuck at a gap! ${COINS_PER_BRIDGE} 🪙 builds a bridge`);
          else {
            c.a = want;
            c.y = gy;
          }
        }
        c.lane += (Math.min(r.laneF, 1) - c.lane) * (1 - Math.pow(0.001, s));
      }
    } else {
      for (const q of this.runners) {
        // (walk into it to grab it - but not one you just let go of while you're still beside it)
        const close = Math.abs(turn(q.a - c.a)) * runR(P, q.y) < 1.8 && Math.abs(q.y - c.y) < 1.3;
        if (c.dropped === q) {
          if (!close) c.dropped = null;
          continue;
        }
        if (q.ground && close) {
          c.held = q;
          this.pop('🛒 Got the cart!', q.color);
          break;
        }
      }
    }
    this.placeCart(spot(P, c.a, c.y, laneR(P, c.y, c.lane, c.a)), -c.a);
  }

  placeCart(pos, face) {
    const c = this.cart;
    c.model.position.copyFrom(pos);
    c.model.rotation.y = face;
    c.pos = pos;
    // The rope, from the holder's hand to the cart.
    const r = c.held;
    c.rope.setEnabled(!!r);
    if (!r) return;
    const hand = r.model.position.add(new BABYLON.Vector3(0, 1.2, 0));
    const end = pos.add(new BABYLON.Vector3(0, 0.9, 0));
    const len = BABYLON.Vector3.Distance(hand, end);
    c.rope.position.copyFrom(hand.add(end).scale(0.5));
    c.rope.scaling.y = Math.max(0.1, len);
    c.rope.lookAt(end);
    c.rope.rotation.x += Math.PI / 2;
  }

  // A tap at screen spot `at` (canvas pixels): was it on the cart? Then let
  // go of it - or, if it's loose and climber r is right next to it, grab it.
  tapCart(at, r) {
    const c = this.cart;
    if (!c.pos || this.crossing) return false;
    const eng = this.scene.getEngine();
    const view = this.camera.viewport.toGlobal(eng.getRenderWidth(), eng.getRenderHeight());
    const p = BABYLON.Vector3.Project(c.pos.add(new BABYLON.Vector3(0, 0.8, 0)), BABYLON.Matrix.Identity(), this.scene.getTransformMatrix(), view);
    if (Math.hypot(p.x - at.x, p.y - at.y) > eng.getRenderWidth() * 0.07) return false;
    if (c.held) {
      this.letGoCart('🛒 Let go of the cart');
      return true;
    }
    if (r.ground && Math.abs(turn(r.a - c.a)) * runR(this.P, r.y) < 4 && Math.abs(r.y - c.y) < 1.3) {
      c.held = r;
      this.pop('🛒 Got the cart!', r.color);
      return true;
    }
    return false;
  }

  // ---------- Chickens 🐔 ----------

  makeChickens() {
    const red = this.mat('#e0302a');
    const beak = this.mat('#ffb21f');
    const eye = this.mat('#111111');
    const R = runR(this.P, 0);
    const lead = this.runners[0];
    this.chickens = CHICKENS.map((C, i) => {
      const ch = {
        i, a: lead.a - (FLOCK_BEHIND + i * FLOCK_GAP) / R, y: 0, lane: C.lane, homeLane: C.lane,
        dir: 1, flying: false, moving: false, job: null, phase: Math.random() * 10,
        model: this.makeChickenModel(this.mat(C.body), red, beak, eye),
      };
      this.placeChicken(ch, spot(this.P, ch.a, ch.y, laneR(this.P, 0, ch.lane, ch.a)), -ch.a, 0);
      return ch;
    });
    this.nextCluck = 0;
    this.nextFlap = 0;
    this.nextCoinLook = 0;
  }

  // A little chicken, built facing +x (like the climbers).
  makeChickenModel(feathers, red, beak, eye) {
    const { scene } = this;
    const node = new BABYLON.TransformNode('chicken', scene);
    node.parent = this.root;
    const part = (mesh, mat, parent, x, y, z) => { mesh.material = mat; mesh.parent = parent; mesh.position.set(x, y, z); return mesh; };
    const pivot = (parent, x, y, z) => { const p = new BABYLON.TransformNode('hinge', scene); p.parent = parent; p.position.set(x, y, z); return p; };
    const body = pivot(node, 0, 0, 0); // (tips forward when flying)
    node.body = body;
    part(BABYLON.MeshBuilder.CreateSphere('hen', { diameter: 0.7, segments: 10 }, scene), feathers, body, 0, 0.62, 0).scaling.set(1.15, 0.9, 0.85);
    const tail = part(BABYLON.MeshBuilder.CreateSphere('tail', { diameter: 0.4, segments: 6 }, scene), feathers, body, -0.38, 0.82, 0);
    tail.scaling.set(0.6, 1.1, 0.5);
    tail.rotation.z = 0.5;
    // Head (it pecks), with a red comb, a beak and eyes.
    const head = pivot(body, 0.3, 0.84, 0);
    node.head = head;
    part(BABYLON.MeshBuilder.CreateSphere('head', { diameter: 0.36, segments: 8 }, scene), feathers, head, 0.06, 0.14, 0);
    part(BABYLON.MeshBuilder.CreateBox('comb', { width: 0.18, height: 0.13, depth: 0.05 }, scene), red, head, 0.06, 0.34, 0);
    part(BABYLON.MeshBuilder.CreateSphere('wattle', { diameter: 0.09, segments: 4 }, scene), red, head, 0.2, 0.02, 0);
    const b = part(BABYLON.MeshBuilder.CreateCylinder('beak', { diameterTop: 0, diameterBottom: 0.11, height: 0.17, tessellation: 6 }, scene), beak, head, 0.27, 0.12, 0);
    b.rotation.z = -Math.PI / 2;
    for (const z of [-0.12, 0.12]) part(BABYLON.MeshBuilder.CreateSphere('eye', { diameter: 0.06, segments: 4 }, scene), eye, head, 0.17, 0.19, z);
    // Wings (they flap) and legs (they run).
    node.wings = [-1, 1].map((side) => {
      const w = pivot(body, 0, 0.72, side * 0.27);
      const m = part(BABYLON.MeshBuilder.CreateSphere('wing', { diameter: 0.5, segments: 6 }, scene), feathers, w, -0.03, -0.06, side * 0.05);
      m.scaling.set(1, 0.55, 0.22);
      w.side = side;
      return w;
    });
    node.legs = [-0.1, 0.1].map((z) => {
      const leg = pivot(node, 0, 0.34, z);
      part(BABYLON.MeshBuilder.CreateCylinder('leg', { diameter: 0.06, height: 0.34, tessellation: 5 }, scene), beak, leg, 0, -0.17, 0);
      part(BABYLON.MeshBuilder.CreateBox('foot', { width: 0.18, height: 0.03, depth: 0.1 }, scene), beak, leg, 0.05, -0.33, 0);
      return leg;
    });
    node.scaling.setAll(0.9);
    return node;
  }

  // Every frame: the flock follows you. A coin you ran past? The nearest
  // free chicken squawks and runs (or flies) to get it.
  moveChickens(s, now) {
    const P = this.P;
    const lead = this.runners[0];
    if (now >= this.nextCoinLook) {
      this.nextCoinLook = now + 250;
      const R = runR(P, lead.y);
      for (const c of P.coins) {
        if (c.got || c.hen) continue;
        const behind = (lead.a - c.a) * lead.dir * R; // (how far back along the path you left it)
        if (behind < 2.5 || behind > COIN_SEEN || Math.abs(lead.y + 1.2 - c.y) > 9) continue;
        let best = null;
        let bestD = Infinity;
        for (const ch of this.chickens) {
          if (ch.job) continue;
          const d = Math.abs(ch.a - c.a) * R + Math.abs(ch.y + 1.2 - c.y) * 2;
          if (d < bestD) { best = ch; bestD = d; }
        }
        if (!best) break;
        best.job = c;
        c.hen = best;
        bawk(0.3, 0.9 + best.i * 0.06);
        this.pop('🐔 Bawk! A coin!', '#ffd84d');
      }
    }
    for (const ch of this.chickens) {
      const c = ch.job;
      const R = runR(P, lead.y);
      // (someone else got it - or you've run so far ahead it gives up and comes back)
      if (c && (c.got || Math.abs(ch.a - lead.a) * R > 60)) { ch.job = null; c.hen = null; }
      const T = ch.job
        ? { a: c.a, y: c.y - 1.2, lane: 0.5, rush: true }
        : { a: Math.max(P.pathStart, lead.a - lead.dir * (FLOCK_BEHIND + ch.i * FLOCK_GAP) / R), y: lead.y, lane: ch.homeLane, rush: false };
      this.moveChicken(ch, T, s, now);
      // Got there? Peck it up!
      if (ch.job && Math.abs(turn(ch.a - c.a)) * runR(P, ch.y) < 1 && Math.abs(ch.y + 1.2 - c.y) < 1.8) {
        c.got = true;
        c.m.setEnabled(false);
        c.hen = null;
        ch.job = null;
        this.coins += 1;
        cluck(0.28, 1.15);
        this.pop('🐔 +1 🪙', '#ffd84d');
      }
    }
    // Now and then one of them clucks to itself (and wings make a noise).
    if (now >= this.nextCluck) {
      this.nextCluck = now + 2200 + Math.random() * 4000;
      const ch = this.chickens[Math.floor(Math.random() * this.chickens.length)];
      cluck(0.14, 0.9 + ch.i * 0.07);
    }
    if (this.chickens.some((ch) => ch.flying) && now >= this.nextFlap) {
      this.nextFlap = now + 260;
      flap(0.1);
    }
  }

  // Walk along the path towards T (a spot on it) - or fly, if there's a gap
  // in the way or T is up or down on another loop.
  moveChicken(ch, T, s, now) {
    const P = this.P;
    const R = runR(P, ch.y);
    const da = T.a - ch.a;
    const dist = Math.abs(da) * R;
    ch.lane += (T.lane - ch.lane) * (1 - Math.pow(0.05, s));
    ch.moving = false;
    if (!ch.flying) {
      const speed = T.rush ? HEN_RUN : Math.min(HEN_RUN, Math.max(0, dist - 0.3) * 2.5); // (slows down as it catches up)
      const step = Math.sign(da) * Math.min(Math.abs(da), speed * s / R);
      const gy = this.cartGround(P, ch.a + step, ch.y);
      if (Math.abs(T.y - ch.y) > 3 || gy === null) {
        ch.flying = true; // (up, up and away!)
        cluck(0.16, 1.2);
      } else {
        ch.a += step;
        ch.y = gy;
        ch.moving = Math.abs(step) > 1e-6;
        if (ch.moving) ch.dir = Math.sign(step);
      }
    }
    if (ch.flying) {
      // Fly a little above the spot, then drop down onto it.
      const ty = T.y + (dist > 2 ? 1.4 : 0.1);
      const step = Math.sign(da) * Math.min(Math.abs(da), HEN_FLY * s / R);
      ch.a += step;
      if (Math.abs(step) > 1e-6) ch.dir = Math.sign(step);
      ch.y += Math.max(-9, Math.min(9, (ty - ch.y) * 3.5)) * s;
      ch.moving = true;
      if (dist < 1.2 && Math.abs(T.y - ch.y) < 2) {
        let land = null;
        for (const L of P.ledges) {
          if (L.y <= ch.y + 0.4 && L.y >= ch.y - 2.5 && this.over(L, ch.a, ch.y) && (land === null || L.y > land)) land = L.y;
        }
        if (land === null && ch.y < 2.5 && this.cur === 0) land = 0; // (the meadow at the bottom)
        if (land !== null) {
          ch.y = land;
          ch.flying = false;
        }
      }
    }
    if (!ch.moving && !ch.flying) ch.dir = Math.sign(turn(this.runners[0].a - ch.a)) || ch.dir; // (look at you)
    this.placeChicken(ch, spot(P, ch.a, ch.y, laneR(P, ch.y, ch.lane, ch.a)), -ch.a + (ch.dir > 0 ? 0 : Math.PI), now);
  }

  placeChicken(ch, pos, face, now) {
    const m = ch.model;
    const t = now / 1000 + ch.phase;
    m.position.copyFrom(pos);
    m.rotation.y = face;
    const run = ch.moving && !ch.flying;
    m.position.y += run ? Math.abs(Math.sin(t * 16)) * 0.08 : 0;
    const swing = run ? Math.sin(t * 16) * 0.7 : 0;
    m.legs[0].rotation.z = ch.flying ? -0.9 : swing;
    m.legs[1].rotation.z = ch.flying ? -0.9 : -swing;
    const flapA = ch.flying ? 0.4 + Math.sin(t * 32) * 0.9 : (ch.job ? 0.3 + Math.sin(t * 20) * 0.3 : 0); // (wings out when it's excited)
    for (const w of m.wings) w.rotation.x = -w.side * flapA;
    m.body.rotation.z = ch.flying ? -0.3 : 0;
    // Head: bobs when it runs, and now and then pecks at the ground.
    const peck = !ch.moving && Math.sin(t * 1.3) > 0.85 ? Math.sin(t * 14) * 0.5 - 0.6 : 0;
    m.head.rotation.z = run ? Math.sin(t * 16) * 0.15 : peck;
  }

  // Standing at the edge of a gap with enough coins: build a bridge over it.
  checkGaps(now) {
    const P = this.P;
    for (const g of P.gaps) {
      if (g.built) continue;
      for (const r of this.runners) {
        if (!r.ground || Math.abs(r.y - g.y) > 1.8) continue;
        const R = runR(P, r.y);
        const near = Math.min(Math.abs(turn(r.a - g.a0)), Math.abs(turn(r.a - g.a1))) * R < NEAR_GAP;
        if (!near) continue;
        if (this.coins >= COINS_PER_BRIDGE) {
          this.coins -= COINS_PER_BRIDGE;
          this.buildGapBridge(P, g);
        } else if (now > (g.hintAt || 0)) {
          g.hintAt = now + 5000;
          this.pop(`Need ${COINS_PER_BRIDGE} 🪙 for a bridge`, '#ffd84d');
        }
        break;
      }
    }
  }

  // AUTO RUN button: switch between auto run and point & go.
  toggleMode(r) {
    r.mode = r.mode === 'auto' ? 'point' : 'auto';
    r.running = false;
    r.goal = null;
  }

  moveRunner(r, s, now) {
    const P = this.P;
    // Slide over to the lane you swiped to.
    r.laneF += (r.lane - r.laneF) * (1 - Math.pow(0.0005, s));
    const myR = laneR(P, r.y, r.laneF, r.a);
    // Auto run: keep going. Point & go: walk to the spot, then stop.
    r.moving = false;
    if (r.running) {
      r.a += r.dir * RUN * s / myR;
      r.moving = true;
    } else if (r.goal !== null) {
      const left = r.goal - r.a;
      if (Math.abs(left) * myR > 0.2) {
        r.dir = Math.sign(left);
        r.a += r.dir * Math.min(Math.abs(left), RUN * s / myR);
        r.moving = true;
      } else {
        r.goal = null;
      }
    }
    // Jetpack: push up while BOOST (or a finger on the screen) is held and there's fuel.
    const jet = (r.boosting || r.touchJet) && r.fuel > 0;
    if (jet) {
      r.vy += BOOST_UP * s;
      r.fuel = Math.max(0, r.fuel - s / FUEL_SECS);
    }
    r.vy = Math.max(-28, Math.min(16, r.vy - GRAVITY * s));

    // Up / down: land on ledges from above (you can fly up through them).
    const wasGround = r.ground;
    const oldY = r.y;
    r.y += r.vy * s;
    r.ground = false;
    r.on = null;
    for (const L of P.ledges) {
      if (Math.abs(L.y - r.y) > 3 || !this.over(L, r.a, r.y)) continue;
      if (r.laneF > L.lanes - 0.5) continue; // out past the edge of a narrow bit: over you go!
      const falling = r.vy <= 0 && oldY >= L.y - 0.05 && r.y <= L.y;
      const stepUp = wasGround && r.vy <= 0 && L.y > oldY && L.y - oldY <= STEP; // a small step: just walk up it
      if (falling || stepUp) {
        r.y = L.y;
        r.vy = 0;
        r.ground = true;
        r.on = L;
      }
    }
    if (r.y <= 0) {
      r.y = 0;
      r.vy = 0;
      r.ground = true;
    }
    // The start of the path (after a bridge): stop there.
    if (r.a < P.pathStart) {
      r.a = P.pathStart;
      r.running = false;
      r.goal = null;
    }
    // Fell right off the bottom of the path (on a later peak)? Back to where the bridge came in.
    if (this.cur > 0 && r.y < P.startY - 12) {
      r.a = P.startA;
      r.y = P.startY + 0.5;
      r.vy = 0;
      r.lane = r.laneF = 1;
      this.pop('Oops! Back to the bridge', r.color);
    }
    if (r.ground) r.fuel = Math.min(1, r.fuel + REFILL * s);
    this.placeModel(r, spot(P, r.a, r.y, laneR(P, r.y, r.laneF, r.a)), -r.a + (r.dir > 0 ? 0 : Math.PI), jet, now);
    r.model.setEnabled(!(now < (r.safeUntil || 0) && Math.floor(now / 110) % 2)); // (blink after a bump)
  }

  // Put a climber's model at `pos`, facing `face`, legs going if they're moving.
  placeModel(r, pos, face, jet, now) {
    const m = r.model;
    m.position.copyFrom(pos);
    m.rotation.y = face;
    const t = now / 1000;
    const run = r.ground && r.moving;
    const swing = run ? Math.sin(t * 14) * 0.8 : 0;
    m.legs[0].rotation.z = r.ground ? swing : 0.5;
    m.legs[1].rotation.z = r.ground ? -swing : -0.6;
    m.arms[0].rotation.z = r.ground ? -swing * 0.8 : -2.4;
    m.arms[1].rotation.z = r.ground ? swing * 0.8 : -2.4;
    m.flame.setEnabled(jet);
    if (jet) m.flame.scaling.y = 0.8 + 0.4 * Math.sin(t * 50);
  }

  // ---------- Every frame ----------

  update(now, dt) {
    const s = dt / 1000;
    const P = this.P;
    if (this.lost || !this.started || this.leaving || this.arriving) {
      // (waiting to start, or the zombies got the cart: everything stands still)
      for (const z of this.zombies) bobZombieArms(z.model, z.kind);
      this.moveCamera(s);
      this.drawHud();
      return;
    }
    this.holdToJet(now);
    if (this.crossing) this.walkBridge(s, now);
    else {
      for (const r of this.runners) this.moveRunner(r, s, now);
      this.moveCart(s);
      this.moveChickens(s, now);
      this.checkGaps(now);
      if (this.zombiesOn) this.zombieTime(s, now);
    }
    for (const c of this.clouds) {
      c.angle += c.speed * s;
      const d = P.baseR + 25 + c.spread * 60;
      c.position.set(P.cx + Math.sin(c.angle) * d, 4 + c.lift * P.peak * 0.85, P.cz - Math.cos(c.angle) * d);
      c.rotation.y = -c.angle;
    }
    // Stars: spin, and get picked up.
    for (const g of P.gems) {
      if (g.got) continue;
      g.m.rotation.y = now / 400;
      if (this.crossing) continue;
      for (const r of this.runners) {
        if (Math.abs(turn(r.a - g.a)) * runR(P, r.y) < 1.2 && Math.abs(r.y + 1 - g.y) < 1.6 && Math.abs(r.laneF - g.lane) < 0.6) {
          g.got = true;
          g.m.setEnabled(false);
          this.collected += 1;
          stars.add(1);
          this.pop('+1 ⭐', r.color);
          break;
        }
      }
    }
    // Coins: spin, and get picked up (any lane).
    for (const c of P.coins) {
      if (c.got) continue;
      c.m.rotation.y = now / 300;
      if (this.crossing) continue;
      for (const r of this.runners) {
        if (Math.abs(turn(r.a - c.a)) * runR(P, r.y) < 1.2 && Math.abs(r.y + 1 - c.y) < 1.6) {
          c.got = true;
          c.m.setEnabled(false);
          this.coins += 1;
          this.pop('+1 🪙', r.color);
          break;
        }
      }
    }
    for (const Q of this.peaks) if (Q?.flag) Q.flag.rotation.y = Math.sin(now / 300) * 0.25;
    // Walked into the spaceship: off to space!
    if (this.updateShip(now)) {
      this.moveCamera(s);
      return;
    }
    // Made it to the top (with the cart): across the bridge to the next peak!
    if (!this.crossing && this.runners.some((r) => r.ground && r.on === this.P.summit)) {
      if (this.cart.held) this.startCrossing();
      else if (now > (this.cartHintAt || 0)) {
        this.cartHintAt = now + 5000;
        this.banner('🛒 Bring the cart!', 'It has to come to the top with you');
      }
    }
    this.moveCamera(s);
    // Clouds right by the camera would fill the screen: hide those.
    for (const c of this.clouds) c.setEnabled(BABYLON.Vector3.Distance(c.position, this.camera.position) > 22);
    this.drawHud();
  }

  // ---------- The rope bridge ----------

  // Top of a peak: a cheer, stars, then everyone walks across together.
  startCrossing() {
    const P = this.P;
    const next = this.peaks[this.cur + 1];
    stars.add(15);
    this.banner(`${P.theme.icon} ${P.theme.name}! +15 ⭐`, `You brought the cart! Next: ${next.theme.icon} ${next.theme.name}`);
    const B = P.bridge;
    // Each climber: from where they are (a climber left behind gets a lift)
    // to the start of the bridge, then across it.
    this.crossing = {
      t: 0,
      runners: this.runners.map((r, i) => {
        const here = spot(P, r.a, r.y, laneR(P, r.y, r.laneF, r.a));
        const start = B.from.add(new BABYLON.Vector3(0, 0, 0));
        const lead = BABYLON.Vector3.Distance(here, start);
        return { r, here, start, lead, delay: i * 0.35 };
      }),
    };
    // The cart rolls across after them.
    const c = this.cart;
    const cartHere = c.pos.clone();
    this.crossing.cart = { here: cartHere, start: B.from, lead: BABYLON.Vector3.Distance(cartHere, B.from), delay: this.runners.length * 0.35 + 0.15 };
    // ...and the chickens after that.
    this.crossing.hens = this.chickens.map((ch, i) => {
      if (ch.job) ch.job.hen = null;
      ch.job = null;
      const here = ch.model.position.clone();
      return { ch, here, lead: BABYLON.Vector3.Distance(here, B.from), delay: this.crossing.cart.delay + 0.35 + i * 0.22 };
    });
    bawk(0.25, 1);
    for (const r of this.runners) {
      r.running = false;
      r.goal = null;
      r.boosting = false;
    }
  }

  walkBridge(s, now) {
    const C = this.crossing;
    const B = this.P.bridge;
    C.t += s;
    let done = true;
    for (const w of C.runners) {
      const r = w.r;
      const d = Math.max(0, (C.t - w.delay) * CROSS);
      let pos;
      let face;
      let flying = false;
      if (d < w.lead) {
        // Getting to the bridge (flying up if they were behind).
        const t = d / w.lead;
        pos = BABYLON.Vector3.Lerp(w.here, w.start, t);
        flying = w.start.y - w.here.y > 2;
        if (flying) pos.y += Math.sin(Math.PI * t) * 3;
        face = faceAlong(w.start.subtract(w.here));
        done = false;
      } else {
        const t = Math.min(1, (d - w.lead) / B.len);
        pos = B.at(t);
        face = faceAlong(B.to.subtract(B.from));
        if (t < 1) done = false;
      }
      r.ground = !flying;
      r.moving = true;
      r.pos = pos;
      // (side by side on the bridge, not on top of each other)
      const sideways = new BABYLON.Vector3(B.to.z - B.from.z, 0, B.from.x - B.to.x).normalize().scale((r.i - 0.5) * 1.4 * (this.runners.length > 1 ? 1 : 0));
      this.placeModel(r, pos.add(sideways), face, flying, now);
    }
    // The cart, rolling along behind.
    const w = C.cart;
    const d = Math.max(0, (C.t - w.delay) * CROSS);
    let cpos;
    if (d < w.lead) {
      cpos = BABYLON.Vector3.Lerp(w.here, w.start, d / w.lead);
      done = false;
    } else {
      const t = Math.min(1, (d - w.lead) / B.len);
      cpos = B.at(t);
      if (t < 1) done = false;
    }
    this.placeCart(cpos, faceAlong(B.to.subtract(B.from)));
    // The chickens, trotting along at the back (fluttering up if they were behind).
    const across = new BABYLON.Vector3(B.to.z - B.from.z, 0, B.from.x - B.to.x).normalize();
    for (const h of C.hens) {
      const { ch } = h;
      const d = Math.max(0, (C.t - h.delay) * CROSS);
      let pos;
      let dir;
      if (d < h.lead) {
        const t = d / h.lead;
        pos = BABYLON.Vector3.Lerp(h.here, B.from, t);
        ch.flying = B.from.y - h.here.y > 1.5;
        if (ch.flying) pos.y += Math.sin(Math.PI * t) * 2.5;
        dir = B.from.subtract(h.here);
        done = false;
      } else {
        ch.flying = false;
        const t = Math.min(1, (d - h.lead) / B.len);
        pos = B.at(t).add(across.scale((ch.homeLane - 0.5) * 1.6));
        dir = B.to.subtract(B.from);
        if (t < 1) done = false;
      }
      ch.moving = true;
      this.placeChicken(ch, pos, faceAlong(dir), now);
    }
    if (done) this.arrive();
  }

  // Off the bridge onto the next peak: its path starts right here.
  arrive() {
    const old = this.P;
    this.cur += 1;
    const P = this.P;
    this.crossing = null;
    // The cart first, then the climbers just ahead of it (pulling it).
    this.cart.a = P.startA + 0.03;
    this.cart.y = P.startY;
    this.cart.held = this.runners[0];
    this.runners.forEach((r, i) => {
      r.a = P.startA + 0.03 + TRAIL / runR(P, P.startY) + i * 0.05;
      r.y = P.startY;
      r.vy = 0;
      r.ground = true;
      r.on = null;
      r.dir = 1;
      r.lane = r.laneF = i;
      r.fuel = 1;
    });
    // The chickens just behind the cart.
    for (const ch of this.chickens) {
      ch.a = Math.max(P.pathStart, P.startA + 0.03 - (1.2 + ch.i * 0.5) / runR(P, P.startY));
      ch.y = P.startY;
      ch.flying = false;
      ch.dir = 1;
    }
    // Keep the camera where it is, just measured from the new peak.
    const c = this.camera.position;
    this.camAngle = Math.atan2(c.x - P.cx, -(c.z - P.cz));
    this.backdrop.position.set(P.cx, 0, P.cz);
    // The horde on the old peak comes after you over the bridge (new ones
    // start walking across it in a moment).
    this.clearZombies();
    this.clearSwarm();
    this.clearBridgeCrowd();
    this.zClock = 0;
    this.nextZombie = ZOMBIES_FOLLOW;
    // Get the one after ready, and throw away the one before last.
    this.makePeak(this.cur + 1);
    const gone = this.peaks[this.cur - 2];
    if (gone) this.dropPeak(gone);
    void old;
  }

  banner(title, sub) {
    const { W, H } = this.world;
    const b = el('div', 'climb-banner');
    b.innerHTML = `<div>${title}</div><div class="climb-banner-sub">${sub}</div>`;
    Object.assign(b.style, { left: `${W / 2}px`, top: `${H * 0.32}px` });
    this.ui.append(b);
    setTimeout(() => b.remove(), 3200);
  }

  // ---------- Camera ----------

  // The camera sits out from the mountain behind the climbers (the middle of
  // two), a little above, and swings round the mountain with them. Zoomed
  // right out, it looks at the whole mountain. On a bridge, it watches from
  // the side.
  moveCamera(s) {
    const P = this.P;
    const rs = this.runners;
    const k = 1 - Math.pow(0.03, s);
    const far = Math.max(210, P.peak * 2.6);
    let dist = Math.min(this.zoom, far);
    const Z = this.zoomOverride;
    if (Z) {
      if (performance.now() < Z.until) dist = Math.min(far, Z.dist);
      else this.zoomOverride = null;
    }
    this.darken(s);
    let want;
    let dir;
    if (this.crossing) {
      const mid = rs.reduce((t, r) => t.add(r.pos || BABYLON.Vector3.Zero()), BABYLON.Vector3.Zero()).scale(1 / rs.length);
      want = mid.add(new BABYLON.Vector3(0, 1.5, 0));
      const B = P.bridge;
      const along = B.to.subtract(B.from).normalize();
      dir = new BABYLON.Vector3(along.z, 0.5, -along.x).add(along.scale(-0.35)).normalize();
      dist = Math.max(dist, 30);
    } else {
      // Average angle (the short way round) and height.
      const a = Math.atan2(rs.reduce((t, r) => t + Math.sin(r.a), 0), rs.reduce((t, r) => t + Math.cos(r.a), 0));
      const y = rs.reduce((t, r) => t + r.y, 0) / rs.length;
      // (the zoom-out moment: from the far side, away from the next mountain)
      const aim = this.zoomOverride ? P.outA + Math.PI : a;
      this.camAngle += turn(aim - this.camAngle) * (this.zoomOverride ? 1 - Math.pow(0.3, s) : k);
      if (rs.length > 1) {
        const p = rs.map((r) => spot(P, r.a, r.y, laneR(P, r.y, r.laneF, r.a)));
        dist = Math.max(dist, BABYLON.Vector3.Distance(p[0], p[1]) * 1.3 + 12);
      }
      const t = Math.min(1, Math.max(0, ((this.camDist ?? dist) - ZOOM.start) / (far - ZOOM.start)));
      const near = spot(P, this.camAngle, y + 1.5);
      const whole = new BABYLON.Vector3(P.cx, P.peak * 0.42, P.cz);
      want = BABYLON.Vector3.Lerp(near, whole, t * t);
      const ca = this.camAngle - 0.18;
      dir = new BABYLON.Vector3(Math.sin(ca), 0.42, -Math.cos(ca)).normalize();
    }
    this.camDist = (this.camDist ?? dist) + (dist - (this.camDist ?? dist)) * k;
    if (!this.look) this.look = want.clone();
    this.look.addInPlace(want.subtract(this.look).scale(k));
    this.camDir = this.camDir ? BABYLON.Vector3.Lerp(this.camDir, dir, k).normalize() : dir;
    // Never inside another mountain: the camera rises up and looks down more
    // steeply as it gets near one, so it passes over the outside of it. It
    // starts rising early (before it gets close) and glides, so there are no
    // jumps. Only if rising all the way isn't enough does it come in closer.
    const clear = (pos, room) => this.peaks.every((Q) => !Q || Q === P
      || Math.hypot(pos.x - Q.cx, pos.z - Q.cz) > rockAt(Q, pos.y, Math.atan2(pos.x - Q.cx, -(pos.z - Q.cz))) + room);
    const up = new BABYLON.Vector3(0, 1, 0);
    const tilt = (lift) => BABYLON.Vector3.Lerp(this.camDir, up, lift).normalize();
    let wantLift = 0;
    while (wantLift < 0.85 && !clear(this.look.add(tilt(wantLift).scale(this.camDist)), 20)) wantLift += 0.05;
    let wantD = this.camDist;
    if (wantLift >= 0.85) {
      while (wantD > 10 && !clear(this.look.add(tilt(wantLift).scale(wantD)), 8)) wantD -= 1;
    }
    const glide = 1 - Math.pow(0.08, s);
    this.lift = (this.lift ?? wantLift) + (wantLift - (this.lift ?? wantLift)) * glide;
    this.safeD = (this.safeD ?? wantD) + (wantD - (this.safeD ?? wantD)) * glide;
    this.camera.position.copyFrom(this.look.add(tilt(this.lift).scale(Math.min(this.safeD, this.camDist))));
    this.camera.setTarget(this.look);
    // The sun stays behind the camera, so the side you're looking at is lit.
    const sun = this.scene.getLightByName('sun');
    if (sun) sun.direction.set(-this.camDir.x * 0.6, -1, -this.camDir.z * 0.6);
  }

  // ---------- Touch: tap, hold, swipe, pinch ----------

  setUpTouch() {
    const stage = document.getElementById('stage');
    const canvas = this.scene.getEngine().getRenderingCanvas();
    const fingers = new Map();
    let pinch = null;
    const swipeDist = () => SWIPE * stage.getBoundingClientRect().height;
    const spread = () => {
      const [a, b] = [...fingers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    // Holding a finger down (not zooming) fires that climber's jetpack.
    this.holdToJet = (now) => {
      for (const r of this.runners) r.touchJet = false;
      if (pinch || this.crossing) return;
      for (const f of fingers.values()) {
        if (f.r && !f.swiping && now - f.t > HOLD_MS) f.r.touchJet = true;
      }
    };
    const down = (e) => {
      const now = performance.now();
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, r: null, t: now });
      if (fingers.size === 2) {
        // Two fingers: zooming, not running.
        for (const f of fingers.values()) f.r = null;
        pinch = { d: spread(), zoom: this.zoom };
        return;
      }
      // Which climber: one player - always Blue. Two players - your half of
      // the screen (left = Blue, right = Orange). What it does is decided when
      // the finger lifts (a hold is the jetpack, not a tap).
      fingers.get(e.pointerId).r = this.runnerFor(e.clientX, stage);
    };
    // A quick tap: run that way (auto run) or walk there (point & go).
    // Two quick taps: stop.
    const tapped = (f, now) => {
      const r = f.r;
      // Tapped the cart itself: let go of it (or grab it, if you're right by it).
      if (this.tapCart(this.canvasXY(f.x, f.y, canvas), r)) return;
      if (now - (r.lastTap || 0) < DOUBLE_TAP_MS) {
        r.running = false;
        r.goal = null;
        r.lastTap = 0;
        return;
      }
      r.lastTap = now;
      const at = this.canvasXY(f.x, f.y, canvas);
      if (r.mode === 'auto') {
        // Two players: the left part of your half = left, the right part = right.
        r.dir = this.runners.length > 1 ? this.halfSide(f.x, r, stage) : this.sideOf(at, r).dir;
        r.goal = null;
        r.running = true;
      } else {
        r.running = false;
        r.goal = r.a + this.sideOf(at, r).angle;
      }
    };
    const move = (e) => {
      const f = fingers.get(e.pointerId);
      if (!f) return;
      f.x = e.clientX;
      f.y = e.clientY;
      if (fingers.size === 2 && pinch) {
        this.setZoom(pinch.zoom * pinch.d / Math.max(10, spread()));
        return;
      }
      // A quick flick up or down changes lanes (as soon as it's far enough).
      const dy = f.y - f.y0;
      if (f.r && !f.swiped && !this.crossing && Math.abs(dy) > swipeDist() && Math.abs(dy) > Math.abs(f.x - f.x0)) {
        f.swiped = true;
        f.swiping = true;
        f.r.lane = Math.max(0, Math.min(MAX_LANES - 1, f.r.lane + (dy < 0 ? -1 : 1)));
      } else if (Math.hypot(f.x - f.x0, dy) > swipeDist() / 2) {
        f.swiping = true; // (moving the finger: not a hold for the jetpack)
      }
    };
    const up = (e) => {
      const f = fingers.get(e.pointerId);
      const now = performance.now();
      // A quick tap on the spaceship (near the top): off to space.
      if (f && !pinch && !f.swiping && now - f.t < HOLD_MS && this.tapShip(this.canvasXY(f.x, f.y, canvas))) {
        fingers.delete(e.pointerId);
        return;
      }
      if (f?.r && !pinch && !this.crossing && !f.swiping && now - f.t < HOLD_MS) tapped(f, now);
      fingers.delete(e.pointerId);
      if (fingers.size < 2) pinch = null;
    };
    const wheel = (e) => {
      e.preventDefault();
      this.setZoom(this.zoom * Math.exp(e.deltaY * 0.0012));
    };
    stage.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    stage.addEventListener('wheel', wheel, { passive: false });
    this.stopTouch = () => {
      stage.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      stage.removeEventListener('wheel', wheel);
    };
  }

  // Screen spot (client x, y) -> where on the canvas, in its own pixels.
  canvasXY(cx, cy, canvas) {
    const rect = canvas.getBoundingClientRect();
    const eng = this.scene.getEngine();
    return { x: (cx - rect.left) * eng.getRenderWidth() / rect.width, y: (cy - rect.top) * eng.getRenderHeight() / rect.height };
  }

  // Where climber r is on the screen, and where a step further round would be.
  onScreen(r) {
    const eng = this.scene.getEngine();
    const view = this.camera.viewport.toGlobal(eng.getRenderWidth(), eng.getRenderHeight());
    const m = this.scene.getTransformMatrix();
    const here = BABYLON.Vector3.Project(spot(this.P, r.a, r.y + 1), BABYLON.Matrix.Identity(), m, view);
    const ahead = BABYLON.Vector3.Project(spot(this.P, r.a + 0.05, r.y + 1), BABYLON.Matrix.Identity(), m, view);
    return { here, ahead };
  }

  // dir: which way round the path the tap is (1 = the way the angle grows).
  // angle: how far round the path that spot is (for point & go).
  sideOf(at, r) {
    const { here, ahead } = this.onScreen(r);
    const plusIsRight = ahead.x > here.x;
    const dir = (at.x > here.x) === plusIsRight ? 1 : -1;
    const perAngle = Math.max(1, Math.abs(ahead.x - here.x) / 0.05); // screen pixels per bit of angle
    const angle = dir * Math.min(Math.PI / 2, Math.abs(at.x - here.x) / perAngle);
    return { dir, angle };
  }

  // Two players: which climber a finger at screen x (client) belongs to.
  runnerFor(cx, stage) {
    if (this.runners.length < 2) return this.runners[0];
    const rect = stage.getBoundingClientRect();
    return cx < rect.left + rect.width / 2 ? this.runners[0] : this.runners[1];
  }

  // Two players, auto run: left part of your half = run left on the screen.
  halfSide(cx, r, stage) {
    const rect = stage.getBoundingClientRect();
    const half = rect.width / 2;
    const left = rect.left + (r.i === 0 ? 0 : half);
    const onRight = cx > left + half / 2;
    const { here, ahead } = this.onScreen(r);
    return onRight === (ahead.x > here.x) ? 1 : -1;
  }

  setZoom(z) {
    this.zoom = Math.min(Math.max(210, this.P.peak * 2.6), Math.max(ZOOM.near, z));
  }

  // ---------- Buttons and numbers on screen ----------

  makeHud() {
    const { W, H } = this.world;
    const ui = this.ui;
    this.altEl = el('div', 'climb-alt');
    Object.assign(this.altEl.style, { left: '24px', top: '22px' });
    ui.append(this.altEl);
    this.starEl = el('div', 'climb-alt');
    Object.assign(this.starEl.style, { left: '24px', top: '86px' });
    ui.append(this.starEl);
    this.coinEl = el('div', 'climb-alt');
    Object.assign(this.coinEl.style, { left: '24px', top: '150px' });
    ui.append(this.coinEl);
    this.peakEl = el('div', 'climb-alt climb-peak');
    Object.assign(this.peakEl.style, { left: '24px', top: '214px' });
    ui.append(this.peakEl);
    this.fuelEls = [];
    button(ui, W - 80, 52, '◀ Back', () => this.onBack(), { width: 130, height: 60, fontSize: 24 });
    this.controls = [];
    this.layoutControls();
    this.joinBtn = button(ui, W / 2, H - 70, '+ Player 2', () => this.addPlayer2(),
      { width: 220, height: 64, fontSize: 28, color: PLAYERS[1].color });
  }

  // At the start: zombies or no zombies? (The last choice is remembered.)
  askZombies() {
    const { W, H } = this.world;
    let pick = true;
    try { pick = localStorage.getItem('donovan-mountain-zombies') !== 'off'; } catch { /* fine */ }
    const box = el('div', 'climb-start tap');
    Object.assign(box.style, { left: `${W / 2}px`, top: `${H * 0.45}px` });
    box.innerHTML = '<div class="climb-start-title">⛰️ Mountain Climb</div>'
      + '<div class="climb-start-sub">Pull the cart 🛒 to the top of every peak!</div>';
    const row = box.appendChild(el('div', 'climb-start-row'));
    for (const [on, label, note] of [[true, '🧟 Zombies', 'They chase you up the mountain'], [false, '🙂 No zombies', 'Just climbing']]) {
      const b = row.appendChild(el('div', `climb-choice${on === pick ? ' on' : ''}`));
      b.innerHTML = `<div>${label}</div><div class="climb-choice-note">${note}</div>`;
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        try { localStorage.setItem('donovan-mountain-zombies', on ? 'on' : 'off'); } catch { /* fine */ }
        this.zombiesOn = on;
        this.started = true;
        box.remove();
        this.showHint();
      });
    }
    box.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.ui.append(box);
  }

  showHint() {
    const { W, H } = this.world;
    const hint = el('div', 'climb-hint');
    hint.innerHTML = '👆 Tap ahead to run · Hold for jetpack · 👆👆 Double-tap to stop<br>Swipe ↑↓ for lanes · 🛒 Pull the cart to the top (tap it to let go) · 3 🪙 build a bridge'
      + (this.zombiesOn ? '<br>🧟 Don\'t let the zombies get your cart!' : '');
    Object.assign(hint.style, { left: `${W / 2}px`, top: `${H * 0.3}px`, width: `${W * 0.88}px` });
    this.ui.append(hint);
    setTimeout(() => hint.remove(), 6000);
  }

  // The zombies got the cart: game over.
  lose() {
    if (this.lost) return;
    this.lost = true;
    for (const e of this.ui.querySelectorAll('.climb-hint, .climb-banner')) e.remove();
    for (const r of this.runners) { r.running = false; r.goal = null; r.boosting = false; }
    const { W, H } = this.world;
    const box = el('div', 'winner');
    box.style.top = `${H * 0.3}px`;
    const best = Math.max(...this.runners.map((r) => r.y));
    box.innerHTML = '<div class="winner-title" style="color:#7bd389">🧟 They got the cart!</div>'
      + `<div class="winner-sub">You made it to ${Math.round(best * METERS)} m · ${this.P.theme.icon} Peak ${this.cur + 1}</div>`;
    this.ui.append(box);
    button(this.ui, W / 2, H * 0.3 + 150, 'Climb again', () => this.onRestart(),
      { width: 300, height: 84, fontSize: 38, color: '#2ecc71' });
  }

  // One player: AUTO RUN bottom-left, BOOST bottom-right. Two players (sitting
  // side by side): each gets AUTO RUN + BOOST in their own bottom corner.
  layoutControls() {
    const { W, H } = this.world;
    // Two players: show each player's half of the screen.
    this.halves?.forEach((h) => h.remove());
    this.halves = [];
    if (this.runners.length > 1) {
      PLAYERS.forEach((P, i) => {
        const h = el('div', 'climb-half');
        Object.assign(h.style, { left: `${i * W / 2}px`, top: '0px', width: `${W / 2}px`, height: `${H}px` });
        h.style.setProperty('--c', P.color);
        if (i) h.classList.add('right');
        this.ui.prepend(h);
        this.halves.push(h);
      });
    }
    for (const c of this.controls) c.remove();
    for (const f of this.fuelEls) f.wrap.remove();
    this.controls = [];
    this.fuelEls = [];
    const two = this.runners.length > 1;
    const B = 128;
    const spots = two
      ? [[[90, H - 100], [240, H - 100]], [[W - 240, H - 100], [W - 90, H - 100]]]
      : [[[100, H - 100], [W - 100, H - 100]]];
    this.runners.forEach((r, i) => {
      const [[jx, jy], [bx, by]] = spots[i];
      const run = this.roundButton(jx, jy, B, 'AUTO RUN', r.color, () => this.toggleMode(r), null);
      run.classList.add('auto-run');
      r.runBtn = run;
      const boost = this.roundButton(bx, by, B, 'BOOST', r.color, () => { r.boosting = true; }, () => { r.boosting = false; });
      this.controls.push(run, boost);
      // Jetpack fuel bar (top middle; the second player's under the first).
      const wrap2 = el('div', 'climb-fuel');
      Object.assign(wrap2.style, { left: `${W / 2}px`, top: `${40 + i * 44}px` });
      wrap2.innerHTML = '<span class="climb-jet">🎒</span><div class="climb-bar"><div class="climb-fill"></div></div>';
      wrap2.querySelector('.climb-fill').style.background = i ? PLAYERS[1].color : '#3df2ff';
      this.ui.append(wrap2);
      this.fuelEls.push({ wrap: wrap2, fill: wrap2.querySelector('.climb-fill') });
    });
  }

  roundButton(x, y, size, label, color, onDown, onUp) {
    const b = el('div', 'climb-btn tap');
    b.textContent = label;
    Object.assign(b.style, { left: `${x}px`, top: `${y}px`, width: `${size}px`, height: `${size}px`, borderColor: color });
    let finger = null;
    b.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (finger !== null) return;
      finger = e.pointerId;
      b.classList.add('pressed');
      onDown();
    });
    const up = (e) => {
      if (e.pointerId !== finger) return;
      finger = null;
      b.classList.remove('pressed');
      onUp?.();
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    this.ui.append(b);
    return b;
  }

  addPlayer2() {
    if (this.runners.length > 1) return;
    this.joinBtn.remove();
    const r = this.addRunner(1);
    // Start next to blue.
    const b = this.runners[0];
    r.a = b.a - 2 / runR(this.P, b.y);
    r.y = b.y;
    r.lane = r.laneF = 1;
    r.dir = b.dir;
    this.layoutControls();
  }

  drawHud() {
    const best = Math.max(...this.runners.map((r) => (this.crossing ? r.pos?.y ?? r.y : r.y)));
    this.altEl.textContent = `⛰️ ${Math.round(best * METERS)} m`;
    this.starEl.textContent = `⭐ ${this.collected}`;
    this.coinEl.textContent = `🪙 ${this.coins}  ${this.cart.held ? '🛒✓' : '🛒'}`;
    this.peakEl.textContent = `${this.P.theme.icon} Peak ${this.cur + 1}`;
    this.runners.forEach((r, i) => {
      const f = this.fuelEls[i];
      if (!f) return;
      f.fill.style.width = `${Math.round(r.fuel * 100)}%`;
      f.wrap.classList.toggle('empty', r.fuel < 0.05);
      // The mode button: green AUTO RUN, or blue POINT & GO.
      if (r.runBtn) {
        const auto = r.mode === 'auto';
        r.runBtn.firstChild.textContent = auto ? 'AUTO RUN' : 'POINT & GO';
        r.runBtn.classList.toggle('on', auto);
        r.runBtn.classList.toggle('point', !auto);
      }
    });
  }

  pop(text, color) {
    const { W, H } = this.world;
    const p = el('div', 'plus');
    p.textContent = text;
    Object.assign(p.style, { left: `${W / 2}px`, top: `${H * 0.42}px`, color });
    p.style.setProperty('--rise', '-80px');
    this.ui.append(p);
    setTimeout(() => p.remove(), 900);
  }
}

// ---------- Helpers ----------

// Bend a round (cone-shaped) mesh of peak P into its wavy shape: every point
// moves in or out from the middle by the same wave() the path uses.
function bend(mesh, P) {
  const pos = mesh.getVerticesData(BABYLON.VertexBuffer.PositionKind);
  const y0 = mesh.position.y;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i];
    const z = pos[i + 2];
    if (Math.hypot(x, z) < 1e-4) continue;
    const k = 1 + wave(P, Math.atan2(x, -z), pos[i + 1] + y0);
    pos[i] = x * k;
    pos[i + 2] = z * k;
  }
  mesh.updateVerticesData(BABYLON.VertexBuffer.PositionKind, pos);
  const normals = [];
  BABYLON.VertexData.ComputeNormals(pos, mesh.getIndices(), normals);
  mesh.updateVerticesData(BABYLON.VertexBuffer.NormalKind, normals);
}

// One mesh made of simple coloured parts (for thin instances: drawn many
// times at once). parts: [kind 'box'|'cyl'|'sph', options, x, y, colour].
function coloredMesh(scene, parts) {
  const meshes = parts.map(([kind, opt, x, y, color]) => {
    const o = { ...opt };
    const z = o.z || 0;
    delete o.z;
    const m = kind === 'box' ? BABYLON.MeshBuilder.CreateBox('p', o, scene)
      : kind === 'sph' ? BABYLON.MeshBuilder.CreateSphere('p', o, scene)
        : BABYLON.MeshBuilder.CreateCylinder('p', o, scene);
    m.position.set(x, y, z);
    const c = hex(color);
    const n = m.getTotalVertices();
    const cols = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) cols.set([c.r, c.g, c.b, 1], i * 4);
    m.setVerticesData(BABYLON.VertexBuffer.ColorKind, cols);
    return m;
  });
  const one = BABYLON.Mesh.MergeMeshes(meshes, true, true);
  const mat = new BABYLON.StandardMaterial('parts', scene);
  mat.specularColor = new BABYLON.Color3(0.05, 0.05, 0.05);
  one.material = mat;
  one.alwaysSelectAsActiveMesh = true; // (its copies are spread all over)
  return one;
}

function shadeHex(color, k) {
  return hex(color).scale(k).toHexString();
}

// Join lots of little pieces into one mesh per paint (much faster to draw).
function merge(meshes, parent) {
  const byMat = new Map();
  for (const m of meshes) {
    if (!byMat.has(m.material)) byMat.set(m.material, []);
    byMat.get(m.material).push(m);
  }
  for (const list of byMat.values()) {
    for (const m of list) m.computeWorldMatrix(true);
    const one = BABYLON.Mesh.MergeMeshes(list, true, true);
    if (one) one.parent = parent;
  }
}

// Which way a model (built facing +x) should turn to face along `v`.
function faceAlong(v) {
  return Math.atan2(-v.z, v.x);
}

// Rock: blotches of the peak's colour, lighter and darker (stretched over the mountain).
function rockTexture(scene, color, seed) {
  const t = new BABYLON.DynamicTexture('rock', { width: 256, height: 256 }, scene, true);
  const ctx = t.getContext();
  const base = hex(color);
  const shade = (k) => base.scale(k).toHexString();
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 256, 256);
  const rand = seeded(seed);
  const tones = [shade(0.9), shade(1.12), shade(0.82), shade(1.2), shade(0.74)];
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = tones[Math.floor(rand() * tones.length)];
    const x = rand() * 256;
    const y = rand() * 256;
    ctx.beginPath();
    ctx.ellipse(x, y, (12 + rand() * 30) / 2, (8 + rand() * 18) / 2, rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(30, 20, 10, 0.3)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 40; i++) {
    ctx.beginPath();
    const x = rand() * 256;
    const y = rand() * 256;
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 50, y + (rand() - 0.5) * 30);
    ctx.stroke();
  }
  t.update();
  t.wrapU = BABYLON.Texture.WRAP_ADDRESSMODE;
  t.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
  return t;
}

// A "random" 0..1 for star number i (the same every game).
function seededPick(i) {
  const x = Math.sin(i * 12.9898 + 4.1) * 43758.5453;
  return x - Math.floor(x);
}

// The same "random" numbers every time (so the mountains are always the same).
function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
