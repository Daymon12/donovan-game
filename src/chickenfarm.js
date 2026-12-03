// Chicken Planet: the chickens' farm.
//
// You're on foot (with your jetpack). Hold a finger on the ground to walk to
// it, or tap a spot to walk there; a second finger (or 🚀 Jetpack) flies.
// 🛸 Your spaceship parks on a Ship Dock: a metal pad with a metal fence and a
// big sliding double gate (it slides open as you walk up, and shuts after).
// Walk onto the ship to fly it about the farm; the chickens inside the dock's
// fence get in with you (15 at most). Land on any dock (never in the trees),
// or press 🚀 Space: up to 5 chickens can come to space with you (with more
// on board, you can't go). Build more docks on the dirt (🪵6 🪨2). While you
// fly, pinch out (or roll the mouse wheel) to zoom out and fly higher.
//
// Look after the chickens:
//   💧 Fill your pail at the stream or scoop from a chicken water bowl.
//   🌱 Grab seeds from the pile of seed bags by the barn, stand on dirt and
//      Plant them. Walk over the planted square with water to pour it.
//      When the hay is golden, 🪓 cut it and carry it to a feeder.
//   🥚 Hens that have food and water lay eggs in the nests. Walk over an egg
//      to put it in your basket.
//   🏠 Walk up to the hen house door with an egg: a chick hatches and walks
//      out, and grows up into a hen.
//   🌲 Thick forest all round the farm: you can't walk (or fly) into it.
//   🪓 Chop a tree and its square is grass; ⛏️ dig the grass by the yard and
//      it's dirt - more chicken yard to build on. The land goes on past the
//      screen: the camera follows you.
//   🪓 Chop trees for wood, and 🪵 build a fence round the edge of the dirt
//      with it (one piece of wood a section). Chickens that haven't been to
//      the army run away if they find a gap! Turn a fence section into a gate:
//      tap it to open it and tap it again to shut it. Leave it open and little
//      chickens slip out! (Or jetpack over the fence. Dig past a fence to get its wood back.)
//   🎖️ Army base: stand at it and press Train - a chicken learns to shoot,
//      gets a green army helmet, and never runs away.
//   🐔 Tap a chicken to pick it up (one at a time; tap yourself to put it
//      down). ⭐1 and ⭐2 chickens (and chicks) run from you, so it's hard!
//   🎓 Carry a chicken to the School: it studies for 10 seconds and comes out
//      a star higher. Each level is an upgrade:
//        ⭐2 👓 Glasses   - lays eggs twice as fast
//        ⭐3 🎓 Cap       - brings its eggs to your basket, and never runs away
//        ⭐4 🎒 Backpack  - gets hungry and thirsty half as fast
//        ⭐5 🚀 Jetpack   - flies about, lays golden eggs (worth 3), and leads:
//                          up to 5 ⭐1/⭐2 chickens follow it and don't run away
//   👨‍🌾 Carry a ⭐5 chicken to the barn door: it becomes a farmer, in a straw
//      hat (no jetpack), and fills the water bowls and feeders for you (it cuts
//      ripe grain for the feeders, and plants that square again). Farmers only
//      go out through an open gate. Any other chicken just hops down at the barn.
//   🚜 Carry a chicken to the mower's trailer (5 things fit). Tap the trailer:
//      the chickens hop out and follow you until they're back on the yard.
//
// 🏚️ The barn is your storehouse. Building uses the 🪵 wood and 🌾 hay in the
//    barn (the costs are on the build buttons), so bring them there: you can
//    carry one log, one bundle of hay or one rock at a time, or load up to 5
//    in the trailer of the 🚜 riding mower and drive it to the barn door.
//    (Hay in your hands can still go straight into a feeder.) The barn holds
//    10 of each to start; ⬆️ upgrade it at the door with 5 farmer chickens
//    for 10 more room.
// 🚜 Drive the riding mower over ripe grain to cut it (the hay goes in the trailer).
// 🪨 Rocks lie about (you can't walk through them): ⛏️ break one with your
//    pickaxe for a rock to carry to the barn. 🪚 At the barn door, 5 rocks
//    upgrade your axe to a chainsaw: it cuts trees and hay much quicker.
// 🏠 Each hen house has room for 15 chickens.
//
// Build things from the bar at the bottom (pick one, then tap the yard).
// The farm is saved on the device.
import { button, el } from './hud.js';
import { makeHen, makePerson } from './zombie.js';
import { previewModel } from './shipbuilder.js';
import { hex, glowMaterial } from './world.js';
import * as sound from './sound.js';

const SAVE = 'donovan-chicken-farm';
const TILT = 0.5;
const HEN_COLORS = ['#f6f2ea', '#c97b3d', '#fff4dc', '#e8a33a', '#63554f', '#d9d2c4', '#a8582a'];
const CHICK_COLOR = '#ffe27a';
const HEN_SCALE = 1.9;
const CHICK_SCALE = 0.9;
const MAX_HENS = 150;       // (never more than this, whatever happens)
const HENS_PER_COOP = 15;  // a hen house has room for this many chickens
const MAX_THINGS = 40;
const TREE_GREENS = ['#3f7d3a', '#2f6a35', '#4f9045', '#26592e', '#5a9440', '#3a7a55'];

// You, on foot.
const PERSON_SCALE = 1.7;
const WALK_SPEED = 175;
const JET_SPEED = 270;
const JET_UP = 240;
const JET_FALL = 480;
const JET_TOP = 120;
const JET_FUEL_SECS = 2.4;
const JET_REFILL = 0.5;
const OVER_FENCE = 40;     // fly higher than this and you go over fences (and buildings)
const REACH = 62;          // walk this close to something to use it
const TAP_MS = 280;
const CHOP_MS = 900;       // chopping a tree takes this long...
const WOOD_PER_TREE = 2;   // ...and drops this many logs (chopped trees don't grow back)
const CHOP_REACH = 85;     // stand this close to a tree to chop it

// The chickens.
const EGG_MS = 15000;      // an egg in a hen house hatches after this long
const HOUSE_EGGS = 3;      // eggs a hen house can keep warm at once
const GROW_MS = 60000;     // a chick grows up in this long
const SIPS = 12;           // a full bowl / feeder lasts this many drinks / meals
const TOUCH_REACH = 30;    // extra reach beyond a bowl or feeder's radius
const LEVEL_XP = [0, 3, 7, 12, 18]; // XP to reach level 1, 2, 3, 4, 5
const TRAIN_MS = 4000;     // army training takes this long
const FARMER_LEVEL = 5;    // smart enough to be a farmer (and to lead)
const SCHOOL_MS = 10000;   // a chicken you bring to school studies this long, and comes out a star higher
const SCARED_LEVEL = 2;    // chickens this level or lower run from you (and follow a leader)
const FOLLOWERS = 5;       // a ⭐5 chicken leads this many
const FLEE_REACH = 150;    // they run when you're this close
const FLEE_SPEED = 140;
const HEN_REACH = 46;      // this close to a chicken to pick it up
const RUN_GRACE_MS = 45000; // nobody runs away for this long after you land
const RUN_SECS = [60, 110]; // an untrained hen tries to run away about this often
const KEEP_HENS = 2;       // the last two hens never run away
const TILE = 60;           // the yard is dirt squares this big (and a fence section is one side of one)
const GATE_REACH = 55;
const MORE_LAND_X = 900;   // the land goes on this far past the right of the screen...
const MORE_LAND_Y = 600;   // ...and below it
const DIG_MS = 700;        // digging a square takes this long
const SEED_BAG = 4;        // a bag of seeds plants this many squares
const GROW_GRAIN_MS = 30000; // watered seeds take this long to ripen
const BARN_ROOM = 10;      // the barn holds this much wood and this much hay, for each level
const BARN_TOP = 5;        // the highest barn level
const UPGRADE_FARMERS = 5; // farmer chickens it takes to upgrade the barn
const TRAILER_HOLD = 5;    // logs (or bundles of hay) the ATV's trailer holds
const ATV_SPEED = 300;      // (the riding mower)
const MOW_REACH = 36;      // the mower cuts ripe grain this close
const CHAINSAW_MS = 320;   // the chainsaw cuts a tree (or hay) this quick
const CHAINSAW_ROCKS = 5;  // rocks it takes to upgrade the axe to a chainsaw
const ICON = { wood: '🪵', hay: '🌾', rock: '🪨' };
const KINDS = ['wood', 'hay', 'rock'];
const DOCK_HALF = 90;      // a ship dock is a square this far each way from its middle...
const DOCK_GATE = 50;      // ...with a sliding double gate this far each way at the front
const FLY_H = 200;         // your ship flies this high over the farm (the tallest trees are 150)
const FLY_SPEED = 330;
const FLY_ZOOM = 0.3;      // flying, pinch (or the mouse wheel) out this far: you see ~3x as far, and the ship goes higher
const VALLEY_R = 3800;     // the farm is in a valley this far across each way, with mountains all round...
const FLY_R = 3450;        // ...and your ship can't fly further out than this (it runs into the mountains)
const LAND_HALF = 11000;   // the land (and the mountains) go on this far each way (past the horizon)
const FLY_TILT = 1.0;      // flying, the camera leans back this far (radians) to see out over the valley
const TREE_PATCH = 2000;   // the valley's trees come in patches this big (patches off the screen aren't drawn)
const TREE_NEAR = 4200;    // patches further than this from the camera are drawn as simple trees
const TREE_GAP = 60;       // trees out in the valley grow this far apart (as thick as round the farm)
const LEDGE_H = 560;       // the cliff the waterfall pours off is this high
const TREE_LINE = 900;     // no trees higher up the mountains than this
const SHIP_SEATS = 15;     // chickens that fit in your ship
const SPACE_SEATS = 5;     // ...and that can go to space with you
const PASSENGERS = 'donovan-chicken-passengers'; // (the chickens away in space with you)
const PICK_REACH = 38;     // walk this close to a log or hay to pick it up
const LOAD_REACH = 75;     // drive this close to load it into the trailer
const DOOR_REACH = 80;     // this close to the barn door to put things in it
// What things cost to build (out of the barn).
const COSTS = {
  house: { wood: 3, hay: 2 }, nest: { hay: 1 }, food: { wood: 1 }, water: { wood: 1 },
  army: { wood: 5 }, school: { wood: 4 }, flowers: {}, fence: { wood: 1 }, dock: { wood: 6, rock: 2 },
};
const UPGRADES = {
  2: '👓 Glasses: lays eggs twice as fast!',
  3: '🎓 Cap: brings its eggs to your basket, and won\'t run away!',
  4: '🎒 Backpack: not hungry so often!',
  5: '🚀 Jetpack: flies, lays golden eggs, and leads the little ones! (Carry it to the barn to make a farmer.)',
};

const TOOLS = [
  { key: 'house', icon: '🏠', name: 'Hen House', r: 58 },
  { key: 'nest', icon: '🪺', name: 'Nest', r: 30 },
  { key: 'food', icon: '🌾', name: 'Feeder', r: 32 },
  { key: 'water', icon: '💧', name: 'Water', r: 32 },
  { key: 'army', icon: '🎖️', name: 'Army', r: 60 },
  { key: 'school', icon: '🏫', name: 'School', r: 56 },
  { key: 'flowers', icon: '🌻', name: 'Flowers', r: 30 },
  { key: 'dock', icon: '🛸', name: 'Ship Dock', r: 100 },
  { key: 'fence', icon: '🪵', name: 'Fence' },
  { key: 'tidy', icon: '🧹', name: 'Tidy' },
];
const TOOL = Object.fromEntries(TOOLS.map((t) => [t.key, t]));
const SOLID = new Set(['house', 'school', 'army']); // you walk round these

const between = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 0 at a, 1 at b, easing in between (a can be more than b).
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
// The same "random" number every time for a square (so the forest grows the same each visit).
const tileRandom = (i, j, n) => {
  const v = Math.sin(i * 127.1 + j * 311.7 + n * 74.7) * 43758.5453;
  return v - Math.floor(v);
};

export function chickenFarmScreen(world, ui, onBack) {
  const farm = new ChickenFarm(world, ui, onBack);
  window.chickenFarm = farm; // for testing from the browser console
  return () => {
    window.chickenFarm = null;
    farm.destroy();
  };
}

class ChickenFarm {
  constructor(world, ui, onBack) {
    this.world = world;
    this.ui = ui;
    this.onBack = onBack;
    const { scene, W, H } = world;
    this.scene = scene;
    this.previousClear = scene.clearColor.clone();
    scene.clearColor = BABYLON.Color4.FromHexString('#bfe3f5ff');
    // Softer daylight than space (the space lights are strong, for dark colours).
    this.sun = scene.getLightByName('sun');
    this.sky = scene.getLightByName('sky');
    this.oldLight = [this.sun.intensity, this.sky.intensity];
    this.sun.intensity = 0.75;
    this.sky.intensity = 0.55;

    // A fresh tilted view of the farm (you see the sides of things).
    world.setZoom(1);
    world.originX = 0;
    world.cameraX = 0;
    world.cameraY = 0;
    world.setTilt(TILT);
    // (See far over the planet when you fly high, fading into the sky.)
    scene.activeCamera.maxZ = 40000;
    this.oldFog = { mode: scene.fogMode, density: scene.fogDensity, color: scene.fogColor.clone() };
    scene.fogMode = BABYLON.Scene.FOGMODE_EXP2;
    scene.fogDensity = 0.00003;
    scene.fogColor = BABYLON.Color3.FromHexString('#bfe3f5');
    this.camDist = world.camDist; // (zooming out while you fly moves the camera back from this)
    this.zoom = 1;
    this.zoomTo = 1;
    const reach = world.reach;
    this.view = { top: H / 2 - reach.up, left: W / 2 - reach.halfTop, right: W / 2 + reach.halfTop };
    // Left to right: trees, the stream, the yard, trees.
    const side = Math.max(120, W * 0.12);
    this.stream = { left: side - 30, right: side + 50 };
    this.yard = { left: this.stream.right + 30, right: W - side - 20, top: H * 0.2, bottom: H - 150 };
    this.barn = { x: W / 2, y: this.yard.top - 10, w: 170, h: 90 };
    this.sacks = { x: W / 2 - 150, y: this.yard.top + 30 };
    // The fence line round the yard (the barn is part of the top side).
    // All the land you can walk on (the camera follows you round it).
    this.bounds = { left: 20, right: W + MORE_LAND_X, top: this.yard.top - 150, bottom: H + MORE_LAND_Y };
    // The valley the farm is in (its middle), with mountains all round.
    this.mid = { x: (this.bounds.left + this.bounds.right) / 2, y: (this.bounds.top + this.bounds.bottom) / 2 };
    this.startedAt = performance.now();

    this.root = new BABYLON.TransformNode('chicken-farm', scene);
    this.mats = {};
    this.things = [];
    this.hens = [];
    this.eggs = [];
    this.trees = [];
    this.tool = null;

    const saved = load();
    this.basket = saved.basket;
    this.store = saved.store; // what's in the barn: { level, wood, hay }
    this.items = [];          // logs and hay lying on the ground
    this.chopped = new Set(saved.chopped);
    this.mined = new Set(saved.mined); // (rocks you've broken)
    this.rocks = [];
    this.rockAt = new Map();
    this.crops = new Map();
    this.makeTiles(saved.dug);

    this.makeGround();
    this.makeStream();
    this.makeTrees();
    this.makeWilds();
    this.makeBarn();
    this.makeSilos();
    this.makeSacks();
    this.makeShip();
    this.makeFences(saved.fences, saved.gates, saved.openGates);
    const things = saved.things || this.starterThings();
    for (const t of things) {
      const thing = this.build(t.type, W / 2 + t.dx, H / 2 + t.dy, { quiet: true });
      if (!thing) continue;
      if (thing.level != null) this.setLevel(thing, t.level ?? 1);
      if (thing.type === 'house' && Array.isArray(t.eggs)) {
        thing.eggs = t.eggs.slice(0, HOUSE_EGGS).map((ms) => performance.now() + clamp(+ms || 0, 0, EGG_MS));
      }
    }
    this.parkShip(saved.shipDock);
    this.makeYardRocks();
    for (const h of saved.hens) this.addHen(h);
    for (const c of saved.crops) if (this.dirt.has(c.k)) this.plant(c.k, c.age);
    this.makePlayer();
    this.makeAtv(saved.atv);
    saved.hens.forEach((s, n) => { // (the chickens that were riding in the trailer)
      if (s.inTrailer && this.atv.load.length < TRAILER_HOLD) this.henIntoTrailer(this.hens[n]);
      if (s.inShip) this.henOutOfShip(this.hens[n], this.ship.dock, n, saved.hens.length); // (the ship landed while you were away)
    });
    for (const it of saved.items) this.dropItem(it.kind, it.x, it.y, { quiet: true });
    this.me.seeds = saved.seeds;
    this.me.holding = saved.holding;
    for (const kind of KINDS) this.store[kind] = Math.min(this.store[kind], this.barnRoom()); // (never more than it holds)
    if (this.me.holding && this.roomFor(this.me.holding) < 0) this.me.holding = null; // (nowhere to put it)
    this.me.chainsaw = saved.chainsaw;
    this.setPail(saved.water);
    this.showCarrying();

    this.makeUi();
    this.welcomeBack(); // (chickens that went to space with you)
    this.stopFrame = world.onFrame((now, dt) => this.update(now, dt));
    this.listen();
  }

  // ---------- The farm ----------

  mat(color, emissive = null) {
    const key = color + (emissive || '');
    if (!this.mats[key]) {
      const m = new BABYLON.StandardMaterial('farm-' + key, this.scene);
      m.diffuseColor = hex(color);
      m.specularColor = new BABYLON.Color3(0.05, 0.05, 0.05);
      if (emissive) m.emissiveColor = hex(emissive);
      this.mats[key] = m;
    }
    return this.mats[key];
  }

  put(mesh, color, x, y, z, parent) {
    mesh.material = typeof color === 'string' ? this.mat(color) : color;
    mesh.parent = parent;
    mesh.position.set(x, y, z);
    return mesh;
  }

  makeGround() {
    const { scene } = this;
    // The dirt squares.
    this.dirtMeshes = new Map();
    for (const k of this.dirt) this.drawDirt(k);
    for (const k of this.barnTiles) this.drawDirt(k); // (the barn stands on dirt too)
    // Some tufts of grass on the yard, so it isn't flat brown.
    const y = this.yard;
    for (let i = 0; i < 26; i++) {
      const tuft = BABYLON.MeshBuilder.CreateCylinder('tuft', { diameterTop: 0, diameterBottom: 9, height: 8, tessellation: 5 }, scene);
      this.put(tuft, pick(['#6fa346', '#7fb552', '#5e9640']), 0, 0, 0, this.root);
      tuft.position.copyFrom(this.world.at(between(y.left, y.right), between(y.top, y.bottom), 4));
    }
  }

  // ---------- The dirt squares ----------

  tileOf(x, y) {
    return { i: Math.floor(x / TILE), j: Math.floor(y / TILE) };
  }

  tileKey(i, j) {
    return `${i},${j}`;
  }

  tileCenter(k) {
    const [i, j] = k.split(',').map(Number);
    return { x: (i + 0.5) * TILE, y: (j + 0.5) * TILE, i, j };
  }

  isDirt(x, y) {
    const { i, j } = this.tileOf(x, y);
    return this.dirt.has(this.tileKey(i, j));
  }

  isWaterTile(i) {
    return i * TILE < this.stream.right + 6 && (i + 1) * TILE > this.stream.left - 6;
  }

  // The yard you start with (and the squares the barn stands on), plus any you've dug.
  makeTiles(dug = []) {
    const { yard, barn } = this;
    this.dirt = new Set();
    this.barnTiles = new Set();
    for (let i = Math.floor(yard.left / TILE) - 1; i * TILE < yard.right + TILE; i++) {
      for (let j = Math.floor((barn.y - barn.h / 2) / TILE); j * TILE < yard.bottom + TILE; j++) {
        const x0 = i * TILE;
        const y0 = j * TILE;
        const k = this.tileKey(i, j);
        // (Squares the barn stands on. The row in front of its door is yard.)
        if (x0 < barn.x + barn.w / 2 && x0 + TILE > barn.x - barn.w / 2 && y0 < barn.y + barn.h / 2 && y0 + TILE > barn.y - barn.h / 2
          && y0 + TILE / 2 < barn.y + barn.h / 2) {
          this.barnTiles.add(k);
          continue;
        }
        const cx = x0 + TILE / 2;
        const cy = y0 + TILE / 2;
        if (cx > yard.left && cx < yard.right && cy > yard.top && cy < yard.bottom) this.dirt.add(k);
      }
    }
    this.startDirt = new Set(this.dirt);
    for (const k of dug) {
      const { i } = this.tileCenter(k);
      if (!this.barnTiles.has(k) && !this.isWaterTile(i)) this.dirt.add(k);
    }
  }

  drawDirt(k) {
    const { x, y } = this.tileCenter(k);
    let mesh;
    if (!this.dirtBase) {
      mesh = this.dirtBase = BABYLON.MeshBuilder.CreateGround('dirt', { width: TILE, height: TILE }, this.scene);
      mesh.material = this.mat('#c9a46b');
      mesh.parent = this.root;
    } else {
      mesh = this.dirtBase.createInstance('dirt');
      mesh.parent = this.root;
    }
    mesh.position.copyFrom(this.world.at(x, y, 0.5));
    this.dirtMeshes.set(k, mesh);
  }

  // A grass square next to the yard, close to you, that you could dig.
  digSpot() {
    const me = this.me;
    const { i: pi, j: pj } = this.tileOf(me.x, me.y);
    let best = null;
    for (let i = pi - 1; i <= pi + 1; i++) {
      for (let j = pj - 1; j <= pj + 1; j++) {
        const k = this.tileKey(i, j);
        if (this.dirt.has(k) || this.barnTiles.has(k) || this.isWaterTile(i)) continue;
        const c = this.tileCenter(k);
        if (c.x < this.bounds.left || c.x > this.bounds.right || c.y < this.bounds.top || c.y > this.bounds.bottom) continue;
        const nextToYard = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => this.dirt.has(this.tileKey(i + a, j + b)));
        if (!nextToYard) continue;
        if (this.trees.some((t) => !t.down && t.key === k) || this.rockAt.has(k)) continue;
        const d = Math.hypot(c.x - me.x, c.y - me.y);
        if (d < 80 && (!best || d < best.d)) best = { k, d, ...c };
      }
    }
    return best;
  }

  startDig(spot) {
    const me = this.me;
    me.dig = { spot, t0: performance.now(), hits: 0 };
    me.target = null;
    me.finger = null;
    me.heading = Math.atan2(spot.x - me.x, -(spot.y - me.y));
    me.pick.setEnabled(true);
  }

  digging(now) {
    const me = this.me;
    const d = me.dig;
    const t = (now - d.t0) / DIG_MS;
    me.moving = false;
    this.placeMe();
    me.model.arms[1].rotation.set(-Math.PI / 2 - Math.sin(t * Math.PI * 6) * 0.9, 0, 0);
    const hits = Math.floor(t * 3);
    if (hits > d.hits) {
      d.hits = hits;
      sound.drum(false, 0.4);
      this.world.burst(d.spot.x, d.spot.y, { count: 6, color: '#a5814f', size: [3, 7], dist: [10, 35], ms: 350, h: 8 });
    }
    if (t < 1) return;
    me.dig = null;
    me.pick.setEnabled(false);
    this.digTile(d.spot.k);
  }

  // A grass square becomes dirt. Fence sections it was next to are inside
  // the yard now: they come down, and you get their wood back.
  digTile(k) {
    if (this.dirt.has(k)) return;
    const { i, j, x, y } = this.tileCenter(k);
    let back = 0;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!this.dirt.has(this.tileKey(i + a, j + b))) continue;
      const e = this.edgeKey(i, j, i + a, j + b);
      if (this.fences.has(e)) {
        this.removeFence(e);
        back++;
      }
    }
    this.dirt.add(k);
    this.drawDirt(k);
    this.world.burst(x, y, { count: 12, color: '#c9a46b', size: [5, 10], dist: [20, 60], ms: 450, h: 10 });
    if (back) { // (the fence's wood goes back in the barn)
      this.store.wood = Math.min(this.barnRoom(), this.store.wood + back);
      this.popText(x, y, `+${back} 🪵 🏚️`);
    }
    this.showStatus();
    this.save();
  }

  // The stream down the left side (fill your pail here), with ripples.
  makeStream() {
    const s = this.stream;
    const top = this.bounds.top - 400;
    const bottom = this.bounds.bottom + 400;
    this.streamFarm = { top, bottom }; // (this stretch is straight; the rest winds through the valley)
    const water = BABYLON.MeshBuilder.CreateGround('stream', { width: s.right - s.left, height: bottom - top }, this.scene);
    water.material = this.waterMaterial();
    water.parent = this.root;
    water.position.copyFrom(this.world.at((s.left + s.right) / 2, (top + bottom) / 2, 1));
    for (const x of [s.left - 6, s.right + 6]) {
      const bank = BABYLON.MeshBuilder.CreateBox('bank', { width: 12, height: 6, depth: bottom - top }, this.scene);
      this.put(bank, '#7a6a52', 0, 0, 0, this.root);
      bank.position.copyFrom(this.world.at(x, (top + bottom) / 2, 2));
    }
    this.ripples = [];
    for (let i = 0; i < 14; i++) {
      const r = BABYLON.MeshBuilder.CreateBox('ripple', { width: between(10, 26), height: 1, depth: 3 }, this.scene);
      this.put(r, this.mat('#d8f1ff', '#9fd4f5'), 0, 0, 0, this.root);
      this.ripples.push({ mesh: r, x: between(s.left + 10, s.right - 10), y: between(top, bottom), top, bottom });
    }
  }

  makeTrees() {
    const { yard, stream, bounds } = this;
    this.treeShades = TREE_GREENS.map((c) => this.mat(c));
    this.makeTreeKinds();
    this.treeAt = new Map(); // square -> the tree standing on it
    const i0 = Math.floor(bounds.left / TILE) - 2;
    const j0 = Math.floor(bounds.top / TILE) - 3;
    const i1 = Math.ceil((bounds.right + 3 * TILE) / TILE);
    const j1 = Math.ceil((bounds.bottom + 3 * TILE) / TILE);
    this.forestEdge = { left: i0 * TILE, top: j0 * TILE, right: i1 * TILE, bottom: j1 * TILE }; // (real trees inside; the picture outside)
    for (let i = i0; i < i1; i++) {
      for (let j = j0; j < j1; j++) {
        const k = this.tileKey(i, j);
        if (this.dirt.has(k) || this.barnTiles.has(k) || this.isWaterTile(i)) continue;
        const { x, y } = this.tileCenter(k);
        if (x > stream.left - 10 && x < yard.left) continue; // (the stream and its bank: the way to the water)
        if (Math.hypot(x - (yard.right - 50), y - (yard.bottom - 40)) < 120) continue; // (round your ship's pad)
        if (tileRandom(i, j, 7) < 0.07) { // (a rock here, not a tree)
          if (!this.mined.has(k)) this.placeRock(k, x + (tileRandom(i, j, 2) - 0.5) * 16, y + (tileRandom(i, j, 3) - 0.5) * 16, tileRandom(i, j, 4));
          continue;
        }
        if (tileRandom(i, j, 1) > 0.93 || this.chopped.has(k)) continue; // (thick forest right up to the yard)
        const r = (n) => tileRandom(i, j, n);
        const tree = { key: k, x: x + (r(2) - 0.5) * 20, y: y + (r(3) - 0.5) * 20, size: 95 + r(4) * 55, look: r(5), turn: r(6) };
        this.plantTree(tree);
        this.trees.push(tree);
        this.treeAt.set(k, tree);
      }
    }
  }

  // ---------- The valley ----------

  // The farm is flat; round it the land rolls in hills down to a lake in the
  // south, and all round the valley stand snowy mountains (a waterfall pours
  // off a cliff in the north and runs past the farm as the stream). Thick
  // forest covers it all.
  planLand() {
    const edge = this.forestEdge;
    const m = this.mid;
    const sx = (this.stream.left + this.stream.right) / 2;
    const flat = { left: edge.left - 120, right: edge.right + 120, top: edge.top - 120, bottom: this.streamFarm.bottom };
    const ringAt = (a) => VALLEY_R + 260 * Math.sin(3 * a + 0.7) + 180 * Math.sin(5 * a + 2.1) + 90 * Math.sin(11 * a);
    const north = -Math.PI / 2;
    const fallY = m.y - ringAt(north) + 40; // (the foot of the waterfall)
    this.land = {
      flat, sx, ringAt, fallY,
      lake: { x: sx + 420, y: m.y + 2350, r: 620 },
    };
    this.land.fallX = this.streamX(fallY);
  }

  // Where the stream runs at that height down the valley (straight by the farm).
  streamX(y) {
    const L = this.land;
    const f = this.streamFarm;
    const off = y < f.top ? f.top - y : y > f.bottom ? y - f.bottom : 0;
    const k = smooth(0, 700, off);
    return L.sx + k * (Math.sin(y / 650) * 170 + Math.sin(y / 1700 + 1) * 260);
  }

  // How high the land is there (0 on the farm), and a few things about the spot.
  landAt(x, y) {
    const L = this.land;
    const m = this.mid;
    // Out of the flat farm, the hills come up gently.
    const ox = Math.max(L.flat.left - x, 0, x - L.flat.right);
    const oy = Math.max(L.flat.top - y, 0, y - L.flat.bottom);
    const ramp = smooth(0, 900, Math.hypot(ox, oy));
    let h = ramp * Math.max(0, 150 + 110 * Math.sin(x / 760 + 1) * Math.cos(y / 900) + 80 * Math.sin((x + y) / 1450) + 120 * Math.sin(x / 2200 - y / 1800));
    // The mountains all round.
    const d = Math.hypot(x - m.x, y - m.y);
    const a = Math.atan2(y - m.y, x - m.x);
    const r0 = L.ringAt(a);
    const peaks = 0.75 + 0.25 * Math.sin(7 * a + 1.3) * Math.cos(3 * a) + 0.12 * Math.sin(19 * a);
    const mountain = smooth(r0 - 200, r0 + 1500, d) * 3200 * peaks + smooth(r0 + 1500, r0 + 3200, d) * 600 * Math.sin(a * 13 + d / 500);
    h = Math.max(h, mountain);
    // The cliff the waterfall pours off (a flat shelf on top, a sheer face).
    const ledge = smooth(420, 280, Math.abs(x - L.fallX)) * smooth(L.fallY - 40, L.fallY - 75, y);
    h = Math.max(h, LEDGE_H * ledge);
    // The stream's little valley, from the foot of the waterfall down to the lake.
    let valley = 0;
    if (y > L.fallY - 10 && y < L.lake.y) {
      const dx = Math.abs(x - this.streamX(y));
      valley = smooth(230, 80, dx) * smooth(L.fallY - 10, L.fallY + 60, y); // (a flat bed for the water)
      h *= 1 - valley;
    }
    // The lake: a hollow full of water.
    const lakeDist = Math.hypot(x - L.lake.x, (y - L.lake.y) * 1.25);
    const lake = smooth(L.lake.r + 260, L.lake.r - 80, lakeDist);
    h = h * (1 - lake) - 70 * lake;
    return { h, valley, lake, lakeDist, ledge, mountain: smooth(r0 - 200, r0 + 300, d) };
  }

  makeWilds() {
    this.planLand();
    this.makeLand();
    this.makeWildTrees();
    this.makeWater();
    this.makeClouds();
  }

  // The land: one big shaped mesh, coloured by height (grass, rock, snow).
  makeLand() {
    const { scene } = this;
    const m = this.mid;
    const size = LAND_HALF * 2;
    const ground = BABYLON.MeshBuilder.CreateGround('farm-land', { width: size, height: size, subdivisions: 300, updatable: true }, scene);
    ground.parent = this.root;
    ground.position.copyFrom(this.world.at(m.x, m.y, -0.5));
    const pos = ground.getVerticesData(BABYLON.VertexBuffer.PositionKind);
    const colors = [];
    const c = (hexColor) => BABYLON.Color3.FromHexString(hexColor);
    const grass = c('#8fc25b');
    const hill = c('#6f9e45');
    const rock = c('#8d877c');
    const snow = c('#f2f4f6');
    const sand = c('#d9c58f');
    for (let v = 0; v < pos.length; v += 3) {
      const x = m.x + pos[v];
      const y = m.y - pos[v + 2];
      const spot = this.landAt(x, y);
      const h = spot.h;
      pos[v + 1] = h;
      const wobble = 160 * Math.sin(x / 310) * Math.cos(y / 270);
      let col = BABYLON.Color3.Lerp(grass, hill, clamp(h / 500, 0, 1));
      col = BABYLON.Color3.Lerp(col, rock, spot.ledge * 0.85);
      col = BABYLON.Color3.Lerp(col, rock, smooth(TREE_LINE - 100, TREE_LINE + 500, h + wobble));
      col = BABYLON.Color3.Lerp(col, snow, smooth(2000, 2300, h + wobble));
      col = BABYLON.Color3.Lerp(col, sand, smooth(this.land.lake.r + 240, this.land.lake.r + 150, spot.lakeDist)); // (a sandy shore)
      colors.push(col.r, col.g, col.b, 1);
    }
    ground.updateVerticesData(BABYLON.VertexBuffer.PositionKind, pos);
    ground.setVerticesData(BABYLON.VertexBuffer.ColorKind, colors);
    const normals = [];
    BABYLON.VertexData.ComputeNormals(pos, ground.getIndices(), normals);
    ground.updateVerticesData(BABYLON.VertexBuffer.NormalKind, normals);
    const mat = new BABYLON.StandardMaterial('farm-land', scene);
    mat.specularColor = new BABYLON.Color3(0, 0, 0);
    ground.material = mat;
    ground.isPickable = false;
    ground.freezeWorldMatrix();
  }

  // Real trees all over the valley (and up the mountainsides to the tree
  // line). There are thousands, so each kind of tree is drawn in one go.
  makeWildTrees() {
    const L = this.land;
    const m = this.mid;
    const edge = this.forestEdge;
    const patches = new Map(); // (patch -> where each kind of tree goes in it)
    const reach = VALLEY_R + 1400;
    let count = 0;
    for (let x = m.x - reach; x < m.x + reach; x += TREE_GAP) {
      for (let y = m.y - reach; y < m.y + reach; y += TREE_GAP) {
        const i = Math.round(x / TREE_GAP);
        const j = Math.round(y / TREE_GAP);
        const r = (k) => tileRandom(i + 9000, j + 9000, k);
        const tx = x + (r(1) - 0.5) * TREE_GAP * 0.8;
        const ty = y + (r(2) - 0.5) * TREE_GAP * 0.8;
        if (tx > edge.left - 20 && tx < edge.right + 20 && ty > edge.top - 20 && ty < edge.bottom + 20) continue; // (the farm's own trees)
        if (r(3) > 0.93) continue; // (the odd gap, as round the farm)
        const spot = this.landAt(tx, ty);
        if (spot.h > TREE_LINE * (0.8 + r(4) * 0.4) || spot.lakeDist < L.lake.r + 140) continue;
        if (Math.abs(tx - this.streamX(ty)) < 75 && ty < L.lake.y && ty > L.fallY) continue; // (the stream: trees right up to its banks)
        if (Math.abs(tx - L.fallX) < 120 && ty < L.fallY + 40 && ty > L.fallY - 700) continue; // (the waterfall and the river above it)
        const key = `${Math.floor(tx / TREE_PATCH)},${Math.floor(ty / TREE_PATCH)}`;
        if (!patches.has(key)) patches.set(key, this.treeKinds.map(() => []));
        patches.get(key)[Math.floor(r(5) * this.treeKinds.length)].push({ x: tx, y: ty, h: spot.h, size: 95 + r(6) * 55, turn: r(7) * Math.PI * 2 });
        count++;
      }
    }
    // Each part of each kind of tree, once, with its place in the tree built
    // into its shape (and if the model is mirrored, its faces turned the right way round).
    const baked = this.treeKinds.map((kind) => kind.parts.map((p) => {
      const mesh = p.mesh.clone('wild-tree');
      mesh.parent = null;
      mesh.position.copyFrom(p.position);
      mesh.rotationQuaternion = p.rotation.clone();
      mesh.scaling.copyFrom(p.scaling);
      mesh.makeGeometryUnique?.();
      mesh.bakeCurrentTransformIntoVertices();
      mesh.parent = this.root;
      mesh.isPickable = false;
      mesh.setEnabled(false);
      return mesh;
    }));
    // A simple tree for far away: one cone, coloured for each tree.
    const cone = BABYLON.MeshBuilder.CreateCylinder('far-tree', { diameterTop: 0, diameterBottom: 0.55, height: 1, tessellation: 6 }, this.scene);
    cone.bakeTransformIntoVertices(BABYLON.Matrix.Translation(0, 0.5, 0)); // (standing on the ground)
    const coneMat = new BABYLON.StandardMaterial('far-tree', this.scene);
    coneMat.specularColor = new BABYLON.Color3(0, 0, 0);
    cone.material = coneMat;
    cone.parent = this.root;
    cone.isPickable = false;
    cone.setEnabled(false);
    const shades = TREE_GREENS.map((c) => BABYLON.Color3.FromHexString(c));
    const treeM = new BABYLON.Matrix();
    const place = (t, scale) => BABYLON.Matrix.ComposeToRef(new BABYLON.Vector3(scale, scale, scale), BABYLON.Quaternion.RotationAxis(BABYLON.Axis.Y, t.turn), this.world.at(t.x, t.y, t.h - 2), treeM);
    this.treePatches = [];
    for (const [key, kinds] of patches) {
      const [pi, pj] = key.split(',').map(Number);
      const all = kinds.flat();
      const patch = { x: (pi + 0.5) * TREE_PATCH, y: (pj + 0.5) * TREE_PATCH, h: all.reduce((n, t) => n + t.h, 0) / all.length, near: [], far: null, showing: null };
      kinds.forEach((trees, n) => {
        if (!trees.length) return;
        const kind = this.treeKinds[n];
        baked[n].forEach((base) => {
          const mesh = this.shareMesh(base, 'wild-tree');
          const buf = new Float32Array(trees.length * 16);
          trees.forEach((t, k) => {
            place(t, t.size / 100 * kind.scale);
            treeM.copyToArray(buf, k * 16);
          });
          mesh.thinInstanceSetBuffer('matrix', buf, 16, true);
          mesh.thinInstanceRefreshBoundingInfo(false); // (so a patch off the screen isn't drawn)
          mesh.freezeWorldMatrix();
          patch.near.push(mesh);
        });
      });
      const far = this.shareMesh(cone, 'far-tree');
      const buf = new Float32Array(all.length * 16);
      const colors = new Float32Array(all.length * 4);
      all.forEach((t, k) => {
        place(t, t.size * 0.95);
        treeM.copyToArray(buf, k * 16);
        const c = shades[Math.floor(tileRandom(Math.round(t.x), Math.round(t.y), 1) * shades.length)];
        colors.set([c.r * 0.9, c.g * 0.9, c.b * 0.9, 1], k * 4);
      });
      far.thinInstanceSetBuffer('matrix', buf, 16, true);
      far.thinInstanceSetBuffer('color', colors, 4, true);
      far.thinInstanceRefreshBoundingInfo(false);
      far.freezeWorldMatrix();
      patch.far = far;
      this.treePatches.push(patch);
    }
    this.wildTreeCount = count;
    this.showTreePatches(true);
  }

  // A new mesh with the same shape and look as that one. (Its own copy of
  // the shape: where each of its trees stands is kept with the shape.)
  shareMesh(base, name) {
    const mesh = new BABYLON.Mesh(name, this.scene);
    base.geometry.copy(`${name}-${this.scene.getUniqueId()}`).applyToMesh(mesh);
    mesh.material = base.material;
    if (base.sideOrientation != null) mesh.sideOrientation = base.sideOrientation; // (a mirrored model's faces turned the right way)
    if (base.overrideMaterialSideOrientation != null) mesh.overrideMaterialSideOrientation = base.overrideMaterialSideOrientation;
    mesh.parent = this.root;
    mesh.isPickable = false;
    return mesh;
  }

  // Near patches get the real trees; far ones the simple ones.
  showTreePatches(force = false) {
    const cam = this.scene.activeCamera.position;
    for (const p of this.treePatches || []) {
      const at = this.world.at(p.x, p.y, p.h);
      const near = BABYLON.Vector3.Distance(cam, at) < TREE_NEAR + TREE_PATCH * 0.7;
      if (!force && near === p.showing) continue;
      p.showing = near;
      for (const mesh of p.near) mesh.setEnabled(near);
      p.far.setEnabled(!near);
    }
  }

  // Water: blue, a little see-through, with ripples that drift along.
  waterMaterial() {
    if (this.waterMat) return this.waterMat;
    const { scene } = this;
    const tex = new BABYLON.DynamicTexture('water-ripples', { width: 256, height: 256 }, scene, true);
    const ctx = tex.getContext();
    ctx.fillStyle = '#3b8fd4';
    ctx.fillRect(0, 0, 256, 256);
    for (let k = 0; k < 70; k++) {
      ctx.fillStyle = `rgba(255, 255, 255, ${0.08 + Math.random() * 0.18})`;
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const w = 12 + Math.random() * 40;
      ctx.fillRect(x, y, w, 2 + Math.random() * 2);
      ctx.fillRect(x - 256, y, w, 3); // (wraps round)
    }
    tex.update();
    tex.wrapU = BABYLON.Texture.WRAP_ADDRESSMODE;
    tex.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
    const mat = new BABYLON.StandardMaterial('water', scene);
    mat.diffuseTexture = tex;
    mat.emissiveColor = new BABYLON.Color3(0.08, 0.18, 0.3);
    mat.specularColor = new BABYLON.Color3(0.25, 0.25, 0.25);
    mat.specularPower = 64;
    this.waterMat = mat;
    this.rippleTex = tex;
    return mat;
  }

  // The stream down the valley (from the waterfall to the lake), the
  // waterfall pouring off its cliff, and the lake.
  makeWater() {
    const { scene } = this;
    const L = this.land;
    const f = this.streamFarm;
    const half = (this.stream.right - this.stream.left) / 2;
    const water = this.waterMaterial();
    const ribbon = (name, points) => { // (points: [x, y, h] down the middle of the water)
      const left = [];
      const right = [];
      for (const [x, y, h] of points) {
        left.push(this.world.at(x - half, y, h));
        right.push(this.world.at(x + half, y, h));
      }
      const mesh = BABYLON.MeshBuilder.CreateRibbon(name, { pathArray: [left, right], sideOrientation: BABYLON.Mesh.DOUBLESIDE }, scene);
      mesh.material = water;
      mesh.parent = this.root;
      mesh.isPickable = false;
      return mesh;
    };
    const along = (y0, y1) => {
      const pts = [];
      for (let y = y0; y <= y1 + 1; y += 40) {
        const x = this.streamX(y);
        pts.push([x, y, Math.max(this.landAt(x, y).h, 0) + 3]);
      }
      return pts;
    };
    // (Up to the farm, and from the farm to where it runs into the lake.)
    ribbon('stream-north', along(L.fallY + 40, f.top + 2));
    let lakeEdge = f.bottom;
    while (lakeEdge < L.lake.y && this.landAt(this.streamX(lakeEdge), lakeEdge).lake < 0.6) lakeEdge += 20;
    ribbon('stream-south', along(f.bottom - 2, lakeEdge));
    // The river on top of the cliff, running to the edge.
    const top = [];
    for (let y = L.fallY - 700; y <= L.fallY - 60; y += 40) top.push([L.fallX, y, Math.max(this.landAt(L.fallX, y).h, LEDGE_H) + 3]);
    ribbon('river-top', top);
    // The lake.
    const lake = BABYLON.MeshBuilder.CreateDisc('lake', { radius: L.lake.r + 110, tessellation: 64 }, scene);
    lake.rotation.x = Math.PI / 2;
    lake.scaling.y = 0.8; // (a little longer than it's wide, like the hollow)
    lake.material = water;
    lake.parent = this.root;
    lake.isPickable = false;
    lake.position.copyFrom(this.world.at(L.lake.x, L.lake.y, -6));
    // The waterfall: a sheet of white water, curving out off the top of the cliff and straight down.
    const tex = new BABYLON.DynamicTexture('waterfall', { width: 64, height: 256 }, scene, true);
    const ctx = tex.getContext();
    ctx.fillStyle = '#bfe6ff';
    ctx.fillRect(0, 0, 64, 256);
    for (let k = 0; k < 60; k++) {
      ctx.fillStyle = `rgba(255, 255, 255, ${0.4 + Math.random() * 0.5})`;
      const x = Math.random() * 64;
      const y = Math.random() * 256;
      const h = 30 + Math.random() * 80;
      ctx.fillRect(x, y, 2 + Math.random() * 3, h);
      ctx.fillRect(x, y - 256, 2 + Math.random() * 3, h); // (wraps round)
    }
    for (let k = 0; k < 30; k++) {
      ctx.fillStyle = `rgba(90, 160, 220, ${0.25 + Math.random() * 0.25})`;
      ctx.fillRect(Math.random() * 64, Math.random() * 256, 2, 20 + Math.random() * 50);
    }
    tex.update();
    tex.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
    const fallMat = new BABYLON.StandardMaterial('waterfall', scene);
    fallMat.diffuseTexture = tex;
    fallMat.emissiveColor = new BABYLON.Color3(0.7, 0.75, 0.8);
    fallMat.specularColor = new BABYLON.Color3(0, 0, 0);
    fallMat.backFaceCulling = false;
    this.waterfallTex = tex;
    const paths = [];
    for (let k = 0; k <= 12; k++) {
      const t = k / 12;
      const y = L.fallY - 72 + 120 * Math.sqrt(t); // (out over the edge, then down, clear of the rock)
      const h = LEDGE_H + 3 - (LEDGE_H + 1) * t * t * 0.3 - (LEDGE_H + 1) * 0.7 * t;
      const w = half + 6 + t * 18;
      paths.push([this.world.at(L.fallX - w, y, h), this.world.at(L.fallX, y, h), this.world.at(L.fallX + w, y, h)]);
    }
    const fall = BABYLON.MeshBuilder.CreateRibbon('waterfall', { pathArray: paths }, scene);
    fall.material = fallMat;
    fall.parent = this.root;
    fall.isPickable = false;
    // White foam where it lands.
    const foamMat = new BABYLON.StandardMaterial('foam', scene);
    foamMat.diffuseColor = new BABYLON.Color3(1, 1, 1);
    foamMat.emissiveColor = new BABYLON.Color3(0.7, 0.75, 0.8);
    foamMat.alpha = 0.75;
    for (const [dx, dy, r] of [[0, 55, 75], [-35, 85, 48], [38, 80, 42]]) {
      const foam = BABYLON.MeshBuilder.CreateDisc('foam', { radius: r, tessellation: 24 }, scene);
      foam.rotation.x = Math.PI / 2;
      foam.scaling.y = 0.6;
      foam.material = foamMat;
      foam.parent = this.root;
      foam.isPickable = false;
      foam.position.copyFrom(this.world.at(L.fallX + dx, L.fallY + dy, 5));
    }
    this.fallFoot = { x: L.fallX, y: L.fallY + 50 };
  }

  // Every frame: the water ripples along, the waterfall pours, and spray comes up at its foot.
  updateWater(now, s) {
    if (!this.waterfallTex) return;
    this.waterfallTex.vOffset += s * 1.4;
    if (this.rippleTex) {
      this.rippleTex.uOffset -= s * 0.05;
      this.rippleTex.vOffset += s * 0.015;
    }
    if (now > (this.sprayAt || 0)) {
      this.sprayAt = now + 110;
      this.world.burst(this.fallFoot.x + between(-40, 40), this.fallFoot.y + between(-10, 40), { count: 3, color: '#ffffff', size: [8, 18], dist: [15, 60], ms: 800, h: 15 });
    }
    this.updateClouds(s);
    if (now > (this.patchesAt || 0)) {
      this.patchesAt = now + 250;
      this.showTreePatches();
    }
  }

  // ---------- Clouds ----------

  // Puffy clouds drift over the valley (you see them as you fly higher), and
  // more hang round the mountains.
  makeClouds() {
    const { scene } = this;
    const m = this.mid;
    const base = BABYLON.MeshBuilder.CreateSphere('cloud-puff', { diameter: 100, segments: 8 }, scene);
    base.parent = this.root;
    base.position.set(0, -5000, 0);
    base.isPickable = false;
    this.cloudMats = {};
    for (const key of ['valley', 'mountain']) {
      const mat = new BABYLON.StandardMaterial('cloud-' + key, scene);
      mat.diffuseColor = new BABYLON.Color3(1, 1, 1);
      mat.emissiveColor = new BABYLON.Color3(0.38, 0.42, 0.48); // (lit from above: round and puffy, not flat white)
      mat.specularColor = new BABYLON.Color3(0, 0, 0);
      mat.alpha = 0.92;
      this.cloudMats[key] = mat;
    }
    this.clouds = [];
    const cloud = (key, x, y, h, size) => {
      const node = new BABYLON.TransformNode('cloud', scene);
      node.parent = this.root;
      const puffs = 5 + Math.floor(Math.random() * 5);
      for (let k = 0; k < puffs; k++) {
        const puff = base.clone('cloud-puff');
        puff.material = this.cloudMats[key];
        puff.parent = node;
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * size * 0.9;
        const big = size * (0.6 + Math.random() * 0.6) / 100;
        puff.scaling.set(big * 1.3, big * 0.55, big);
        puff.position.set(Math.cos(a) * r, Math.random() * size * 0.15, Math.sin(a) * r * 0.6);
      }
      const c = { node, key, x, y, h, a: Math.atan2(y - m.y, x - m.x), d: Math.hypot(x - m.x, y - m.y), speed: between(18, 40) };
      this.clouds.push(c);
      this.placeCloud(c);
    };
    for (let k = 0; k < 7; k++) { // (a few over the valley)
      const a = Math.random() * Math.PI * 2;
      const d = Math.random() * (VALLEY_R - 300);
      cloud('valley', m.x + Math.cos(a) * d, m.y + Math.sin(a) * d, between(1100, 1500), between(130, 230));
    }
    for (let k = 0; k < 34; k++) { // (round the mountains)
      const a = (k / 34) * Math.PI * 2 + Math.random() * 0.15;
      const d = this.land.ringAt(a) + between(300, 1600);
      cloud('mountain', m.x + Math.cos(a) * d, m.y + Math.sin(a) * d, between(1500, 2600), between(300, 520));
    }
  }

  placeCloud(c) {
    c.node.position.copyFrom(this.world.at(c.x, c.y, c.h));
  }

  updateClouds(s) {
    if (!this.clouds) return;
    const m = this.mid;
    // (The ones over the valley only show once you're up high: close to the
    // ground they'd be right in front of the camera.)
    const show = smooth(0.45, 0.32, this.zoom); // (only zoomed right out: lower down they'd fill the screen)
    this.cloudMats.valley.alpha = 0.92 * show;
    for (const c of this.clouds) {
      if (c.key === 'valley') {
        c.node.setEnabled(show > 0.02);
        c.x += c.speed * s;
        if (c.x > m.x + VALLEY_R) c.x -= VALLEY_R * 2; // (drifted off east: back in the west)
      } else {
        c.a += c.speed * s / c.d * 0.3; // (slowly round the mountains)
        c.x = m.x + Math.cos(c.a) * c.d;
        c.y = m.y + Math.sin(c.a) * c.d;
      }
      this.placeCloud(c);
    }
  }

  // A boulder on a square (you can't walk through it: break it with the pickaxe).
  placeRock(k, x, y, r = Math.random()) {
    if (!this.rockBase) {
      this.rockBase = BABYLON.MeshBuilder.CreatePolyhedron('rock', { type: 2, size: 14 }, this.scene);
      this.rockBase.material = this.mat('#8d939c');
      this.rockBase.convertToFlatShadedMesh();
      this.rockBase.parent = this.root;
      this.rockBase.position.set(0, -5000, 0); // (out of sight: only its copies show)
    }
    const node = this.rockBase.createInstance('rock');
    node.parent = this.root;
    const size = 1.5 + r * 0.9;
    node.scaling.set(size, size * 0.75, size * (0.9 + r * 0.3));
    node.rotation.y = r * 6.28;
    node.position.copyFrom(this.world.at(x, y, 9 * size * 0.75));
    const rock = { key: k, x, y, node, size, down: false, isRock: true };
    this.rocks.push(rock);
    this.rockAt.set(k, rock);
    return rock;
  }

  // A few rocks in the yard to start with (the same ones every visit, until you break them).
  makeYardRocks() {
    for (const k of this.startDirt) {
      const { i, j, x, y } = this.tileCenter(k);
      if (tileRandom(i, j, 8) > 0.05 || this.mined.has(k) || this.rockAt.has(k)) continue;
      const busy = this.things.some((t) => Math.hypot(t.x - x, t.y - y) < t.r + 40)
        || Math.hypot(x - this.sacks.x, y - this.sacks.y) < 90
        || Math.hypot(x - this.barnDoor().x, y - this.barnDoor().y) < 120
        || this.crops.has(k) || y < this.yard.top + 90;
      if (!busy) this.placeRock(k, x, y, tileRandom(i, j, 4));
    }
  }

  rockTapped(q, p) {
    let best = null;
    for (const r of this.rocks) {
      if (r.down || Math.abs(r.x - q.x) > 90 || Math.abs(r.y - q.y) > 140) continue;
      const base = this.world.toScreen(r.x, r.y, 0);
      if (Math.abs(p.x - base.x) > 30 || p.y < base.y - 40 || p.y > base.y + 15) continue;
      if (!best || base.y > best.y) best = { r, y: base.y };
    }
    return best && [best.r];
  }

  rockNear(x, y, reach) {
    let best = null;
    for (const r of this.rocks) {
      const d = Math.hypot(r.x - x, r.y - y);
      if (!r.down && d < reach && (!best || d < best.d)) best = { r, d };
    }
    return best?.r;
  }

  // The trees are copies of a few shared models (two kinds of pine, each in
  // every green), so a whole forest stays quick to draw.
  makeTreeKinds() {
    this.treeKinds = [];
    for (const kind of ['pine', 'pineCrooked']) {
      for (const shade of this.treeShades) {
        const template = this.world.spawn(kind, 100, { by: 'height' });
        template.parent = this.root;
        template.position.set(0, -5000, 0); // (out of sight: only its copies show)
        template.computeWorldMatrix(true);
        const inv = template.getWorldMatrix().clone().invert();
        const parts = template.getChildMeshes().filter((m) => m.getTotalVertices() > 0).map((m) => {
          m.material = shade;
          const rel = m.computeWorldMatrix(true).multiply(inv);
          const scaling = new BABYLON.Vector3();
          const rotation = new BABYLON.Quaternion();
          const position = new BABYLON.Vector3();
          rel.decompose(scaling, rotation, position);
          return { mesh: m, scaling, rotation, position };
        });
        this.treeKinds.push({ kind, parts, scale: template.scaling.x }); // (the model's own size, to 100 tall)
      }
    }
  }

  plantTree(tree, grow = false) {
    const look = tree.look ?? Math.random();
    const { parts, scale } = this.treeKinds[Math.floor(look * this.treeKinds.length)];
    const node = new BABYLON.TransformNode('tree', this.scene);
    node.parent = this.root;
    for (const p of parts) {
      const copy = p.mesh.createInstance('tree');
      copy.parent = node;
      copy.position.copyFrom(p.position);
      copy.rotationQuaternion = p.rotation.clone();
      copy.scaling.copyFrom(p.scaling);
    }
    node.position.copyFrom(this.world.at(tree.x, tree.y, 0));
    node.rotation.y = (tree.turn ?? Math.random()) * Math.PI * 2;
    const full = tree.size / 100 * scale;
    node.scaling.setAll(full);
    tree.node = node;
    tree.down = false;
    if (grow) {
      node.scaling.setAll(0.01);
      this.world.animate(1200, (t) => node.scaling.setAll(Math.max(0.01, full * t)));
    }
  }

  // The big red barn at the top of the yard (tap it: make a farmer).
  makeBarn() {
    const { scene } = this;
    const node = new BABYLON.TransformNode('barn', scene);
    node.parent = this.root;
    node.position.copyFrom(this.world.at(this.barn.x, this.barn.y, 0));
    this.put(BABYLON.MeshBuilder.CreateBox('barn', { width: 170, height: 90, depth: 90 }, scene), '#b8352b', 0, 45, 0, node);
    const roof = BABYLON.MeshBuilder.CreateCylinder('barn-roof', { diameter: 120, height: 182, tessellation: 3 }, scene);
    this.put(roof, '#5a3a2a', 0, 104, 0, node);
    roof.rotation.set(0, 0, Math.PI / 2); // (lying on its side: the ridge runs left-right)
    this.put(BABYLON.MeshBuilder.CreateBox('barn-door', { width: 56, height: 62, depth: 2 }, scene), '#f3ead7', 0, 31, -46, node);
    this.put(BABYLON.MeshBuilder.CreateBox('barn-door-in', { width: 46, height: 54, depth: 2 }, scene), '#7b2a22', 0, 29, -47.5, node);
    this.put(BABYLON.MeshBuilder.CreateBox('barn-loft', { width: 26, height: 22, depth: 2 }, scene), '#f3ead7', 0, 108, -40, node);
    const hay = BABYLON.MeshBuilder.CreateSphere('hay', { diameter: 60, segments: 10 }, scene);
    this.put(hay, '#e3c159', 125, 18, 0, node);
    hay.scaling.y = 0.7;
  }

  // A silo beside the barn for each time it's been upgraded.
  makeSilos() {
    this.silos?.dispose(false, false);
    this.silos = new BABYLON.TransformNode('silos', this.scene);
    this.silos.parent = this.root;
    const b = this.barn;
    for (let n = 1; n < this.store.level; n++) {
      const x = b.x - b.w / 2 - 30 - (n - 1) * 46;
      const silo = new BABYLON.TransformNode('silo', this.scene);
      silo.parent = this.silos;
      silo.position.copyFrom(this.world.at(x, b.y - 20, 0));
      this.put(BABYLON.MeshBuilder.CreateCylinder('silo', { diameter: 38, height: 110, tessellation: 18 }, this.scene), '#c9cfd8', 0, 55, 0, silo);
      this.put(BABYLON.MeshBuilder.CreateSphere('silo-top', { diameter: 38, segments: 12, slice: 0.5 }, this.scene), '#8d96a8', 0, 110, 0, silo);
      for (const y of [30, 65, 95]) this.put(BABYLON.MeshBuilder.CreateTorus('silo-band', { diameter: 39, thickness: 2, tessellation: 18 }, this.scene), '#b8352b', 0, y, 0, silo);
    }
  }

  // The pile of feed sacks by the barn (grab one for a feeder).
  makeSacks() {
    const node = new BABYLON.TransformNode('sacks', this.scene);
    node.parent = this.root;
    node.position.copyFrom(this.world.at(this.sacks.x, this.sacks.y, 0));
    [[-14, 0, 0], [14, 0, 4], [0, 22, 2]].forEach(([x, y, z], i) => {
      const sack = this.makeSack('seed');
      sack.parent = node;
      sack.position.set(x, y, z);
      sack.rotation.y = i * 0.6;
    });
  }

  // A bag of seeds (green label), or a bundle of grain (golden, ears sticking out).
  makeSack(kind = 'seed') {
    const node = new BABYLON.TransformNode('sack', this.scene);
    const grain = kind === 'grain';
    const bag = BABYLON.MeshBuilder.CreateSphere('sack', { diameter: 28, segments: 8 }, this.scene);
    this.put(bag, grain ? '#e3c159' : '#d8c08a', 0, 13, 0, node);
    bag.scaling.set(0.9, 1.1, 0.7);
    this.put(BABYLON.MeshBuilder.CreateCylinder('sack-top', { diameter: 10, height: 8, tessellation: 8 }, this.scene), grain ? '#c79a2e' : '#b89a5e', 0, 28, 0, node);
    if (grain) {
      for (let i = 0; i < 5; i++) {
        const ear = BABYLON.MeshBuilder.CreateCylinder('ear', { diameterTop: 0, diameterBottom: 4, height: 12, tessellation: 5 }, this.scene);
        this.put(ear, '#f0c64a', (i - 2) * 2.5, 36, 0, node).rotation.z = (i - 2) * 0.2;
      }
    } else {
      this.put(BABYLON.MeshBuilder.CreateBox('sack-label', { width: 12, height: 9, depth: 1 }, this.scene), '#5fae3e', 0, 14, -9.5, node);
    }
    return node;
  }

  makePail() {
    const node = new BABYLON.TransformNode('pail', this.scene);
    this.put(BABYLON.MeshBuilder.CreateCylinder('pail', { diameterTop: 18, diameterBottom: 13, height: 16, tessellation: 14 }, this.scene), '#9aa3b2', 0, 8, 0, node);
    const water = BABYLON.MeshBuilder.CreateCylinder('pail-water', { diameter: 16, height: 1, tessellation: 14 }, this.scene);
    this.put(water, this.mat('#4fb3ff', '#1d5a86'), 0, 14.5, 0, node);
    const handle = BABYLON.MeshBuilder.CreateTorus('pail-handle', { diameter: 18, thickness: 1.2, tessellation: 16 }, this.scene);
    this.put(handle, '#5d6470', 0, 16, 0, node);
    handle.rotation.x = Math.PI / 2;
    handle.scaling.z = 1.1;
    return node;
  }

  // Your ship (it's parked on a dock: walk onto it to fly about the farm).
  // It's the one you fly in space: the ship you built in the Hangar, or the
  // classic one in your colour.
  makeShip() {
    const node = previewModel(this.world, 'blue', 110);
    node.parent = this.root;
    this.ship = { node, dock: null, x: 0, y: 0, h: 26, heading: 0, scale: node.scaling.x };
  }

  // ---------- Ship docks ----------

  docks() {
    return this.things.filter((t) => t.type === 'dock');
  }

  // Where the first dock goes (the farm always has one).
  starterDock() {
    return { x: this.yard.right - 110, y: this.yard.bottom - 100 };
  }

  // Park the ship on its dock (the one it was on, or the first one).
  parkShip(n) {
    let docks = this.docks();
    if (!docks.length) {
      const at = this.starterDock();
      this.build('dock', at.x, at.y, { quiet: true });
      docks = this.docks();
    }
    const dock = docks[Number.isInteger(n) && docks[n] ? n : 0];
    const ship = this.ship;
    ship.dock = dock;
    ship.x = dock.x;
    ship.y = dock.y;
    ship.h = 26;
    this.placeShip();
  }

  placeShip() {
    const ship = this.ship;
    // (Up in the air it's drawn over everything, so the trees never hide it.)
    const over = ship.h > 60 ? 1 : 0;
    if (ship.over !== over) {
      ship.over = over;
      for (const m of ship.node.getChildMeshes()) m.renderingGroupId = over;
    }
    ship.node.position.copyFrom(this.world.at(ship.x, ship.y, ship.h));
    const zoom = this.me?.flying ? Math.min(1, this.viewZoom || this.zoom || 1) : 1;
    ship.node.scaling.setAll(ship.scale * (1 / zoom) ** 0.7); // (zoomed far out, still big enough to see)
    ship.node.rotation.y = ship.heading; // (nose first)
    ship.node.rotation.z = this.me?.flying ? ship.bank || 0 : 0;
    this.placeShadow();
  }

  // A soft shadow on the ground under the ship (fainter and bigger the higher it is).
  placeShadow() {
    const ship = this.ship;
    if (!this.shipShadow) {
      const tex = new BABYLON.DynamicTexture('ship-shadow', { width: 128, height: 128 }, this.scene, true);
      const ctx = tex.getContext();
      const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
      g.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      tex.hasAlpha = true;
      tex.update();
      const mat = new BABYLON.StandardMaterial('ship-shadow', this.scene);
      mat.diffuseTexture = tex;
      mat.useAlphaFromDiffuseTexture = true;
      mat.disableLighting = true;
      mat.emissiveColor = new BABYLON.Color3(0, 0, 0);
      mat.zOffset = -4; // (drawn on top of the ground under it)
      const shadow = BABYLON.MeshBuilder.CreateGround('ship-shadow', { width: 130, height: 130 }, this.scene);
      shadow.material = mat;
      shadow.parent = this.root;
      shadow.isPickable = false;
      this.shipShadow = shadow;
    }
    const shadow = this.shipShadow;
    const ground = this.land ? Math.max(this.landAt(ship.x, ship.y).h, 0) : 0;
    const up = ship.h - ground;
    shadow.setEnabled(up > 40);
    if (up <= 40) return;
    // (Lying along the slope of the hill under it.)
    const e = 40;
    const hx = this.landAt(ship.x + e, ship.y).h - this.landAt(ship.x - e, ship.y).h;
    const hy = this.landAt(ship.x, ship.y + e).h - this.landAt(ship.x, ship.y - e).h;
    shadow.position.copyFrom(this.world.at(ship.x, ship.y, ground + 6));
    shadow.rotation.set(Math.atan2(hy, 2 * e), 0, -Math.atan2(hx, 2 * e));
    const k = 1 + up / 900;
    shadow.scaling.set(k * this.ship.node.scaling.x / this.ship.scale, 1, k * this.ship.node.scaling.x / this.ship.scale);
    shadow.material.alpha = clamp(1.2 - up / 1500, 0.25, 1);
  }

  // A metal pad with a metal fence round it, and a big sliding double gate at the front.
  make_dock(node, thing) {
    const s = this.scene;
    const H = DOCK_HALF;
    const G = DOCK_GATE;
    const metal = '#b9c2cc';
    const dark = '#6f7884';
    this.put(BABYLON.MeshBuilder.CreateBox('dock-floor', { width: H * 2, height: 2, depth: H * 2 }, s), '#7d8594', 0, 1, 0, node);
    this.put(BABYLON.MeshBuilder.CreateCylinder('dock-pad', { diameter: 110, height: 4, tessellation: 24 }, s), '#9aa0b5', 0, 3, 0, node);
    const ring = BABYLON.MeshBuilder.CreateTorus('dock-ring', { diameter: 114, thickness: 4, tessellation: 40 }, s);
    ring.material = glowMaterial(s, '#7dffb0');
    ring.parent = node;
    ring.position.y = 6;
    // Yellow stripes in the gateway.
    for (let x = -G + 6; x < G; x += 20) {
      this.put(BABYLON.MeshBuilder.CreateBox('dock-stripe', { width: 10, height: 2.4, depth: 8 }, s), '#f0c020', x, 2, -H + 6, node);
    }
    const rail = (w, d, x, z) => {
      for (const y of [12, 26]) this.put(BABYLON.MeshBuilder.CreateBox('dock-rail', { width: w, height: 3, depth: d }, s), metal, x, y, z, node);
    };
    const post = (x, z) => this.put(BABYLON.MeshBuilder.CreateBox('dock-post', { width: 4, height: 34, depth: 4 }, s), dark, x, 17, z, node);
    rail(H * 2, 2, 0, H); // (the back)
    rail(2, H * 2, -H, 0); // (the sides)
    rail(2, H * 2, H, 0);
    for (const sx of [-1, 1]) rail(H - G, 2, sx * (H + G) / 2, -H); // (the front, either side of the gate)
    for (let a = -H; a <= H; a += 30) {
      post(a, H);
      post(-H, a);
      post(H, a);
      if (Math.abs(a) >= G) post(a, -H);
    }
    for (const x of [-G, G]) post(x, -H);
    // The gate: two panels that slide sideways, behind the fence either side.
    const panel = (side) => {
      const p = new BABYLON.TransformNode('dock-gate', s);
      p.parent = node;
      p.position.set(side * G / 2, 0, -H - 4);
      for (const y of [4, 30]) this.put(BABYLON.MeshBuilder.CreateBox('gate-frame', { width: G - 2, height: 3, depth: 3 }, s), dark, 0, y, 0, p);
      for (let x = -G / 2 + 4; x < G / 2; x += 7) this.put(BABYLON.MeshBuilder.CreateBox('gate-bar', { width: 2, height: 26, depth: 2 }, s), metal, x, 17, 0, p);
      return p;
    };
    thing.gate = { left: panel(-1), right: panel(1), open: 0 };
  }

  // Inside that dock's fence?
  inDock(d, x, y) {
    return Math.abs(x - d.x) < DOCK_HALF && Math.abs(y - d.y) < DOCK_HALF;
  }

  dockAt(x, y) {
    return this.docks().find((d) => this.inDock(d, x, y)) || null;
  }

  // Going from (x0, y0) to (x1, y1) crosses a dock's metal fence? (Only
  // through its gateway, while the gate is open.)
  dockBlocks(x0, y0, x1, y1) {
    for (const d of this.docks()) {
      if (this.inDock(d, x0, y0) === this.inDock(d, x1, y1)) continue;
      const gateway = Math.abs(x0 - d.x) < DOCK_GATE - 6 && Math.abs(x1 - d.x) < DOCK_GATE - 6 && Math.max(y0, y1) > d.y + DOCK_HALF - 30;
      if (!gateway || d.gate.open < 0.7) return true;
    }
    return false;
  }

  // The gates slide open when you come up to them (or a chicken following
  // you does), and shut again after.
  updateDocks(s) {
    const me = this.me;
    const walkers = this.hens.filter((h) => h.followMe && h.node.isEnabled());
    for (const d of this.docks()) {
      const gx = d.x;
      const gy = d.y + DOCK_HALF;
      const want = (!me.flying && me.h <= OVER_FENCE && Math.hypot(me.x - gx, me.y - gy) < 100)
        || walkers.some((h) => Math.hypot(h.x - gx, h.y - gy) < 80) ? 1 : 0;
      const g = d.gate;
      const was = g.open;
      g.open = clamp(g.open + Math.sign(want - g.open) * s * 2.5, 0, 1);
      if (was === 1 - want && g.open !== was) sound.drum(true, 0.12); // (starts to slide)
      g.left.position.x = -DOCK_GATE / 2 - DOCK_GATE * g.open;
      g.right.position.x = DOCK_GATE / 2 + DOCK_GATE * g.open;
    }
  }

  // ---------- Flying your ship ----------

  // Into the ship: the chickens in the dock's fence get in with you (15 at most).
  boardShip() {
    const me = this.me;
    const ship = this.ship;
    if (me.flying || this.landing || this.leaving) return;
    if (me.driving) this.getOffAtv();
    if (me.holding && me.holding !== 'hen') this.dropItem(me.holding, me.x + 20, me.y + 20);
    let riders = 0;
    const board = (h) => {
      if (riders >= SHIP_SEATS) return;
      riders++;
      if (h.goal) h.goal.busy = null;
      if (h.chore?.crop) h.chore.crop.claimed = false;
      Object.assign(h, { inShip: true, carried: false, goal: null, doing: null, chore: null, via: null, leader: null, followMe: false, escaping: false });
      h.node.setEnabled(false);
      this.world.burst(h.x, h.y, { count: 5, color: '#fff3c0', size: [3, 7], dist: [10, 30], ms: 350, h: 20 });
    };
    if (me.carrying) {
      const h = me.carrying;
      me.carrying = null;
      board(h);
    }
    if (me.holding) this.hold(null);
    for (const h of this.hens) {
      if (!h.inShip && !h.inTrailer && h.node.isEnabled() && this.inDock(ship.dock, h.x, h.y)) board(h);
    }
    const left = this.hens.filter((h) => !h.inShip && h.node.isEnabled() && this.inDock(ship.dock, h.x, h.y)).length;
    me.flying = true;
    me.pendingHen = null;
    me.pendingChop = null;
    me.pendingGate = null;
    me.target = null;
    me.finger = null;
    me.h = 0;
    me.model.setEnabled(false);
    ship.from = ship.dock; // (where you come back to from space)
    ship.dock = null;
    sound.boom(0.25);
    this.world.animate(600, (t) => {
      ship.h = 26 + (FLY_H - 26) * t;
      this.placeShip();
    }, () => { ship.up = me.flying; });
    this.hint(`🚀 ${riders ? `${riders} chicken${riders > 1 ? 's' : ''} on board${left ? ` (${left} didn't fit: ${SHIP_SEATS} at most)` : ''}! ` : ''}Fly about, land on a 🛸 dock, or go to space.`, 4000);
    this.save();
  }

  // The dock under the ship, if any.
  dockUnderShip() {
    const me = this.me;
    return this.docks().find((d) => Math.hypot(d.x - me.x, d.y - me.y) < 70) || null;
  }

  // Down onto a dock: you and the chickens get out.
  landShip(dock) {
    const me = this.me;
    const ship = this.ship;
    if (!me.flying || this.landing) return;
    this.landing = true;
    ship.up = false;
    me.target = null;
    me.finger = null;
    const from = { x: ship.x, y: ship.y, h: ship.h };
    this.world.animate(700, (t) => {
      ship.x = from.x + (dock.x - from.x) * t;
      ship.y = from.y + (dock.y - from.y) * t;
      ship.h = from.h + (26 - from.h) * t;
      me.x = ship.x;
      me.y = ship.y;
      this.placeShip();
    }, () => {
      this.landing = false;
      me.flying = false;
      ship.dock = dock;
      me.x = dock.x - 55;
      me.y = dock.y + 40;
      me.h = 0;
      me.shipArmed = false;
      me.model.setEnabled(true);
      this.placeMe();
      const riders = this.hens.filter((h) => h.inShip);
      riders.forEach((h, n) => this.henOutOfShip(h, dock, n, riders.length));
      sound.boom(0.2);
      this.world.burst(dock.x, dock.y, { count: 16, color: '#7dffb0', size: [5, 10], dist: [30, 90], ms: 600, h: 20 });
      this.hint(riders.length ? `🛸 Landed! ${riders.length} chicken${riders.length > 1 ? 's' : ''} hopped out.` : '🛸 Landed!');
      this.save();
    });
  }

  // Out of the ship, into the dock's pen.
  henOutOfShip(h, dock, n, of) {
    const a = (n / Math.max(1, of)) * Math.PI * 2;
    h.inShip = false;
    h.x = dock.x + Math.cos(a) * 55;
    h.y = dock.y + Math.sin(a) * 55;
    h.hop = 30;
    h.node.setEnabled(true);
    this.wander(h);
    this.bubble(h, '🐔');
  }

  // 🚀 To space! (Five chickens can come; more than that and you can't go.)
  goToSpace() {
    const me = this.me;
    if (!me.flying || this.landing || this.leaving) return;
    const riders = this.hens.filter((h) => h.inShip);
    if (riders.length > SPACE_SEATS) {
      sound.bawk(0.2, 0.8);
      return this.hint(`🐔 Too many chickens to go to space! Only ${SPACE_SEATS} can come, and you have ${riders.length}. Land on a 🛸 dock and let some out.`, 4500);
    }
    this.leaving = true;
    this.ship.up = false;
    try {
      localStorage.setItem(PASSENGERS, JSON.stringify(riders.map((h) => this.henData(h))));
    } catch { /* no storage: they stay on the farm */ }
    for (const h of riders) this.removeHen(h);
    this.save();
    this.hint(riders.length ? `🚀 Off to space with ${riders.length} chicken${riders.length > 1 ? 's' : ''}!` : '🚀 Off to space!');
    sound.boom(0.3);
    const fromH = this.ship.h;
    this.world.animate(500, (t) => {
      this.ship.h = fromH + 400 * t * t;
      this.placeShip();
    });
    setTimeout(() => this.onBack(), 450);
  }

  // The chickens that went to space with you: back out of the ship.
  welcomeBack() {
    let riders = [];
    try {
      riders = JSON.parse(localStorage.getItem(PASSENGERS)) || [];
      localStorage.removeItem(PASSENGERS);
    } catch { /* none */ }
    if (!Array.isArray(riders) || !riders.length) return;
    const dock = this.ship.dock;
    const back = riders.slice(0, SPACE_SEATS);
    back.forEach((r, n) => {
      if (this.hens.length >= MAX_HENS) return;
      const h = this.addHen({
        color: Number.isFinite(r?.color) ? r.color : 0, xp: Number.isFinite(r?.xp) ? r.xp : 0,
        age: Number.isFinite(r?.age) ? clamp(r.age, 0, 1) : 1, soldier: !!r?.soldier, farmer: !!r?.farmer,
      }, dock.x, dock.y);
      this.henOutOfShip(h, dock, n, back.length);
    });
    this.hint('🐔 Your chickens are back home from space!');
    this.save();
  }

  // Flying: the ship goes where your finger is (over the trees too).
  flyShip(now, s) {
    const me = this.me;
    const ship = this.ship;
    if (this.landing) return;
    let goal = me.target;
    if (me.finger) goal = this.flyGoal(me.finger);
    const dx = goal ? goal.x - me.x : 0;
    const dy = goal ? goal.y - me.y : 0;
    const dist = Math.hypot(dx, dy);
    if (dist > 6) {
      const speed = Math.min(FLY_SPEED / Math.sqrt(this.zoom), dist * 5) * s; // (faster up high)
      me.heading = Math.atan2(dx, -dy);
      let nx = me.x + dx / dist * speed;
      let ny = me.y + dy / dist * speed;
      // (The mountains all round are too high: the ship stops at them.)
      const out = Math.hypot(nx - this.mid.x, ny - this.mid.y);
      if (out > FLY_R) {
        nx = this.mid.x + (nx - this.mid.x) * FLY_R / out;
        ny = this.mid.y + (ny - this.mid.y) * FLY_R / out;
        if (now > (this.mountainHintAt || 0)) {
          this.mountainHintAt = now + 4000;
          this.hint('⛰️ The mountains are too high to fly over! Go to 🚀 Space to leave.');
        }
      }
      me.x = nx;
      me.y = ny;
    } else if (!me.finger) {
      me.target = null;
    }
    ship.x = me.x;
    ship.y = me.y;
    let turn = me.heading - ship.heading;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    ship.heading += clamp(turn, -s * 6, s * 6);
    ship.bank = (ship.bank || 0) + (clamp(turn * 0.9, -0.6, 0.6) - (ship.bank || 0)) * Math.min(1, s * 5); // (leans into turns)
    if (ship.up) { // (up in the air: higher as you zoom out, bobbing a little)
      const want = Math.max(0, this.landAt(me.x, me.y).h) + FLY_H + (1 / this.zoom - 1) * 150 + Math.sin(now / 400) * 4; // (over the hills)
      ship.h += (want - ship.h) * Math.min(1, s * 6);
    }
    this.placeShip();
  }

  // What a new farm starts with: water, food, two nests and a hen house.
  starterThings() {
    const { W, H } = this.world;
    const { yard } = this;
    const at = (type, x, y, level) => ({ type, dx: x - W / 2, dy: y - H / 2, level });
    return [
      at('water', yard.right - 90, yard.top + 210, 1),
      at('food', W / 2 + 80, yard.top + 140, 1),
      at('nest', yard.left + 60, yard.top + 250),
      at('nest', yard.left + 60, yard.top + 340),
      at('house', yard.left + 90, yard.bottom - 110),
    ];
  }

  // ---------- The fence ----------

  // A fence section is one side of a dirt square: 'v' is the right side of
  // square i,j, 'h' its bottom side.
  edgeKey(i, j, i2, j2) {
    if (i2 === i + 1) return `v${i},${j}`;
    if (i2 === i - 1) return `v${i2},${j}`;
    if (j2 === j + 1) return `h${i},${j}`;
    return `h${i},${j2}`;
  }

  edgeSpot(e) {
    const [i, j] = e.slice(1).split(',').map(Number);
    return e[0] === 'v'
      ? { x: (i + 1) * TILE, y: (j + 0.5) * TILE, upright: true }
      : { x: (i + 0.5) * TILE, y: (j + 1) * TILE, upright: false };
  }

  // Every place a fence could go: between a dirt square and one that isn't
  // (the barn is a wall already).
  fenceEdges() {
    const edges = [];
    for (const k of [...this.dirt, ...this.barnTiles]) { // (round the barn too: it's inside the fence)
      const { i, j } = this.tileCenter(k);
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = this.tileKey(i + a, j + b);
        if (this.dirt.has(n) || this.barnTiles.has(n)) continue;
        edges.push(this.edgeKey(i, j, i + a, j + b));
      }
    }
    return edges;
  }

  makeFences(built, gates, open = []) {
    this.fences = new Map();
    const edges = new Set(this.fenceEdges());
    const gateEdges = new Set(gates);
    const openEdges = new Set(open);
    let back = 0;
    for (const e of built) {
      if (!edges.has(e)) {
        back++; // (not on the edge any more: its wood goes back in the barn)
        continue;
      }
      this.buildFence(e, { quiet: true, gate: gateEdges.has(e) });
      const fence = this.fences.get(e);
      if (fence.hinge && openEdges.has(e)) { // (left open last time: still open)
        fence.open = true;
        fence.hinge.rotation.y = Math.PI / 2;
      }
    }
    if (back) this.store.wood = Math.min(this.barnRoom(), this.store.wood + back);
  }

  buildFence(e, { quiet = false, gate = false } = {}) {
    const s = this.edgeSpot(e);
    const node = new BABYLON.TransformNode('fence', this.scene);
    node.parent = this.root;
    node.position.copyFrom(this.world.at(s.x, s.y, 0));
    if (s.upright) node.rotation.y = Math.PI / 2;
    for (const x of [-TILE / 2, TILE / 2]) {
      this.put(BABYLON.MeshBuilder.CreateBox('post', { width: 6, height: 32, depth: 6 }, this.scene), '#8a5a32', x, 16, 0, node);
    }
    let hinge = null;
    if (gate) {
      hinge = new BABYLON.TransformNode('gate-hinge', this.scene);
      hinge.parent = node;
      hinge.position.x = -TILE / 2 + 4;
      for (const x of [4, 15, 26, 37, 48]) {
        this.put(BABYLON.MeshBuilder.CreateBox('gate-board', { width: 8, height: 25, depth: 4 }, this.scene), '#d9b27a', x, 17, 0, hinge);
      }
      this.put(BABYLON.MeshBuilder.CreateBox('gate-latch', { width: 8, height: 4, depth: 5 }, this.scene), '#59423a', 48, 21, -3, hinge);
    }
    for (const y of [11, 24]) {
      this.put(BABYLON.MeshBuilder.CreateBox('rail', { width: gate ? TILE - 8 : TILE, height: 4, depth: 3 }, this.scene),
        '#a77a45', gate ? TILE / 2 - 4 : 0, y, 0, hinge || node);
    }
    this.fences.set(e, { node, hinge, x: s.x, y: s.y, open: false });
    if (!quiet) {
      node.scaling.y = 0.01;
      this.world.animate(300, (t) => { node.scaling.y = Math.max(0.01, t); });
      this.world.burst(s.x, s.y, { count: 8, color: '#d9b27a', size: [4, 9], dist: [20, 50], ms: 400, h: 20 });
      sound.drum(false, 0.4);
    }
  }

  removeFence(e) {
    this.fences.get(e)?.node.dispose(false, false);
    this.fences.delete(e);
  }

  buildGate(e) {
    const fence = this.fences.get(e);
    if (!fence || fence.hinge || Math.hypot(this.me.x - fence.x, this.me.y - fence.y) > GATE_REACH) return;
    this.removeFence(e);
    this.buildFence(e, { gate: true });
    this.hint('🚪 Tap the gate to open it, and tap it again to shut it. Don\'t forget, or the chickens get out!', 4000);
    this.save();
  }

  // Tap a gate: open it, or shut it (it stays how you leave it).
  toggleGate(e) {
    const fence = this.fences.get(e);
    if (!fence?.hinge) return;
    fence.open = !fence.open;
    sound.drum(false, 0.3);
    this.popText(fence.x, fence.y, fence.open ? '🚪 Open' : '🚪 Shut');
    this.save();
  }

  // The gate drawn under your finger, if any.
  gateTapped(p) {
    let best = null;
    for (const [e, fence] of this.fences) {
      if (!fence.hinge) continue;
      const at = this.world.toScreen(fence.x, fence.y, 16);
      const d = Math.hypot(at.x - p.x, at.y - p.y);
      if (d < 40 && (!best || d < best.d)) best = { e, d };
    }
    return best?.e || null;
  }

  // Tapped a gate: open or shut it (walking over first if it's far).
  goToGate(e) {
    const me = this.me;
    const fence = this.fences.get(e);
    me.pendingChop = null;
    me.pendingHen = null;
    me.finger = null;
    me.pointerId = null;
    if (Math.hypot(fence.x - me.x, fence.y - me.y) < GATE_REACH + 40) return this.toggleGate(e);
    const sides = this.gateSides(fence);
    const near = sides.sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
    me.target = { x: near.x, y: near.y };
    me.pendingGate = { e, until: performance.now() + 8000 };
  }

  // The two spots either side of a gate.
  gateSides(fence) {
    const v = fence.node.rotation.y !== 0;
    return [
      { x: fence.x - (v ? TILE * 0.6 : 0), y: fence.y - (v ? 0 : TILE * 0.6) },
      { x: fence.x + (v ? TILE * 0.6 : 0), y: fence.y + (v ? 0 : TILE * 0.6) },
    ];
  }

  updateGates(s) {
    for (const { hinge, open } of this.fences.values()) {
      if (!hinge) continue;
      const angle = open ? Math.PI / 2 : 0; // (it stays how you left it)
      hinge.rotation.y += clamp(angle - hinge.rotation.y, -8 * s, 8 * s);
    }
  }

  // Going from (x0, y0) to (x1, y1) crosses a built fence section (or the barn)?
  // (An open gate never does.)
  fenceBlocks(x0, y0, x1, y1) {
    const a = this.tileOf(x0, y0);
    const b = this.tileOf(x1, y1);
    if (a.i === b.i && a.j === b.j) return false;
    if (this.barnTiles.has(this.tileKey(b.i, b.j))) return true;
    const blocks = (e) => {
      const fence = this.fences.get(e);
      return !!fence && !(fence.hinge && fence.open);
    };
    if (a.i !== b.i && a.j !== b.j) { // (cutting across a corner: any fence round it stops you)
      return [this.edgeKey(a.i, a.j, b.i, a.j), this.edgeKey(a.i, a.j, a.i, b.j), this.edgeKey(b.i, a.j, b.i, b.j), this.edgeKey(a.i, b.j, b.i, b.j)]
        .some(blocks);
    }
    return blocks(this.edgeKey(a.i, a.j, b.i, b.j));
  }

  fenceCount() {
    return this.fences.size;
  }

  fenceTotal() {
    return this.fenceEdges().length;
  }

  // ---------- Things you build ----------

  build(type, x, y, { quiet = false } = {}) {
    const tool = TOOL[type];
    if (!tool?.r) return null;
    const node = new BABYLON.TransformNode(type, this.scene);
    node.parent = this.root;
    node.position.copyFrom(this.world.at(x, y, 0));
    const thing = { type, x, y, r: tool.r, node, busy: null, egg: null };
    this['make_' + type](node, thing);
    this.things.push(thing);
    if (!quiet) {
      // Pops up out of the ground.
      node.scaling.setAll(0.01);
      this.world.animate(320, (t) => node.scaling.setAll(Math.max(0.01, t < 0.7 ? t / 0.7 * 1.15 : 1.15 - (t - 0.7) / 0.3 * 0.15)));
      this.world.burst(x, y, { count: 10, color: '#fff3a0', size: [5, 10], dist: [30, 70], ms: 450, h: 20 });
      sound.drum(false, 0.35);
    }
    return thing;
  }

  make_house(node, thing) {
    const s = this.scene;
    this.put(BABYLON.MeshBuilder.CreateBox('house', { width: 80, height: 50, depth: 60 }, s), '#d8a24a', 0, 25, 0, node);
    const roof = BABYLON.MeshBuilder.CreateCylinder('house-roof', { diameter: 66, height: 92, tessellation: 3 }, s);
    this.put(roof, '#b8352b', 0, 62, 0, node);
    roof.rotation.set(0, 0, Math.PI / 2);
    this.put(BABYLON.MeshBuilder.CreateBox('house-door', { width: 22, height: 26, depth: 2 }, s), '#4a2e1c', 0, 13, -31, node);
    const ramp = BABYLON.MeshBuilder.CreateBox('house-ramp', { width: 18, height: 2, depth: 28 }, s);
    this.put(ramp, '#a77a45', 0, 5, -42, node);
    ramp.rotation.x = -0.35;
    thing.eggs = []; // (when each egg inside hatches)
  }

  make_school(node) {
    const s = this.scene;
    this.put(BABYLON.MeshBuilder.CreateBox('school', { width: 90, height: 56, depth: 60 }, s), '#f3ead7', 0, 28, 0, node);
    const roof = BABYLON.MeshBuilder.CreateCylinder('school-roof', { diameter: 70, height: 102, tessellation: 3 }, s);
    this.put(roof, '#3b6fd1', 0, 68, 0, node);
    roof.rotation.set(0, 0, Math.PI / 2);
    this.put(BABYLON.MeshBuilder.CreateBox('school-door', { width: 22, height: 30, depth: 2 }, s), '#3b6fd1', 0, 15, -31, node);
    for (const x of [-30, 30]) this.put(BABYLON.MeshBuilder.CreateBox('school-window', { width: 16, height: 14, depth: 2 }, s), '#8be5ff', x, 34, -31, node);
    this.put(BABYLON.MeshBuilder.CreateBox('bell-post', { width: 4, height: 24, depth: 4 }, s), '#8a5a32', 0, 98, 0, node);
    this.put(BABYLON.MeshBuilder.CreateSphere('bell', { diameter: 12, segments: 8 }, s), '#f0c64a', 0, 112, 0, node);
  }

  // The army base: a green hut with sandbags, a flag, and a target to shoot at.
  make_army(node) {
    const s = this.scene;
    const hut = BABYLON.MeshBuilder.CreateCylinder('army-hut', { diameter: 76, height: 90, tessellation: 20, arc: 0.5 }, s);
    this.put(hut, '#4b5d23', 0, 0, 0, node);
    hut.rotation.x = Math.PI / 2; // (a half-round hut lying down, the door at the front end)
    this.put(BABYLON.MeshBuilder.CreateBox('army-door', { width: 22, height: 28, depth: 2 }, s), '#2c3714', 0, 14, -45, node);
    for (let i = 0; i < 5; i++) {
      const bag = BABYLON.MeshBuilder.CreateSphere('sandbag', { diameter: 14, segments: 6 }, s);
      this.put(bag, '#c8b07a', -48 + i * 11, 5, -52, node).scaling.set(1, 0.55, 0.7);
    }
    this.put(BABYLON.MeshBuilder.CreateCylinder('flagpole', { diameter: 2.5, height: 90, tessellation: 6 }, s), '#d0d0d0', 46, 45, 10, node);
    this.put(BABYLON.MeshBuilder.CreateBox('flag', { width: 26, height: 16, depth: 1 }, s), '#3f7d3a', 59, 80, 10, node);
    const target = new BABYLON.TransformNode('target', s);
    target.parent = node;
    target.position.set(-52, 0, 20);
    this.put(BABYLON.MeshBuilder.CreateBox('target-leg', { width: 3, height: 26, depth: 3 }, s), '#8a5a32', 0, 13, 0, target);
    [[22, '#ffffff'], [15, '#e0322a'], [8, '#ffffff'], [3, '#e0322a']].forEach(([d, c], i) => {
      const ring = BABYLON.MeshBuilder.CreateCylinder('target-ring', { diameter: d, height: 1, tessellation: 20 }, s);
      this.put(ring, c, 0, 34, -2 - i * 0.6, target).rotation.x = Math.PI / 2;
    });
  }

  make_nest(node) {
    const s = this.scene;
    const ring = BABYLON.MeshBuilder.CreateTorus('nest', { diameter: 38, thickness: 14, tessellation: 18 }, s);
    this.put(ring, '#c79a4e', 0, 7, 0, node);
    this.put(BABYLON.MeshBuilder.CreateCylinder('nest-in', { diameter: 30, height: 4, tessellation: 16 }, s), '#9b7436', 0, 4, 0, node);
    for (let i = 0; i < 6; i++) {
      const straw = BABYLON.MeshBuilder.CreateBox('straw', { width: 18, height: 1.5, depth: 1.5 }, s);
      this.put(straw, '#e3c159', Math.cos(i) * 16, 13, Math.sin(i) * 16, node);
      straw.rotation.y = i * 1.1;
    }
  }

  make_food(node, thing) {
    const s = this.scene;
    this.put(BABYLON.MeshBuilder.CreateBox('trough', { width: 56, height: 12, depth: 26 }, s), '#8a5a32', 0, 6, 0, node);
    thing.fill = this.put(BABYLON.MeshBuilder.CreateBox('grain', { width: 50, height: 6, depth: 20 }, s), '#f0c64a', 0, 9, 0, node);
    thing.fillY = [3, 11];
    this.setLevel(thing, 0);
  }

  make_water(node, thing) {
    const s = this.scene;
    this.put(BABYLON.MeshBuilder.CreateCylinder('bowl', { diameter: 54, height: 12, tessellation: 22 }, s), '#8d96a8', 0, 6, 0, node);
    this.put(BABYLON.MeshBuilder.CreateCylinder('bowl-in', { diameter: 46, height: 1, tessellation: 22 }, s), '#5d6470', 0, 3, 0, node);
    thing.fill = BABYLON.MeshBuilder.CreateCylinder('water', { diameter: 46, height: 2, tessellation: 22 }, s);
    this.put(thing.fill, this.mat('#4fb3ff', '#1d5a86'), 0, 12, 0, node);
    thing.fillY = [3, 12];
    this.setLevel(thing, 0);
  }

  // How full a feeder or water bowl is (0 - 1). Empty: a ❗ over it.
  setLevel(thing, level) {
    if (!thing.fillY) return;
    thing.level = clamp(level, 0, 1);
    const [lo, hi] = thing.fillY;
    thing.fill.position.y = lo + (hi - lo) * thing.level;
    thing.fill.setEnabled(thing.level > 0.01);
  }

  make_flowers(node) {
    const s = this.scene;
    const colors = ['#ffd23f', '#ff6fa8', '#ff8a3d', '#b07cff', '#ffffff'];
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + Math.random() * 0.4;
      const d = i === 0 ? 0 : between(10, 24);
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      const h = between(16, 26);
      this.put(BABYLON.MeshBuilder.CreateCylinder('stem', { diameter: 2, height: h, tessellation: 4 }, s), '#3f8a2e', x, h / 2, z, node);
      this.put(BABYLON.MeshBuilder.CreateSphere('petals', { diameter: 11, segments: 6 }, s), pick(colors), x, h + 2, z, node).scaling.y = 0.5;
      this.put(BABYLON.MeshBuilder.CreateSphere('middle', { diameter: 4, segments: 4 }, s), '#6b4a1e', x, h + 4, z, node);
    }
  }

  remove(thing) {
    this.things.splice(this.things.indexOf(thing), 1);
    if (thing.egg) this.dropEgg(thing.egg);
    if (thing.eggs?.length) { // (eggs in a hen house go back in your basket)
      this.basket += thing.eggs.length;
      this.showStatus();
    }
    for (const hen of this.hens) {
      if (hen.goal === thing || hen.chore?.thing === thing) {
        hen.node.setEnabled(true);
        hen.chore = null;
        this.wander(hen);
      }
    }
    this.world.burst(thing.x, thing.y, { count: 8, color: '#d9c7a0', size: [5, 10], dist: [20, 60], ms: 400, h: 15 });
    thing.alert?.remove();
    const node = thing.node;
    this.world.animate(200, (t) => node.scaling.setAll(1 - t), () => node.dispose(false, false));
  }

  // Is there dirt under all of something this big, here?
  onDirt(x, y, r) {
    const k = r * 0.7;
    return [[0, 0], [k, k], [-k, k], [k, -k], [-k, -k]].every(([a, b]) => this.isDirt(x + a, y + b));
  }

  thingAt(x, y) {
    return this.things.find((t) => Math.hypot(t.x - x, t.y - y) < t.r + 12);
  }

  // ---------- Chickens ----------

  // saved: { color, xp, age, soldier, farmer } (age < 1: still a chick).
  addHen(saved = {}, x, y) {
    const node = makeHen(this.scene);
    node.parent = this.root;
    const h = {
      node,
      color: saved.color ?? this.hens.length % HEN_COLORS.length,
      level: 1, xp: saved.xp || 0, age: saved.age ?? 1,
      x: x ?? between(this.yard.left + 40, this.yard.right - 40),
      y: y ?? between(this.yard.top + 120, this.yard.bottom - 40),
      hunger: Math.random() * 0.5, thirst: Math.random() * 0.5, eggy: Math.random() * 0.5,
      goal: null, doing: null, until: 0, step: Math.random() * 10, hop: 0,
      restless: Math.random() * 0.5, runEvery: between(...RUN_SECS), shotAt: 0,
      gear: {},
    };
    h.parts = node.getChildMeshes().filter((m) => ['henBody', 'henTail', 'henHead'].includes(m.name)).map((m) => m.material);
    this.paintHen(h);
    this.levelUp(h, true);
    if (saved.soldier) this.makeSoldier(h, true);
    if (saved.farmer) this.makeFarmerOf(h, true);
    this.wander(h);
    this.hens.push(h);
    this.placeHen(h);
    h.tag = el('div', 'farm-tag');
    this.ui.append(h.tag);
    return h;
  }

  removeHen(h) {
    this.hens.splice(this.hens.indexOf(h), 1);
    if (h.goal) h.goal.busy = null;
    if (this.me?.carrying === h) this.dropHen();
    if (h.inTrailer) this.henOutOfTrailer(h);
    h.node.dispose();
    h.tag.remove();
    h.bubble?.remove();
    this.showStatus();
  }

  // What's remembered about a chicken.
  henData(h) {
    return {
      color: h.color, xp: h.xp, age: Math.round(h.age * 100) / 100,
      ...(h.soldier ? { soldier: true } : {}), ...(h.farmer ? { farmer: true } : {}),
    };
  }

  paintHen(h) {
    const color = h.age < 1 ? CHICK_COLOR : HEN_COLORS[h.color % HEN_COLORS.length];
    for (const m of new Set(h.parts)) m.diffuseColor = hex(color);
    h.node.scaling.setAll(h.age < 1 ? CHICK_SCALE + (HEN_SCALE - CHICK_SCALE) * h.age * 0.6 : HEN_SCALE);
  }

  // Their level comes from their XP; each level adds its gear.
  levelUp(h, quiet = false) {
    let level = 1;
    LEVEL_XP.forEach((xp, i) => { if (h.xp >= xp) level = i + 1; });
    const before = h.level;
    h.level = level;
    for (let l = 2; l <= level; l++) this.addGear(h, l);
    this.showHats(h);
    if (!quiet && level > before) {
      this.world.burst(h.x, h.y, { count: 22, color: '#ffe066', size: [6, 12], dist: [40, 120], ms: 800, h: 40 });
      sound.bawk(0.3, 1.3);
      this.hint(`⭐ Level ${level}! ${UPGRADES[level]}`, 3500);
      this.save();
    }
  }

  // One piece of a hen's gear (a mesh on the hen).
  gearPart(h, mesh, color, x, y, z) {
    mesh.material = typeof color === 'string' ? this.mat(color) : color;
    mesh.parent = h.node;
    mesh.position.set(x, y, z);
    return mesh;
  }

  addGear(h, level) {
    if (h.gear[level]) return;
    const s = this.scene;
    const add = (mesh, color, x, y, z) => this.gearPart(h, mesh, color, x, y, z);
    const parts = [];
    if (level === 2) {
      for (const x of [-3, 3]) {
        const lens = add(BABYLON.MeshBuilder.CreateTorus('glasses', { diameter: 4.2, thickness: 0.9, tessellation: 12 }, s), '#222222', x, 25.5, 10.6);
        lens.rotation.x = Math.PI / 2;
        parts.push(lens);
      }
      parts.push(add(BABYLON.MeshBuilder.CreateBox('glasses-bridge', { width: 2, height: 0.7, depth: 0.7 }, s), '#222222', 0, 25.6, 11));
    } else if (level === 3) {
      const board = add(BABYLON.MeshBuilder.CreateBox('cap', { width: 12, height: 1.4, depth: 12 }, s), '#1d1d2e', 0, 30.5, 6);
      board.rotation.y = Math.PI / 4;
      parts.push(board);
      parts.push(add(BABYLON.MeshBuilder.CreateCylinder('cap-base', { diameter: 7, height: 3, tessellation: 10 }, s), '#1d1d2e', 0, 29, 6));
      parts.push(add(BABYLON.MeshBuilder.CreateBox('tassel', { width: 0.8, height: 5, depth: 0.8 }, s), '#f0c64a', 5, 28.5, 6));
    } else if (level === 4) {
      parts.push(add(BABYLON.MeshBuilder.CreateBox('backpack', { width: 10, height: 9, depth: 5 }, s), '#e0322a', 0, 16, -9));
    } else if (level === 5) {
      parts.push(add(BABYLON.MeshBuilder.CreateBox('hen-jet', { width: 9, height: 10, depth: 4 }, s), '#8a8f9c', 0, 15, -12));
      const flame = BABYLON.MeshBuilder.CreateCylinder('hen-flame', { diameterTop: 4, diameterBottom: 0, height: 9, tessellation: 8 }, s);
      add(flame, glowMaterial(s, '#ff9a2e'), 0, 7, -12);
      h.flame = flame;
    }
    h.gear[level] = parts;
  }

  // Only one hat at a time: the army helmet or the straw hat cover the cap.
  showHats(h) {
    const covered = h.soldier || h.farmer;
    for (const m of h.gear[3] || []) m.setEnabled(!covered);
    for (const m of h.gear.helmet || []) m.setEnabled(!!h.soldier && !h.farmer);
    for (const m of h.gear[5] || []) m.setEnabled(!h.farmer); // (farmers don't wear a jetpack)
  }

  // Army trained: a green army helmet and a little gun. Never runs away.
  makeSoldier(h, quiet = false) {
    h.soldier = true;
    h.escaping = false;
    if (!h.gear.helmet) {
      const s = this.scene;
      const dome = BABYLON.MeshBuilder.CreateSphere('helmet', { diameter: 13, segments: 10, slice: 0.5 }, s);
      const brim = BABYLON.MeshBuilder.CreateCylinder('helmet-brim', { diameter: 15, height: 1, tessellation: 16 }, s);
      const strap = BABYLON.MeshBuilder.CreateBox('helmet-strap', { width: 11, height: 0.8, depth: 1 }, s);
      h.gear.helmet = [
        this.gearPart(h, dome, '#4b5d23', 0, 28, 5.5),
        this.gearPart(h, brim, '#3f4f1c', 0, 28, 5.5),
        this.gearPart(h, strap, '#2c3714', 0, 24, 9.5),
      ];
      const gun = BABYLON.MeshBuilder.CreateBox('hen-gun', { width: 2.4, height: 2.4, depth: 11 }, s);
      h.gear.gun = [this.gearPart(h, gun, '#2a2a2a', 7, 13, 6)];
    }
    this.showHats(h);
    if (!quiet) {
      this.world.burst(h.x, h.y, { count: 20, color: '#9bd45a', size: [6, 12], dist: [40, 110], ms: 700, h: 40 });
      sound.boom(0.25);
      this.bubble(h, '🎖️');
      this.hint('🎖️ A chicken joined the army! It won\'t run away now.', 3000);
      this.save();
    }
  }

  // Farmer: a straw hat. Fills the water bowls and feeders.
  makeFarmerOf(h, quiet = false) {
    h.farmer = true;
    h.escaping = false;
    const s = this.scene;
    const brim = BABYLON.MeshBuilder.CreateCylinder('straw-brim', { diameter: 22, height: 1.2, tessellation: 20 }, s);
    const crown = BABYLON.MeshBuilder.CreateCylinder('straw-crown', { diameterTop: 8, diameterBottom: 10, height: 6, tessellation: 14 }, s);
    const band = BABYLON.MeshBuilder.CreateCylinder('straw-band', { diameter: 10.2, height: 1.4, tessellation: 14 }, s);
    h.gear.straw = [
      this.gearPart(h, brim, '#e8c766', 0, 29.5, 5.5),
      this.gearPart(h, crown, '#e3c159', 0, 32.5, 5.5),
      this.gearPart(h, band, '#c0392b', 0, 30.8, 5.5),
    ];
    this.showHats(h);
    if (!quiet) {
      this.world.burst(h.x, h.y, { count: 20, color: '#f0c64a', size: [6, 12], dist: [40, 110], ms: 700, h: 40 });
      sound.bawk(0.3, 1.1);
      this.bubble(h, '👨‍🌾');
      this.hint('👨‍🌾 A new farmer! It fills the water and food for you.', 3000);
      this.save();
    }
  }

  barnRoom() {
    return BARN_ROOM * this.store.level;
  }

  // Where you put things in the barn: in front of its door.
  barnDoor() {
    return { x: this.barn.x, y: this.barn.y + this.barn.h / 2 + 22 };
  }

  // Put one log or hay in the barn (false: it's full of that).
  storeOne(kind) {
    if (this.store[kind] >= this.barnRoom()) return false;
    this.store[kind]++;
    return true;
  }

  canAfford(cost) {
    return KINDS.every((kind) => (cost[kind] || 0) <= this.store[kind]);
  }

  pay(cost, back = false) {
    const k = back ? 1 : -1;
    for (const kind of KINDS) this.store[kind] = clamp(this.store[kind] + k * (cost[kind] || 0), 0, this.barnRoom());
    this.showStatus();
  }

  // Room left in the barn for logs, hay or rocks, counting the ones already
  // on their way there (on the ground, in your hands, in the trailer).
  roomFor(kind) {
    const onTheWay = this.items.filter((it) => it.kind === kind).length
      + (this.me?.holding === kind ? 1 : 0)
      + (this.atv?.load.filter((k) => k === kind).length || 0);
    return this.barnRoom() - this.store[kind] - onTheWay;
  }

  noRoomLabel(kind) {
    return { label: `🏚️ Barn full of ${ICON[kind]}`, off: true, full: kind };
  }

  noRoomHint(kind) {
    this.hint(`🏚️ No room in the barn for more ${ICON[kind]}! Build with what's there, or ⬆️ upgrade the barn.`, 3500);
  }

  costText(cost) {
    return KINDS.map((kind) => (cost[kind] ? `${ICON[kind]}${cost[kind]}` : '')).filter(Boolean).join(' ') || 'free';
  }

  // Not enough in the barn: say what's missing.
  needHint(cost) {
    const need = [];
    if ((cost.wood || 0) > this.store.wood) need.push(`🪵 ${cost.wood} wood (barn has ${this.store.wood})`);
    if ((cost.hay || 0) > this.store.hay) need.push(`🌾 ${cost.hay} hay (barn has ${this.store.hay})`);
    if ((cost.rock || 0) > this.store.rock) need.push(`🪨 ${cost.rock} rocks (barn has ${this.store.rock})`);
    this.hint(`🏚️ Needs ${need.join(' and ')} in the barn! Bring it to the barn door.`, 3500);
  }

  // 🪚 Rocks from the barn upgrade your axe to a chainsaw.
  makeChainsaw() {
    if (this.me.chainsaw || this.store.rock < CHAINSAW_ROCKS) return;
    this.store.rock -= CHAINSAW_ROCKS;
    this.me.chainsaw = true;
    const door = this.barnDoor();
    this.world.burst(door.x, door.y, { count: 24, color: '#ff9a2e', size: [5, 12], dist: [40, 120], ms: 800, h: 40 });
    sound.boom(0.3);
    this.hint('🪚 Chainsaw! Trees and hay come down much quicker now.', 3500);
    this.showStatus();
    this.save();
  }

  // ⬆️ 5 farmer chickens move into the barn to run it: room for 10 more of everything.
  upgradeBarn() {
    if (this.store.level >= BARN_TOP) return;
    const farmers = this.hens.filter((h) => h.farmer && h.age >= 1);
    if (farmers.length < UPGRADE_FARMERS) return;
    const door = this.barnDoor();
    for (const h of farmers.slice(0, UPGRADE_FARMERS)) {
      this.world.burst(h.x, h.y, { count: 10, color: '#f0c64a', size: [5, 10], dist: [20, 60], ms: 500, h: 30 });
      this.removeHen(h);
    }
    this.store.level++;
    this.makeSilos();
    this.world.burst(door.x, door.y - 40, { count: 30, color: '#ffe066', size: [6, 14], dist: [50, 150], ms: 900, h: 60 });
    sound.boom(0.3);
    this.hint(`🏚️ Barn level ${this.store.level}! It holds ${this.barnRoom()} wood and ${this.barnRoom()} hay. (Your 5 farmers run it now.)`, 4000);
    this.showStatus();
    this.save();
  }

  // Tap the barn: how to make a farmer.
  tapBarn() {
    const farmers = this.hens.filter((h) => h.farmer).length;
    this.hint(`${farmers ? `👨‍🌾 ${farmers} farmer${farmers > 1 ? 's' : ''}! ` : ''}🎓 Carry a ⭐${FARMER_LEVEL} chicken to the barn door to make a farmer.`, 3200);
  }

  // A chicken you carry up to the barn door: a ⭐5 one becomes a farmer,
  // any other one just hops down.
  henToBarn(h) {
    const door = this.barnDoor();
    this.dropHen(door.x + between(-30, 30), door.y + 25);
    if (h.age >= 1 && h.level >= FARMER_LEVEL && !h.farmer) {
      this.makeFarmerOf(h);
    } else if (!h.farmer) {
      this.bubble(h, '😅');
      this.hint(`🐔 Only a ⭐${FARMER_LEVEL} chicken can be a farmer! (This one is ⭐${h.level}.) Take it to the 🏫 school.`, 3200);
    }
  }

  // ---------- Carrying chickens ----------

  // The chicken you tap: walk over and pick it up.
  goGetHen(h) {
    const me = this.me;
    if (me.holding) return this.hint(me.holding === 'hen' ? '🐔 You can carry one chicken at a time! Tap yourself to put it down.' : '🙌 Your hands are full!');
    me.pendingChop = null;
    me.finger = null;
    me.pointerId = null;
    me.pendingHen = { hen: h, until: performance.now() + 10000 };
  }

  // Chasing a chicken: picked it up yet?
  chaseHen(now) {
    const me = this.me;
    const { hen, until } = me.pendingHen;
    if (!this.hens.includes(hen) || hen.inTrailer || hen.escaping || !hen.node.isEnabled() || me.holding || me.driving || now > until) {
      me.pendingHen = null;
      me.target = null;
      return;
    }
    me.target = { x: hen.x, y: hen.y };
    if (Math.hypot(hen.x - me.x, hen.y - me.y) < HEN_REACH && me.h < 30) {
      me.pendingHen = null;
      me.target = null;
      this.pickUpHen(hen);
    }
  }

  pickUpHen(h) {
    const me = this.me;
    if (h.goal) h.goal.busy = null;
    if (h.chore?.crop) h.chore.crop.claimed = false;
    Object.assign(h, { goal: null, doing: null, chore: null, via: null, leader: null, followMe: false, fleeing: 0, carried: true });
    h.node.rotation.set(0, 0, 0);
    me.carrying = h;
    me.dropAt = this.dropPlace(); // (no dropping it straight back where you picked it up)
    this.hold('hen');
    this.bubble(h, '😮');
    sound.cluck(0.3, 1.4);
    this.hint(h.farmer
      ? '👨‍🌾 Got a farmer! Tap yourself to put it down.'
      : `🐔 Got a ⭐${h.level} chicken! Take it to the 🏫 school, the 🚜 trailer${h.level >= FARMER_LEVEL ? ', or the barn to be a farmer' : ''}. (Tap yourself to put it down.)`, 4000);
  }

  // Put the chicken down (outside the yard, it follows you home).
  dropHen(x, y) {
    const me = this.me;
    const h = me.carrying;
    me.carrying = null;
    if (me.holding === 'hen') this.hold(null);
    if (!h) return;
    h.carried = false;
    h.x = x ?? me.x + Math.sin(me.heading) * 30;
    h.y = y ?? me.y - Math.cos(me.heading) * 30;
    h.hop = 25;
    h.restless = 0;
    h.followMe = !this.inYard(h.x, h.y);
    this.wander(h);
  }

  // Which drop-off you're standing at, if any (the school, the trailer or the barn door).
  dropPlace() {
    const me = this.me;
    const school = this.things.find((t) => t.type === 'school' && Math.hypot(t.x - me.x, t.y - me.y) < t.r + TOUCH_REACH);
    if (school) return school;
    const t = this.atv.trailer;
    if (Math.hypot(t.x - me.x, t.y - me.y) < 60) return 'trailer';
    const door = this.barnDoor();
    if (Math.hypot(door.x - me.x, door.y - me.y) < DOOR_REACH) return 'barn';
    return null;
  }

  // Walking up to a drop-off with a chicken in your hands: in it goes.
  dropOff() {
    const me = this.me;
    const at = this.dropPlace();
    const arrived = at && at !== me.dropAt;
    me.dropAt = at;
    const h = me.carrying;
    if (!arrived || !h) return;
    if (at === 'barn') return this.henToBarn(h);
    if (at === 'trailer') {
      if (this.atv.load.length >= TRAILER_HOLD) return this.hint(`🚜 The trailer is full (${TRAILER_HOLD} at most)!`);
      me.carrying = null;
      this.hold(null);
      this.henIntoTrailer(h);
      this.popText(this.atv.trailer.x, this.atv.trailer.y, `🐔 ${this.atv.load.length}/${TRAILER_HOLD}`);
      this.hint('🚜 In the trailer! Tap the trailer to let the chickens out.');
      return;
    }
    this.henToSchool(h, at);
  }

  // In it goes for 10 seconds, and out it comes a star higher.
  henToSchool(h, school) {
    if (h.level >= 5) return this.hint('⭐ This chicken is as smart as can be!');
    const me = this.me;
    me.carrying = null;
    this.hold(null);
    h.carried = false;
    h.x = school.x;
    h.y = school.y;
    h.goal = school;
    h.doing = 'school';
    h.until = performance.now() + SCHOOL_MS;
    h.node.setEnabled(false);
    this.bubble(h, '📚');
    sound.cluck(0.2, 1.2);
    this.hint(`🏫 Off to school! Back in ${SCHOOL_MS / 1000} seconds as a ⭐${h.level + 1}.`);
  }

  // ---------- The trailer's chickens ----------

  henIntoTrailer(h) {
    const a = this.atv;
    a.load.push('hen');
    a.loadNodes.push(h);
    Object.assign(h, { inTrailer: true, carried: false, goal: null, doing: null, chore: null, via: null, leader: null, followMe: false, escaping: false });
    h.node.setEnabled(true);
    this.save();
  }

  henOutOfTrailer(h) {
    const a = this.atv;
    const n = a.loadNodes.indexOf(h);
    if (n >= 0) {
      a.load.splice(n, 1);
      a.loadNodes.splice(n, 1);
    }
    h.inTrailer = false;
    this.placeLoad();
  }

  // Everything in the trailer, in its place in the back.
  placeLoad() {
    const a = this.atv;
    a.loadNodes.forEach((node, n) => {
      if (a.load[n] === 'hen') return; // (chickens are put in place every frame)
      node.position.set(0, 20 + Math.floor(n / 3) * 10, -12 + (n % 3) * 12);
    });
  }

  // Riding in the trailer: sitting in the back.
  henInTrailer(h) {
    const t = this.atv.trailer;
    const n = this.atv.loadNodes.indexOf(h);
    const ox = (n % 2 ? 10 : -10);
    const oz = -14 + Math.floor(n / 2) * 14;
    h.x = t.x + Math.cos(t.heading) * ox - Math.sin(t.heading) * oz;
    h.y = t.y + Math.sin(t.heading) * ox + Math.cos(t.heading) * oz;
    h.hop = 18;
    h.node.position.copyFrom(this.world.at(h.x, h.y, h.hop));
    h.node.rotation.set(0, t.heading + Math.PI, 0);
  }

  // Tap the trailer: out they hop, and follow you home.
  letHensOut() {
    const hens = this.atv.loadNodes.filter((n, i) => this.atv.load[i] === 'hen');
    const t = this.atv.trailer;
    hens.forEach((h, n) => {
      this.henOutOfTrailer(h);
      const a = t.heading + Math.PI + (n - (hens.length - 1) / 2) * 0.6;
      h.x = t.x - Math.sin(a) * 50;
      h.y = t.y + Math.cos(a) * 50;
      h.hop = 35;
      h.followMe = !this.inYard(h.x, h.y);
      this.wander(h);
      this.bubble(h, h.followMe ? '🐔❤️' : '🐔');
    });
    sound.bawk(0.3, 1.3);
    this.save();
    this.hint(hens.some((h) => h.followMe) ? '🐔 Out they hop! They follow you until they\'re back on the yard.' : '🐔 Out they hop!');
  }

  // On the yard's dirt (inside the fence line)?
  inYard(x, y) {
    const { i, j } = this.tileOf(x, y);
    const k = this.tileKey(i, j);
    return this.dirt.has(k) || this.barnTiles.has(k);
  }

  // ---------- Leaders and running from you ----------

  // Every ⭐5 chicken (not farmers) leads up to 5 ⭐1/⭐2 chickens and chicks;
  // ones without a leader go and find one that has room.
  assignLeaders() {
    const leaders = this.hens.filter((h) => h.age >= 1 && h.level >= FARMER_LEVEL && !h.farmer && !h.carried && !h.inTrailer && !h.inShip && !h.escaping && !h.followMe);
    const count = new Map(leaders.map((l) => [l, 0]));
    const little = this.hens.filter((h) => this.isLittle(h) && !h.carried && !h.inTrailer && !h.inShip && !h.escaping && !h.followMe);
    for (const h of this.hens) if (h.leader && (!count.has(h.leader) || !little.includes(h))) h.leader = null;
    for (const h of little) if (h.leader) count.set(h.leader, count.get(h.leader) + 1);
    for (const h of little) {
      if (h.leader) continue;
      const leader = leaders.filter((l) => count.get(l) < FOLLOWERS)
        .sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y))[0];
      if (!leader) continue;
      h.leader = leader;
      count.set(leader, count.get(leader) + 1);
      h.restless = 0;
      this.bubble(h, '❤️');
      if (!h.goal && !h.doing && !h.chore) this.wander(h);
    }
  }

  // An open gate close by: out through it, and off to the woods.
  slipOut(h) {
    const fence = [...this.fences.values()].find((f) => f.hinge && f.open && Math.hypot(f.x - h.x, f.y - h.y) < 220);
    if (!fence || !this.inYard(h.x, h.y)) return;
    const sides = this.gateSides(fence);
    const inside = sides.find((p) => this.inYard(p.x, p.y)) || sides[0];
    const outside = inside === sides[0] ? sides[1] : sides[0];
    this.runAway(h);
    h.via = [inside, outside];
    h.target = { x: outside.x + (outside.x - inside.x) * 15, y: outside.y + (outside.y - inside.y) * 15 };
    this.bubble(h, '🚪💨');
  }

  // ⭐1 and ⭐2 chickens and chicks (not army or farmer ones).
  isLittle(h) {
    return h.level <= SCARED_LEVEL && !h.soldier && !h.farmer;
  }

  // You're close: run! (Away from you, but not far from their leader.)
  flee(h, now) {
    const me = this.me;
    if (h.goal) h.goal.busy = null;
    h.goal = null;
    h.doing = null;
    h.fleeing = now + 600;
    const away = Math.atan2(h.y - me.y, h.x - me.x);
    let best = null;
    for (const turn of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
      const a = away + turn;
      const x = h.x + Math.cos(a) * 110;
      const y = h.y + Math.sin(a) * 110;
      if (!this.clearPath(h.x, h.y, x, y)) continue;
      const far = h.leader ? Math.max(0, Math.hypot(h.leader.x - x, h.leader.y - y) - 140) : 0;
      const score = Math.abs(turn) * 40 + far;
      if (!best || score < best.score) best = { x, y, score };
    }
    h.target = best || { x: h.x, y: h.y }; // (cornered!)
    if (best && Math.random() < 0.3) this.bubble(h, '😱', 700);
  }

  // A chicken could run from (x0, y0) to (x1, y1) without hitting a fence or a building?
  clearPath(x0, y0, x1, y1) {
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 20);
    let px = x0;
    let py = y0;
    for (let n = 1; n <= steps; n++) {
      const x = x0 + (x1 - x0) * n / steps;
      const y = y0 + (y1 - y0) * n / steps;
      if (this.fenceBlocks(px, py, x, y) || this.dockBlocks(px, py, x, y) || !this.walkable(x, y)) return false;
      px = x;
      py = y;
    }
    return true;
  }

  // A farmer (or a chicken following you) blocked by a fence: go round by
  // the nearest open gate (false: none is open).
  viaGate(h, x, y) {
    const outside = !this.inYard(h.x, h.y);
    let best = null;
    for (const fence of this.fences.values()) {
      if (!fence.hinge || !fence.open) continue;
      const sides = this.gateSides(fence);
      const near = sides.find((p) => !this.inYard(p.x, p.y) === outside) || sides[0];
      const far = near === sides[0] ? sides[1] : sides[0];
      const d = Math.hypot(near.x - h.x, near.y - h.y) + Math.hypot(x - far.x, y - far.y);
      if (!best || d < best.d) best = { d, via: [near, far] };
    }
    if (!best) return false;
    h.via = best.via;
    return true;
  }

  wander(h) {
    if (h.goal?.busy === h) h.goal.busy = null;
    h.goal = null;
    h.doing = null;
    h.via = null;
    h.gateTries = 0;
    // In a dock's pen: about the pen.
    const dock = this.dockAt(h.x, h.y);
    if (dock) {
      h.target = { x: dock.x + between(-DOCK_HALF + 25, DOCK_HALF - 25), y: dock.y + between(-DOCK_HALF + 25, DOCK_HALF - 25) };
      return;
    }
    // Following a leader: somewhere near it (on the dirt).
    if (h.leader) {
      const a = Math.random() * Math.PI * 2;
      const r = between(25, 60);
      const x = h.leader.x + Math.cos(a) * r;
      const y = h.leader.y + Math.sin(a) * r;
      h.target = this.inYard(x, y) ? { x, y } : { x: h.leader.x, y: h.leader.y };
      return;
    }
    // Somewhere on the dirt (not up by the barn).
    const spots = [...this.dirt];
    for (let tries = 0; tries < 6; tries++) {
      const c = this.tileCenter(pick(spots));
      if (c.y < this.yard.top + 90 || this.docks().some((d) => this.inDock(d, c.x, c.y))) continue;
      h.target = { x: c.x + between(-20, 20), y: c.y + between(-20, 20) };
      return;
    }
    h.target = { x: between(this.yard.left + 30, this.yard.right - 30), y: between(this.yard.top + 110, this.yard.bottom - 30) };
  }

  // Run for the woods! (Through a gap in the fence, if there is one.)
  runAway(h) {
    if (h.goal) h.goal.busy = null;
    if (this.inYard(h.x, h.y)) {
      const a = Math.random() * Math.PI * 2;
      h.target = { x: h.x + Math.cos(a) * 900, y: h.y + Math.abs(Math.sin(a)) * 700 }; // (anywhere but up past the barn)
    } else { // (already out of the yard: straight on, away from it)
      const a = Math.atan2(h.y - (this.yard.top + this.yard.bottom) / 2, h.x - (this.yard.left + this.yard.right) / 2) + between(-0.5, 0.5);
      h.target = { x: h.x + Math.cos(a) * 900, y: h.y + Math.max(-0.2, Math.sin(a)) * 700 };
    }
    h.escaping = true;
    h.goal = null;
    h.doing = null;
    h.via = null;
    h.leader = null;
    h.restless = 0;
    this.bubble(h, '💨');
    sound.cluck(0.3, 1.5);
  }

  canRun(h, now) {
    return h.age >= 1 && this.isLittle(h) && !h.leader && !h.followMe && !h.carried && !h.inTrailer && !h.escaping && !h.chore
      && now - this.startedAt > RUN_GRACE_MS
      && this.hens.filter((o) => o.age >= 1).length > KEEP_HENS;
  }

  // Farmers: a water bowl or feeder getting low? Go and fill it.
  findChore(h) {
    const stuck = performance.now() < (h.noGateUntil || 0); // (no gate out to the stream just now)
    const low = this.things
      .filter((t) => (t.type === 'food' || (t.type === 'water' && !stuck)) && t.level < 0.5 && !this.hens.some((o) => o.chore?.thing === t))
      .filter((t) => t.type === 'water' || this.ripeCropNear(h.x, h.y, 1e9)) // (food needs ripe grain to cut)
      .sort((a, b) => a.level - b.level)[0];
    if (!low) return false;
    let from;
    let crop = null;
    if (low.type === 'water') {
      from = { x: (this.stream.left + this.stream.right) / 2, y: clamp(h.y, this.yard.top + 80, this.yard.bottom) };
    } else {
      crop = this.ripeCropNear(h.x, h.y, 1e9);
      crop.claimed = true;
      from = { x: crop.x, y: crop.y + 12 };
    }
    h.chore = { thing: low, phase: 'fetch', crop };
    h.target = from;
    h.goal = null;
    h.doing = null;
    h.via = null;
    h.gateTries = 0;
    this.bubble(h, low.type === 'water' ? '💧❓' : '🌾❓');
    return true;
  }

  doChore(h) {
    const c = h.chore;
    if (!this.things.includes(c.thing)) {
      if (c.crop) c.crop.claimed = false;
      h.chore = null;
      return this.wander(h);
    }
    if (c.phase === 'fetch') {
      if (c.crop) {
        if (!this.crops.has(c.crop.k) || !c.crop.ripe) { // (someone cut it first)
          c.crop.claimed = false;
          h.chore = null;
          return this.wander(h);
        }
        this.harvest(c.crop, true);
      }
      c.phase = 'deliver';
      h.target = { x: c.thing.x, y: c.thing.y + c.thing.r + 8 };
      this.bubble(h, c.thing.type === 'water' ? '🪣' : '🌾', 60000);
      sound.cluck(0.15, 1.2);
      return;
    }
    this.setLevel(c.thing, 1);
    this.world.burst(c.thing.x, c.thing.y, { count: 12, color: c.thing.type === 'water' ? '#8fd3ff' : '#f0c64a', size: [5, 10], dist: [20, 60], ms: 500, h: 20 });
    this.popText(c.thing.x, c.thing.y, '👨‍🌾 Full!');
    this.bubble(h, '😊');
    h.chore = null;
    this.save();
    this.wander(h);
  }

  // What a hen wants to do next.
  think(h, now) {
    if (h.farmer && this.findChore(h)) return;
    const free = (t) => !t.busy && (t.level == null || t.level > 0.01) && !(t.type === 'nest' && t.egg);
    const nearest = (type) => this.things.filter((t) => t.type === type && free(t))
      .sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y))[0];
    const grown = h.age >= 1;
    const fed = h.hunger < 0.9 && h.thirst < 0.9;
    const want = [
      [h.hunger > 0.6, 'food'],
      [h.thirst > 0.6, 'water'],
      [grown && fed && h.eggy > 0.8, 'nest'],
      [Math.random() < 0.15, 'flowers'],
      [Math.random() < 0.08, 'house'],
    ];
    for (const [yes, type] of want) {
      if (!yes) continue;
      const t = nearest(type);
      if (!t) continue;
      this.goTo(h, t);
      return;
    }
    // Hungry or thirsty with nothing to eat or drink: sad.
    if (h.hunger > 0.9 || h.thirst > 0.9) this.bubble(h, h.thirst > h.hunger ? '😢💧' : '😢🌾');
    this.wander(h);
    h.until = now + between(400, 2500); // (stand about a moment first)
    h.doing = 'idle';
  }

  goTo(h, t) {
    h.goal = t;
    h.doing = null;
    t.busy = h;
    const a = Math.random() * Math.PI * 2;
    const d = t.type === 'nest' ? 0 : t.r + 10;
    h.target = SOLID.has(t.type)
      ? { x: t.x, y: t.y + t.r - 10 }
      : { x: t.x + Math.cos(a) * d, y: t.y + Math.sin(a) * d * 0.7 };
  }

  // Got there: do the thing.
  arrive(h, now) {
    const t = h.goal;
    if (!t || !this.things.includes(t) || (t.level != null && t.level <= 0.01)) {
      if (t) t.busy = null;
      return this.think(h, now);
    }
    const say = { food: '🌾', water: '💧', nest: '🥚', flowers: '💛', house: '💤', school: '📚', army: '🎯' }[t.type];
    h.doing = t.type;
    h.until = now + { food: 2600, water: 2000, nest: 3200, flowers: 1800, house: 3500, school: 4000, army: TRAIN_MS }[t.type];
    this.bubble(h, say);
    if (SOLID.has(t.type)) h.node.setEnabled(false);
    if (t.type === 'flowers') this.world.burst(h.x, h.y, { count: 6, color: '#ff8fc0', size: [4, 8], dist: [20, 50], ms: 700, h: 40 });
    if (t.type === 'army') this.trainingShots(t, now);
    sound.cluck(0.12, 1.1);
  }

  // Pew pew: shots at the army base's target while a chicken trains.
  trainingShots(t) {
    const tx = t.x - 52;
    const ty = t.y - 20;
    for (let i = 0; i < 6; i++) {
      setTimeout(() => {
        if (!this.things.includes(t)) return;
        this.world.burst(tx, ty, { count: 4, color: '#ffd84d', size: [3, 6], dist: [5, 18], ms: 250, h: 34 });
        sound.drum(true, 0.18);
      }, 400 + i * 550);
    }
  }

  finish(h, now) {
    const t = h.goal;
    if (t) t.busy = null;
    const here = t && this.things.includes(t);
    if (h.doing === 'food' && here) {
      h.hunger = 0;
      this.setLevel(t, t.level - 1 / SIPS);
    }
    if (h.doing === 'water' && here) {
      h.thirst = 0;
      this.setLevel(t, t.level - 1 / SIPS);
    }
    if (SOLID.has(h.doing)) {
      h.node.setEnabled(true);
      h.y = (here ? t.y : h.y) + (here ? t.r : 0) + 8;
      if (h.doing === 'school') { // (a star higher)
        h.xp = Math.max(h.xp, LEVEL_XP[Math.min(h.level, LEVEL_XP.length - 1)]);
        this.bubble(h, '🎓');
        this.levelUp(h);
      }
      if (h.doing === 'army' && here) this.makeSoldier(h);
    }
    if (h.doing === 'nest' && here && !t.egg) {
      h.eggy = 0;
      this.layEgg(t, h);
      h.y += 30;
      sound.bawk(0.22);
    }
    this.think(h, now);
  }

  placeHen(h) {
    h.node.position.copyFrom(this.world.at(h.x, h.y, h.hop));
  }

  updateHen(h, now, s) {
    const lazy = h.level >= 4 ? 0.5 : 1;
    h.hunger += s * 0.014 * lazy;
    h.thirst += s * 0.017 * lazy;
    if (h.age < 1) {
      h.age = Math.min(1, h.age + s * 1000 / GROW_MS);
      if (Math.random() < s) this.paintHen(h);
      if (h.age >= 1) {
        this.paintHen(h);
        this.bubble(h, '🐔');
        this.hint('🐣 A chick grew up into a hen!');
        this.save();
      }
    } else {
      const flowers = this.things.filter((t) => t.type === 'flowers').length;
      h.eggy += s * (0.025 + 0.01 * Math.min(4, flowers)) * (h.level >= 2 ? 2 : 1);
    }
    const node = h.node;
    const me = this.me;
    // In your hands: held out in front of you.
    if (h.carried) {
      h.x = me.x + Math.sin(me.heading) * 14;
      h.y = me.y - Math.cos(me.heading) * 14;
      h.hop = me.h + 20;
      node.position.copyFrom(this.world.at(h.x, h.y, h.hop));
      node.rotation.set(0, me.heading, 0);
      if (h.flame) h.flame.setEnabled(false);
      return;
    }
    if (h.inShip) return; // (riding in your ship)
    if (h.inTrailer) {
      if (h.flame) h.flame.setEnabled(false);
      return this.henInTrailer(h);
    }
    // ⭐1 and ⭐2 chickens without a leader get restless...
    if (this.isLittle(h) && h.age >= 1 && !h.leader) h.restless += s / h.runEvery;
    if (h.restless >= 1 && !h.doing && !h.goal && this.canRun(h, now)) this.runAway(h);
    // ...and a gate left open is too good to miss!
    if ((!h.doing || h.doing === 'idle') && !h.goal && !h.escaping && now > (h.gateLookAt || 0)) {
      h.gateLookAt = now + 1000;
      if (Math.random() < 0.6 && this.canRun(h, now)) this.slipOut(h);
    }
    // Out of the yard: chickens follow you home, but a little one on its own runs for the woods.
    if (!h.followMe && !h.escaping && !h.farmer && !h.via && node.isEnabled() && !this.inYard(h.x, h.y)) {
      if (this.isLittle(h) && this.hens.filter((o) => o.age >= 1).length > KEEP_HENS) this.runAway(h);
      else h.followMe = true;
    }
    // ...and run from you when you come close.
    const toMe = Math.hypot(me.x - h.x, me.y - h.y);
    if (this.isLittle(h) && !h.followMe && !h.escaping && node.isEnabled() && toMe < FLEE_REACH && me.h < 60 && now > (h.fleeAgain || 0)) {
      h.fleeAgain = now + 350;
      this.flee(h, now);
    }
    // Jetpack hens hop about in the air (farmers don't wear one).
    const flying = h.level >= 5 && !h.doing && !h.farmer;
    h.hop += ((flying ? 40 + Math.sin(now / 400 + h.step) * 12 : 0) - h.hop) * Math.min(1, s * 3);
    if (h.flame) {
      h.flame.setEnabled(h.hop > 5);
      h.flame.scaling.y = 0.8 + Math.random() * 0.5;
    }
    // Soldiers practise: a shot now and then.
    if (h.soldier && !h.doing && node.isEnabled() && now - h.shotAt > 7000 && Math.random() < s * 0.3) {
      h.shotAt = now;
      const a = node.rotation.y;
      this.world.burst(h.x + Math.sin(a) * 40, h.y - Math.cos(a) * 40, { count: 3, color: '#ffd84d', size: [3, 6], dist: [4, 14], ms: 220, h: 18 });
      sound.drum(true, 0.12);
    }
    if (h.doing && h.doing !== 'idle') {
      // Busy: pecking, drinking, sitting.
      const peck = h.doing === 'food' || h.doing === 'water';
      node.rotation.x = peck ? Math.max(0, Math.sin(now / 110)) * 0.6 : 0;
      this.placeHen(h);
      node.position.y += h.doing === 'nest' ? 6 : 0;
      if (now > h.until) {
        node.rotation.x = 0;
        this.finish(h, now);
      }
      return;
    }
    if (h.doing === 'idle') {
      node.rotation.x = Math.sin(now / 300 + h.step) > 0.85 ? 0.4 : 0; // a quick peck at the ground
      this.placeHen(h);
      if (now > h.until) h.doing = null;
      return;
    }
    // Following you: keep up (and back on the yard, they're home).
    if (h.followMe) {
      if (this.inYard(h.x, h.y) && !h.via) {
        h.followMe = false;
        this.bubble(h, '🏡');
        this.think(h, now);
        return;
      }
      if (!h.via) h.target = toMe > 60 ? { x: me.x + (h.x - me.x) / toMe * 50, y: me.y + (h.y - me.y) / toMe * 50 } : { x: h.x, y: h.y };
    } else if (h.leader && !h.goal && !h.chore && now > (h.fleeing || 0)
      && Math.hypot(h.leader.x - h.target.x, h.leader.y - h.target.y) > 90) {
      this.wander(h); // (keep up with the leader)
    }
    const goal = h.via?.[0] || h.target;
    const dx = goal.x - h.x;
    const dy = goal.y - h.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) {
      if (h.via) {
        h.via.shift();
        if (!h.via.length) h.via = null;
        return;
      }
      if (h.followMe) return;
      if (h.escaping) return this.ranAway(h);
      if (h.chore) return this.doChore(h);
      if (h.goal) this.arrive(h, now);
      else this.think(h, now);
      return;
    }
    const behind = h.leader && Math.hypot(h.leader.x - h.x, h.leader.y - h.y) > 90;
    const base = h.escaping ? 135 : now < (h.fleeing || 0) ? FLEE_SPEED : h.followMe ? (toMe > 110 ? 170 : 110)
      : h.goal || h.chore || h.via || behind ? 95 : 55;
    const speed = base * (flying ? 1.6 : 1) * (h.age < 1 ? 0.8 : 1) * s;
    const nx = h.x + dx / d * Math.min(d, speed);
    const ny = h.y + dy / d * Math.min(d, speed);
    // The fence stops them (only an open gate lets them through: farmers, and
    // chickens following you, go round to one).
    const useGate = h.farmer || h.followMe;
    if (this.dockBlocks(h.x, h.y, nx, ny)) { // (the dock's metal fence: wait, or go somewhere else)
      if (h.escaping) h.escaping = false;
      if (h.followMe) return;
      this.wander(h);
      return;
    }
    if (this.fenceBlocks(h.x, h.y, nx, ny)) {
      if (h.escaping) {
        h.escaping = false;
        this.bubble(h, '😤');
      }
      if (useGate && !h.via && (h.gateTries || 0) < 3 && this.viaGate(h, h.target.x, h.target.y)) {
        h.gateTries = (h.gateTries || 0) + 1;
        return;
      }
      if (h.followMe) return; // (waits at the fence for you)
      if (h.chore) { // (no gate to get out: give up for now)
        if (h.chore.crop) h.chore.crop.claimed = false;
        h.chore = null;
        h.noGateUntil = now + 8000;
        this.bubble(h, '🚪❓', 2500);
        if (now > (this.gateHintAt || 0)) {
          this.gateHintAt = now + 20000;
          this.hint('👨‍🌾 Your farmer can\'t get out to the stream! ' + ([...this.fences.values()].some((f) => f.hinge) ? 'Open a 🚪 gate for it.' : 'Build a 🚪 gate in the fence.'), 3500);
        }
      }
      this.wander(h);
      return;
    }
    h.x = nx;
    h.y = ny;
    h.step += s * 14;
    node.rotation.y = Math.atan2(dx, -dy);
    node.rotation.z = flying ? 0 : Math.sin(h.step) * 0.15;
    node.rotation.x = 0;
    this.placeHen(h);
    if (!flying) node.position.y += Math.abs(Math.sin(h.step)) * 3;
  }

  // An escaping chicken made it to the woods: it's gone.
  ranAway(h) {
    this.removeHen(h);
    const open = [...this.fences.values()].some((f) => f.hinge && f.open);
    this.hint(open ? '🐔💨 A chicken ran away! 🚪 Shut the gate!'
      : this.fenceCount() < this.fenceTotal() ? '🐔💨 A chicken ran away! 🪓 Chop wood and build a 🪵 fence!'
        : '🐔💨 A chicken ran away!', 3500);
    sound.bawk(0.25, 0.8);
    this.save();
  }

  // A little picture over a hen's head (what it's doing).
  bubble(h, text, ms = 1600) {
    if (!h.bubble) {
      h.bubble = el('div', 'farm-bubble');
      this.ui.append(h.bubble);
    }
    h.bubble.textContent = text;
    h.bubbleUntil = performance.now() + ms;
  }

  drawHenLabels(now) {
    for (const h of this.hens) {
      const shown = h.node.isEnabled() && this.zoom > 0.6; // (too small to read from high up)
      const p = this.world.toScreen(h.x, h.y, h.hop + (h.age < 1 ? 35 : 72));
      if (h.bubble) {
        h.bubble.style.left = `${p.x}px`;
        h.bubble.style.top = `${p.y - 26}px`;
        h.bubble.style.opacity = shown && now < h.bubbleUntil ? '1' : '0';
      }
      const tag = h.age < 1 ? '🐣'
        : `${h.level > 1 ? `⭐${h.level}` : ''}${h.soldier ? '🎖️' : ''}${h.farmer ? '👨‍🌾' : ''}`;
      if (h.tag.textContent !== tag) h.tag.textContent = tag;
      h.tag.style.display = shown && tag ? '' : 'none';
      h.tag.style.left = `${p.x}px`;
      h.tag.style.top = `${p.y}px`;
    }
  }

  // ---------- Eggs ----------

  layEgg(nest, hen) {
    const gold = hen.level >= 5;
    const egg = BABYLON.MeshBuilder.CreateSphere('egg', { diameter: 14, segments: 10 }, this.scene);
    egg.material = gold ? this.mat('#ffd23f', '#7a5a00') : this.mat('#fff8ec', '#3a352c');
    egg.scaling.set(0.85, 1.15, 0.85);
    egg.parent = this.root;
    egg.position.copyFrom(this.world.at(nest.x, nest.y, 14));
    const e = { node: egg, nest, x: nest.x, y: nest.y, worth: gold ? 3 : 1 };
    nest.egg = e;
    this.eggs.push(e);
    this.world.burst(nest.x, nest.y, { count: 8, color: gold ? '#ffd23f' : '#fff3c0', size: [4, 8], dist: [20, 50], ms: 500, h: 25 });
    // Smart hens (level 3+) bring their eggs to your basket themselves.
    if (hen.level >= 3) setTimeout(() => { if (this.eggs.includes(e)) this.collectEgg(e, '🎓'); }, 900);
  }

  dropEgg(e) {
    this.eggs.splice(this.eggs.indexOf(e), 1);
    e.nest.egg = null;
    e.node.dispose();
  }

  collectEgg(e, by = '') {
    this.dropEgg(e);
    this.basket += e.worth;
    this.world.burst(e.x, e.y, { count: 12, color: e.worth > 1 ? '#ffd23f' : '#ffe680', size: [5, 10], dist: [30, 80], ms: 500, h: 25 });
    this.popText(e.x, e.y, `${by}+${e.worth} 🥚`);
    if (!by && this.basket === e.worth) this.hint('🥚 Walk up to the hen house door to drop off an egg.');
    sound.clap(0.3);
    this.showStatus();
    this.save();
  }

  // Room for chickens: 15 in each hen house.
  henRoom() {
    return HENS_PER_COOP * this.things.filter((t) => t.type === 'house').length;
  }

  // Put an egg from your basket in a hen house: a chick hatches after a while.
  eggIntoHouse(house) {
    if (this.basket <= 0 || house.eggs.length >= HOUSE_EGGS) return;
    const coming = this.things.reduce((n, t) => n + (t.eggs?.length || 0), 0);
    if (this.hens.length + coming >= Math.min(MAX_HENS, this.henRoom())) {
      return this.hint(`🏠 The hen houses are full (${HENS_PER_COOP} chickens each)! Build another hen house.`, 3500);
    }
    this.basket--;
    house.eggs.push(performance.now() + EGG_MS);
    sound.cluck(0.2, 1.4);
    this.world.burst(house.x, house.y, { count: 8, color: '#fff3c0', size: [4, 8], dist: [20, 50], ms: 450, h: 40 });
    this.hint('🥚 Warm in the hen house... a chick hatches soon!');
    this.showStatus();
    this.save();
  }

  updateHatching(now) {
    for (const t of this.things) {
      if (!t.eggs?.length) continue;
      const ready = t.eggs.filter((at) => at <= now);
      if (!ready.length) continue;
      t.eggs = t.eggs.filter((at) => at > now);
      for (let i = 0; i < ready.length; i++) {
        if (this.hens.length >= MAX_HENS) break;
        const chick = this.addHen({ age: 0, color: Math.floor(Math.random() * HEN_COLORS.length) }, t.x + (i - 0.5) * 20, t.y + t.r + 12);
        chick.target = { x: chick.x + between(-60, 60), y: chick.y + 60 }; // (out of the door)
        this.bubble(chick, '🐣');
      }
      this.world.burst(t.x, t.y + t.r, { count: 18, color: '#fff0a0', size: [6, 12], dist: [40, 110], ms: 700, h: 30 });
      sound.bawk(0.3, 1.5);
      this.hint('🐣 Peep! A chick came out of the hen house!');
      this.showStatus();
      this.save();
    }
  }

  // ---------- You ----------

  makePlayer() {
    const m = makePerson(this.scene, '#2ec4ff');
    m.parent = this.root;
    m.scaling.setAll(PERSON_SCALE);
    m.turret.setEnabled(false); // (no gun on the farm)
    const pail = this.makePail();
    pail.parent = m;
    pail.position.set(-12, 6, 4);
    pail.scaling.setAll(0.75);
    pail.setEnabled(false);
    const sack = this.makeSack('grain'); // (grain, on your shoulder)
    sack.parent = m;
    sack.position.set(6, 40, -2);
    sack.scaling.setAll(0.6);
    sack.rotation.z = -Math.PI / 2.4;
    sack.setEnabled(false);
    const pouch = this.makeSack('seed'); // (seeds, at your side)
    pouch.parent = m;
    pouch.position.set(9, 14, 4);
    pouch.scaling.setAll(0.4);
    pouch.setEnabled(false);
    const log = this.makeLog(); // (a log, held in front of you)
    log.parent = m;
    log.position.set(0, 30, 12);
    log.setEnabled(false);
    const heldRock = this.makeRockItem(); // (a rock, held in front of you)
    heldRock.parent = m;
    heldRock.position.set(0, 30, 12);
    heldRock.setEnabled(false);
    // An axe, out while you chop.
    const axe = new BABYLON.TransformNode('axe', this.scene);
    axe.parent = m.arms[1];
    axe.position.set(0, -17, 3);
    this.put(BABYLON.MeshBuilder.CreateBox('axe-handle', { width: 2, height: 2, depth: 16 }, this.scene), '#8a5a32', 0, 0, 6, axe);
    this.put(BABYLON.MeshBuilder.CreateBox('axe-head', { width: 2, height: 8, depth: 6 }, this.scene), '#b8bec9', 0, 3, 13, axe);
    axe.setEnabled(false);
    // The chainsaw (once you've made it), out while you cut.
    const saw = new BABYLON.TransformNode('chainsaw', this.scene);
    saw.parent = m.arms[1];
    saw.position.set(0, -17, 3);
    this.put(BABYLON.MeshBuilder.CreateBox('saw-body', { width: 6, height: 7, depth: 10 }, this.scene), '#ff7a1a', 0, 0, 4, saw);
    this.put(BABYLON.MeshBuilder.CreateBox('saw-handle', { width: 2, height: 2, depth: 8 }, this.scene), '#2a2a2a', 0, 5, 3, saw);
    this.put(BABYLON.MeshBuilder.CreateBox('saw-bar', { width: 1.6, height: 3.4, depth: 18 }, this.scene), '#c9cfd8', 0, -1, 17, saw);
    saw.setEnabled(false);
    // A pickaxe, out while you dig.
    const pickaxe = new BABYLON.TransformNode('pickaxe', this.scene);
    pickaxe.parent = m.arms[1];
    pickaxe.position.set(0, -17, 3);
    this.put(BABYLON.MeshBuilder.CreateBox('pick-handle', { width: 2, height: 2, depth: 17 }, this.scene), '#8a5a32', 0, 0, 6, pickaxe);
    const head = this.put(BABYLON.MeshBuilder.CreateBox('pick-head', { width: 2, height: 2.4, depth: 18 }, this.scene), '#8d96a8', 0, 0, 14, pickaxe);
    head.rotation.x = Math.PI / 2;
    pickaxe.setEnabled(false);
    this.me = {
      model: m, pail, sack, pouch, log, rock: heldRock, axe, saw, pick: pickaxe, chainsaw: false, water: 0, waterSource: null, seeds: 0, holding: null, driving: false, dig: null,
      x: this.ship.x - 55, y: this.ship.y + 40, h: 0, vh: 0, fuel: 1, flying: false,
      heading: Math.PI, step: 0, moving: false, finger: null, target: null, jetBtn: false, twoFinger: null,
      shipArmed: false, chop: null, fenceHintAt: 0, coop: null,
    };
    this.placeMe();
  }

  walkable(x, y) {
    const b = this.barn;
    if (Math.abs(x - b.x) < b.w / 2 + 14 && y > b.y - b.h / 2 - 14 && y < b.y + b.h / 2 + 14) return false;
    return !this.things.some((t) => SOLID.has(t.type) && Math.hypot(t.x - x, t.y - y) < t.r);
  }

  // A standing tree on that spot's square? (The forest is too thick to go into.)
  inForest(x, y) {
    const { i, j } = this.tileOf(x, y);
    const k = this.tileKey(i, j);
    const tree = this.treeAt.get(k);
    const rock = this.rockAt.get(k);
    return (!!tree && !tree.down) || (!!rock && !rock.down); // (rocks are in the way too)
  }

  canStep(x0, y0, x1, y1) {
    if (this.inForest(x1, y1) && !this.inForest(x0, y0)) return false; // (not even on the jetpack: the trees are too tall)
    if (this.me.driving) { // (the mower fits through an open gate, but not over a fence)
      return this.walkable(x1, y1) && !this.fenceBlocks(x0, y0, x1, y1) && !this.dockBlocks(x0, y0, x1, y1);
    }
    if (this.me.h > OVER_FENCE) return true; // (flying over fences and buildings)
    return this.walkable(x1, y1) && !this.fenceBlocks(x0, y0, x1, y1) && !this.dockBlocks(x0, y0, x1, y1);
  }

  updateMe(now, s) {
    const me = this.me;
    if (me.flying) return this.flyShip(now, s);
    const jet = (me.jetBtn || me.twoFinger != null) && !me.driving;
    if (jet && me.fuel > 0 && !me.chop && !me.dig) {
      me.vh = JET_UP;
      me.fuel = Math.max(0, me.fuel - s / JET_FUEL_SECS);
    } else {
      me.vh = -JET_FALL;
    }
    me.h = clamp(me.h + me.vh * s, 0, JET_TOP);
    if (me.h === 0) me.fuel = Math.min(1, me.fuel + JET_REFILL * s);
    if (me.chop) return this.chopping(now);
    if (me.dig) return this.digging(now);
    if (me.pendingChop && this.chopWhenThere(now)) return;
    if (me.pendingHen && !me.finger) this.chaseHen(now);
    if (me.pendingGate) {
      const fence = this.fences.get(me.pendingGate.e);
      if (!fence || now > me.pendingGate.until || me.finger) me.pendingGate = null;
      else if (Math.hypot(fence.x - me.x, fence.y - me.y) < GATE_REACH + 40) {
        const { e } = me.pendingGate;
        me.pendingGate = null;
        me.target = null;
        this.toggleGate(e);
      }
    }
    if (me.pendingUnload && !me.driving && Math.hypot(this.atv.trailer.x - me.x, this.atv.trailer.y - me.y) < 90) {
      me.pendingUnload = false;
      me.target = null;
      if (this.atv.load.includes('hen')) this.letHensOut();
    }
    if (me.pendingMount && !me.driving && Math.hypot(this.atv.x - me.x, this.atv.y - me.y) < 60) {
      me.pendingMount = false;
      this.getOnAtv();
    }
    let goal = me.target;
    if (me.finger) goal = this.world.toBoard(me.finger.x, me.finger.y);
    const dx = goal ? goal.x - me.x : 0;
    const dy = goal ? goal.y - me.y : 0;
    const dist = Math.hypot(dx, dy);
    me.moving = dist > 6;
    if (me.moving) {
      const speed = Math.min((me.driving ? ATV_SPEED : me.h > 0 ? JET_SPEED : WALK_SPEED * (me.water > 0 || me.holding === 'wood' || me.holding === 'rock' ? 0.85 : 1)), dist * 5) * s;
      me.heading = Math.atan2(dx, -dy);
      const { bounds } = this;
      const nx = clamp(me.x + dx / dist * speed, bounds.left, bounds.right);
      const ny = clamp(me.y + dy / dist * speed, bounds.top, bounds.bottom);
      if (this.canStep(me.x, me.y, nx, ny)) {
        me.x = nx;
        me.y = ny;
      } else if (this.canStep(me.x, me.y, nx, me.y)) {
        me.x = nx;
      } else if (this.canStep(me.x, me.y, me.x, ny)) {
        me.y = ny;
      }
      if (this.inForest(nx, ny) && !this.inForest(me.x, me.y) && !me.pendingChop && now > me.fenceHintAt) {
        me.fenceHintAt = now + 5000;
        this.hint('🌲 The forest is too thick! 🪓 Chop the trees to get through.');
      } else if (this.fenceBlocks(me.x, me.y, nx, ny) && me.h <= OVER_FENCE && now > me.fenceHintAt) {
        me.fenceHintAt = now + 5000;
        const gate = [...this.fences.values()].some((f) => f.hinge && Math.hypot(f.x - me.x, f.y - me.y) < GATE_REACH + 20);
        this.hint(gate ? '🚪 The gate is shut! Tap it to open it.' : '🪵 Build a gate here or hold 🚀 Jetpack to hop over.');
      }
      me.step += s * (me.h > 0 ? 4 : 12);
    } else if (!me.finger) {
      me.target = null;
    }
    this.placeMe();
    if (me.driving) this.driveAtv();
    else if (me.h < 20) this.touchThings();
    else me.coop = null;
  }

  // ---------- Grain ----------

  // The square under you, if you could plant seeds there.
  plantSpot() {
    const me = this.me;
    const { i, j } = this.tileOf(me.x, me.y);
    const k = this.tileKey(i, j);
    if (!this.dirt.has(k) || this.crops.has(k) || this.rockAt.has(k)) return null;
    const c = this.tileCenter(k);
    if (this.things.some((t) => Math.hypot(t.x - c.x, t.y - c.y) < t.r + 20)) return null;
    if (Math.hypot(c.x - this.sacks.x, c.y - this.sacks.y) < 50) return null;
    return { k, ...c };
  }

  plant(k, ageMs = null) {
    const { x, y } = this.tileCenter(k);
    const node = new BABYLON.TransformNode('crop', this.scene);
    node.parent = this.root;
    node.position.copyFrom(this.world.at(x, y, 0));
    // Darker, tilled soil under it.
    if (!this.soilBase) {
      this.soilBase = BABYLON.MeshBuilder.CreateGround('soil', { width: TILE - 6, height: TILE - 6 }, this.scene);
      this.soilBase.material = this.mat('#9b7436');
      this.soilBase.parent = this.root;
      this.soilBase.position.set(0, -5000, 0);
    }
    const soil = this.soilBase.createInstance('soil');
    soil.parent = node;
    soil.position.set(0, 1, 0);
    const wateredAt = ageMs === null ? null : performance.now() - ageMs;
    const crop = { k, x, y, node, wateredAt, ripe: false, stalks: [] };
    this.crops.set(k, crop);
    if (wateredAt !== null) this.growStalks(crop, false);
    return crop;
  }

  cropAt(x, y) {
    const { i, j } = this.tileOf(x, y);
    return this.crops.get(this.tileKey(i, j));
  }

  // Nine little clumps across the square: green while it grows, gold when it's ripe.
  growStalks(crop, ripe) {
    for (const s of crop.stalks) s.dispose();
    crop.stalks = [];
    crop.ripe = ripe;
    if (!this.stalkBase) {
      this.stalkBase = {};
      for (const [name, color] of [['green', '#5fae3e'], ['gold', '#e8b838']]) {
        const base = BABYLON.MeshBuilder.CreateCylinder(`stalk-${name}`, { diameterTop: 0, diameterBottom: 11, height: 1, tessellation: 6 }, this.scene);
        base.material = this.mat(color);
        base.parent = this.root;
        base.position.set(0, -5000, 0); // (out of sight: only its copies show)
        this.stalkBase[name] = base;
      }
    }
    const base = this.stalkBase[ripe ? 'gold' : 'green'];
    for (let a = 0; a < 4; a++) {
      for (let b = 0; b < 4; b++) {
        const s = base.createInstance('stalk');
        s.parent = crop.node;
        s.position.set((a - 1.5) * 13 + (b % 2) * 3, 0, (b - 1.5) * 13);
        crop.stalks.push(s);
      }
    }
  }

  updateCrops(now) {
    for (const crop of this.crops.values()) {
      if (crop.wateredAt === null) continue;
      const t = clamp((now - crop.wateredAt) / GROW_GRAIN_MS, 0, 1);
      if (t >= 1 && !crop.ripe) {
        this.growStalks(crop, true);
        this.world.burst(crop.x, crop.y, { count: 6, color: '#ffe066', size: [3, 6], dist: [10, 30], ms: 400, h: 20 });
      }
      const h = crop.ripe ? 30 + Math.sin(now / 500 + crop.x) * 1.5 : 4 + 22 * t;
      for (const s of crop.stalks) {
        s.scaling.y = h;
        s.position.y = h / 2;
      }
    }
  }

  ripeCropNear(x, y, reach) {
    let best = null;
    for (const c of this.crops.values()) {
      const d = Math.hypot(c.x - x, c.y - y);
      if (c.ripe && !c.claimed && d < reach && (!best || d < best.d)) best = { crop: c, d };
    }
    return best?.crop;
  }

  // Cut ripe grain: the square is plain dirt again (or, cut by a farmer, planted again).
  harvest(crop, replant = false) {
    this.world.burst(crop.x, crop.y, { count: 14, color: '#f0c64a', size: [4, 9], dist: [20, 60], ms: 450, h: 15 });
    crop.claimed = false;
    if (replant) {
      crop.wateredAt = null;
      crop.ripe = false;
      for (const stalk of crop.stalks) stalk.dispose();
      crop.stalks = [];
    } else {
      crop.node.dispose();
      this.crops.delete(crop.k);
    }
    this.save();
  }

  // The tree you tapped: the one drawn under your finger on the screen (in
  // thick forest the tops of the front trees cover the ones behind, so the
  // front one wins).
  // (All the trees under your finger, front first.)
  treeTapped(q, p) {
    const under = [];
    for (const t of this.trees) {
      if (t.down || Math.abs(t.x - q.x) > 140 || t.y - q.y < -80 || t.y - q.y > 260) continue;
      const base = this.world.toScreen(t.x, t.y, 0);
      const top = this.world.toScreen(t.x, t.y, t.size * 0.95);
      if (p.y < top.y - 6 || p.y > base.y + 12) continue;
      // (The tree leans on the screen with the camera: follow it up from the trunk.)
      const k = clamp((base.y - p.y) / Math.max(1, base.y - top.y), 0, 1);
      const middle = base.x + (top.x - base.x) * k;
      if (Math.abs(p.x - middle) > Math.max(22, (base.y - top.y) * 0.4)) continue;
      under.push({ t, y: base.y });
    }
    return under.length ? under.sort((a, b) => b.y - a.y).map((u) => u.t) : null;
  }

  // Walk to the open square next to the tree that's closest to you, then chop.
  goChop(trees) {
    const me = this.me;
    const kind = [].concat(trees)[0]?.isRock ? 'rock' : 'wood';
    if (this.roomFor(kind) <= 0) return this.noRoomHint(kind);
    const open = this.reachable();
    for (const tree of [].concat(trees)) {
      const { i, j } = this.tileOf(tree.x, tree.y);
      let best = null;
      for (let a = -1; a <= 1; a++) {
        for (let b = -1; b <= 1; b++) {
          if (!a && !b) continue;
          const k = this.tileKey(i + a, j + b);
          if (!open.has(k)) continue;
          const c = this.tileCenter(k);
          const d = Math.hypot(c.x - me.x, c.y - me.y);
          if (!best || d < best.d) best = { ...c, d };
        }
      }
      if (!best) continue;
      me.finger = null;
      me.pointerId = null;
      me.target = { x: best.x + (tree.x - best.x) * 0.35, y: best.y + (tree.y - best.y) * 0.35 };
      me.pendingChop = { tree, until: performance.now() + 8000 };
      return;
    }
    this.hint('🌲 Too deep in the forest! 🪓 Chop the trees in front first.');
  }

  // The squares you can walk to from where you are (not through the forest
  // or the barn).
  reachable() {
    const { bounds } = this;
    const start = this.tileOf(this.me.x, this.me.y);
    const seen = new Set([this.tileKey(start.i, start.j)]);
    const queue = [[start.i, start.j]];
    while (queue.length && seen.size < 5000) {
      const [i, j] = queue.shift();
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = this.tileKey(i + a, j + b);
        if (seen.has(k)) continue;
        const c = this.tileCenter(k);
        if (c.x < bounds.left - TILE || c.x > bounds.right + TILE || c.y < bounds.top - TILE || c.y > bounds.bottom + TILE) continue;
        if (this.inForest(c.x, c.y) || this.barnTiles.has(k)) continue;
        seen.add(k);
        queue.push([i + a, j + b]);
      }
    }
    return seen;
  }

  // On the way to chop a tree: there yet? (true: chopping now)
  chopWhenThere(now) {
    const me = this.me;
    const { tree, until } = me.pendingChop;
    if (tree.down) {
      me.pendingChop = null;
      return false;
    }
    const close = Math.hypot(tree.x - me.x, tree.y - me.y) < CHOP_REACH;
    const arrived = !me.target || Math.hypot(me.target.x - me.x, me.target.y - me.y) < 10;
    if (close && arrived && me.h === 0) {
      me.pendingChop = null;
      this.startChop(tree);
      return true;
    }
    if (now > until) {
      me.pendingChop = null;
      this.hint("🌲 Can't get to that tree! Chop the ones in the way first.");
    }
    return false;
  }

  // ---------- Logs and hay on the ground ----------

  makeLog() {
    const node = new BABYLON.TransformNode('log', this.scene);
    const log = BABYLON.MeshBuilder.CreateCylinder('log', { diameter: 11, height: 34, tessellation: 10 }, this.scene);
    this.put(log, '#8a5a32', 0, 0, 0, node).rotation.z = Math.PI / 2;
    for (const x of [-17.2, 17.2]) {
      const end = BABYLON.MeshBuilder.CreateCylinder('log-end', { diameter: 9, height: 0.6, tessellation: 10 }, this.scene);
      this.put(end, '#d9b27a', x, 0, 0, node).rotation.z = Math.PI / 2;
    }
    return node;
  }

  makeRockItem() {
    const rock = BABYLON.MeshBuilder.CreatePolyhedron('rock-item', { type: 2, size: 7 }, this.scene);
    rock.material = this.mat('#8d939c');
    rock.convertToFlatShadedMesh();
    rock.scaling.y = 0.8;
    return rock;
  }

  makeItem(kind) {
    return kind === 'wood' ? this.makeLog() : kind === 'rock' ? this.makeRockItem() : this.makeSack('grain');
  }

  dropItem(kind, x, y, { quiet = false } = {}) {
    const node = this.makeItem(kind);
    node.parent = this.root;
    node.position.copyFrom(this.world.at(x, y, kind === 'hay' ? 0 : 6));
    node.rotation.y = Math.random() * Math.PI;
    if (kind === 'hay') node.scaling.setAll(0.7);
    const item = { kind, x, y, node };
    this.items.push(item);
    if (!quiet) this.world.burst(x, y, { count: 6, color: kind === 'wood' ? '#c79a5e' : kind === 'rock' ? '#9aa0aa' : '#f0c64a', size: [3, 7], dist: [10, 30], ms: 350, h: 10 });
    return item;
  }

  takeItem(item) {
    this.items.splice(this.items.indexOf(item), 1);
    item.node.dispose(false, false);
  }

  // In your hands: one log or one bundle of hay (null: nothing).
  hold(kind) {
    this.me.holding = kind;
    this.showCarrying();
  }

  // ---------- The ATV and its trailer ----------

  makeAtv(saved) {
    const s = this.scene;
    // A riding lawnmower: green, with a yellow seat, a steering wheel, and the
    // cutting deck underneath (it cuts ripe grain you drive over).
    const body = new BABYLON.TransformNode('mower', s);
    body.parent = this.root;
    body.scaling.setAll(1.5);
    this.put(BABYLON.MeshBuilder.CreateBox('mower-body', { width: 26, height: 10, depth: 44 }, s), '#3f8f3a', 0, 16, 0, body);
    this.put(BABYLON.MeshBuilder.CreateBox('mower-hood', { width: 24, height: 9, depth: 16 }, s), '#3f8f3a', 0, 23, 13, body);
    this.put(BABYLON.MeshBuilder.CreateBox('mower-grille', { width: 18, height: 6, depth: 1 }, s), '#2a2a2a', 0, 22, 21.5, body);
    this.put(BABYLON.MeshBuilder.CreateBox('mower-seat', { width: 18, height: 5, depth: 14 }, s), '#f2c12e', 0, 24, -10, body);
    this.put(BABYLON.MeshBuilder.CreateBox('mower-back', { width: 18, height: 12, depth: 3 }, s), '#f2c12e', 0, 30, -17, body);
    this.put(BABYLON.MeshBuilder.CreateCylinder('mower-column', { diameter: 2, height: 14, tessellation: 6 }, s), '#2a2a2a', 0, 31, 6, body).rotation.x = -0.4;
    this.put(BABYLON.MeshBuilder.CreateTorus('mower-wheel', { diameter: 11, thickness: 1.6, tessellation: 16 }, s), '#2a2a2a', 0, 37, 3, body).rotation.x = -0.5;
    const deck = this.put(BABYLON.MeshBuilder.CreateCylinder('mower-deck', { diameter: 40, height: 4, tessellation: 18 }, s), '#5d6470', 0, 6, 4, body);
    deck.scaling.x = 1.15;
    for (const [x, z, d] of [[-17, -14, 20], [17, -14, 20], [-14, 16, 13], [14, 16, 13]]) {
      const wheel = BABYLON.MeshBuilder.CreateCylinder('mower-tyre', { diameter: d, height: 7, tessellation: 14 }, s);
      this.put(wheel, '#1d1d1d', x, d / 2, z, body).rotation.z = Math.PI / 2;
    }
    this.put(BABYLON.MeshBuilder.CreateBox('mower-hitch', { width: 3, height: 3, depth: 16 }, s), '#3a3a3a', 0, 10, -28, body);
    const trailer = new BABYLON.TransformNode('trailer', s);
    trailer.parent = this.root;
    trailer.scaling.setAll(1.4);
    this.put(BABYLON.MeshBuilder.CreateBox('trailer-bed', { width: 34, height: 4, depth: 40 }, s), '#8a5a32', 0, 13, 0, trailer);
    for (const [w, d, x, z] of [[2, 40, -16, 0], [2, 40, 16, 0], [34, 2, 0, 19], [34, 2, 0, -19]]) {
      this.put(BABYLON.MeshBuilder.CreateBox('trailer-side', { width: w, height: 10, depth: d }, s), '#a77a45', x, 20, z, trailer);
    }
    for (const x of [-20, 20]) {
      const wheel = BABYLON.MeshBuilder.CreateCylinder('trailer-wheel', { diameter: 16, height: 6, tessellation: 14 }, s);
      this.put(wheel, '#1d1d1d', x, 8, 0, trailer).rotation.z = Math.PI / 2;
    }
    const home = { x: this.barn.x + this.barn.w / 2 + 70, y: this.yard.top + 110 };
    const x = Number.isFinite(saved?.x) ? saved.x : home.x;
    const y = Number.isFinite(saved?.y) ? saved.y : home.y;
    const heading = Number.isFinite(saved?.heading) ? saved.heading : Math.PI;
    this.atv = { node: body, trailer: { node: trailer, x: x - Math.sin(heading) * 78, y: y + Math.cos(heading) * 78, heading }, x, y, heading, load: [], loadNodes: [] };
    for (const kind of (saved?.load || []).slice(0, TRAILER_HOLD)) this.loadTrailer(kind);
    this.placeAtv();
  }

  // Something in the trailer (it shows, stacked in the back).
  loadTrailer(kind) {
    const a = this.atv;
    a.load.push(kind);
    const node = this.makeItem(kind);
    node.parent = a.trailer.node;
    const n = a.load.length - 1;
    node.position.set(0, 20 + Math.floor(n / 3) * 10, -12 + (n % 3) * 12);
    node.scaling.setAll(kind === 'wood' ? 0.85 : kind === 'rock' ? 1 : 0.5);
    a.loadNodes.push(node);
  }

  unloadTrailer() {
    const a = this.atv;
    a.load.pop();
    a.loadNodes.pop()?.dispose(false, false);
  }

  placeAtv() {
    const a = this.atv;
    a.node.position.copyFrom(this.world.at(a.x, a.y, 0));
    a.node.rotation.y = a.heading;
    // The trailer is pulled along behind on its hitch.
    const t = a.trailer;
    const hx = a.x - Math.sin(a.heading) * 54;
    const hy = a.y + Math.cos(a.heading) * 54;
    const dx = hx - t.x;
    const dy = hy - t.y;
    const d = Math.hypot(dx, dy) || 1;
    t.x = hx - (dx / d) * 32;
    t.y = hy - (dy / d) * 32;
    t.heading = Math.atan2(dx, -dy);
    t.node.position.copyFrom(this.world.at(t.x, t.y, 0));
    t.node.rotation.y = t.heading;
  }

  getOnAtv() {
    const me = this.me;
    me.pendingHen = null;
    if (me.holding === 'hen') { // (a chicken goes in the trailer, or down on the ground)
      const h = me.carrying;
      if (this.atv.load.length < TRAILER_HOLD) {
        me.carrying = null;
        this.hold(null);
        this.henIntoTrailer(h);
      } else {
        this.dropHen(me.x + 20, me.y + 20);
      }
    } else if (me.holding) { // (put what you're carrying in the trailer)
      if (this.atv.load.length < TRAILER_HOLD) this.loadTrailer(me.holding);
      else this.dropItem(me.holding, me.x + 20, me.y + 20);
      this.hold(null);
    }
    me.driving = true;
    me.x = this.atv.x;
    me.y = this.atv.y;
    me.h = 0;
    me.target = null;
    me.finger = null;
    me.heading = this.atv.heading;
    sound.boom(0.15);
    this.hint(`🚜 Drive over ripe grain to cut it, and over logs, hay and rocks to load the trailer (${TRAILER_HOLD} at most). Then drive to the barn door.`, 4500);
  }

  getOffAtv() {
    const me = this.me;
    me.driving = false;
    me.x = this.atv.x + Math.cos(this.atv.heading) * 46;
    me.y = this.atv.y + Math.sin(this.atv.heading) * 46;
    this.placeMe();
    this.save();
  }

  // While you drive: the ATV goes where you go, and picks things up and puts them in the barn.
  driveAtv() {
    const me = this.me;
    const a = this.atv;
    a.x = me.x;
    a.y = me.y;
    a.heading = me.heading;
    this.placeAtv();
    for (const crop of [...this.crops.values()]) {
      if (!crop.ripe || Math.hypot(crop.x - a.x, crop.y - a.y) > MOW_REACH) continue;
      if (this.roomFor('hay') <= 0) {
        if (performance.now() > (this.fullHintAt || 0)) {
          this.fullHintAt = performance.now() + 4000;
          this.noRoomHint('hay');
        }
        continue;
      }
      this.harvest(crop);
      sound.drum(true, 0.25);
      if (a.load.length < TRAILER_HOLD) {
        this.loadTrailer('hay');
        this.popText(crop.x, crop.y, `✂️ 🌾 ${a.load.length}/${TRAILER_HOLD}`);
      } else {
        this.dropItem('hay', crop.x, crop.y);
        this.popText(crop.x, crop.y, '✂️ 🌾 (trailer full)');
      }
    }
    for (const item of [...this.items]) {
      if (a.load.length >= TRAILER_HOLD) break;
      const near = Math.min(Math.hypot(item.x - a.x, item.y - a.y), Math.hypot(item.x - a.trailer.x, item.y - a.trailer.y));
      if (near > LOAD_REACH) continue;
      this.takeItem(item);
      this.loadTrailer(item.kind);
      sound.drum(false, 0.25);
      this.popText(a.trailer.x, a.trailer.y, `${ICON[item.kind]} ${a.load.length}/${TRAILER_HOLD}`);
    }
    const door = this.barnDoor();
    const stuff = () => a.load.filter((k) => k !== 'hen').length; // (the chickens stay in the trailer)
    if (stuff() && Math.min(Math.hypot(door.x - a.x, door.y - a.y), Math.hypot(door.x - a.trailer.x, door.y - a.trailer.y)) < DOOR_REACH + 30) {
      let stored = 0;
      for (let n = a.load.length - 1; n >= 0; n--) {
        if (a.load[n] === 'hen' || !this.storeOne(a.load[n])) continue;
        a.load.splice(n, 1);
        a.loadNodes.splice(n, 1)[0].dispose(false, false);
        stored++;
      }
      this.placeLoad();
      if (stored) {
        sound.clap(0.3);
        this.popText(door.x, door.y, `🏚️ +${stored}`);
        this.save();
      }
      if (stuff() && performance.now() > (this.fullHintAt || 0)) {
        this.fullHintAt = performance.now() + 4000;
        this.hint(`🏚️ The barn is full! ⬆️ Upgrade it with ${UPGRADE_FARMERS} farmer chickens.`, 3500);
      }
      this.showStatus();
    }
  }

  // Chop chop chop... timber! Wood for fences.
  startChop(target) {
    const me = this.me;
    const crop = target.k && this.crops.get(target.k) === target;
    me.chop = { [target.isRock ? 'rock' : crop ? 'crop' : 'tree']: target, t0: performance.now(), hits: 0 };
    me.chop.ms = target.isRock ? CHOP_MS : me.chainsaw ? CHAINSAW_MS : CHOP_MS;
    me.target = null;
    me.finger = null;
    me.heading = Math.atan2(target.x - me.x, -(target.y - me.y));
    (target.isRock ? me.pick : me.chainsaw ? me.saw : me.axe).setEnabled(true);
  }

  chopping(now) {
    const me = this.me;
    const c = me.chop;
    const t = (now - c.t0) / c.ms;
    const saw = me.chainsaw && !c.rock;
    me.moving = false;
    this.placeMe();
    // (Swinging the axe or the pickaxe; the chainsaw is held out and buzzes.)
    me.model.arms[1].rotation.set(saw ? -Math.PI / 2 + Math.sin(now / 30) * 0.06 : -Math.PI / 2 - Math.sin(t * Math.PI * 6) * 0.9, 0, 0);
    const hits = Math.floor(t * (saw ? 5 : 3));
    const what = c.tree || c.crop || c.rock;
    if (hits > c.hits) {
      c.hits = hits;
      if (saw) sound.drum(true, 0.2);
      else sound.drum(false, 0.45);
      this.world.burst(what.x, what.y, { count: 5, color: c.crop ? '#f0c64a' : c.rock ? '#b8bec9' : '#c79a5e', size: [3, 7], dist: [15, 40], ms: 350, h: c.crop ? 12 : c.rock ? 15 : 25 });
      if (c.tree) c.tree.node.rotation.z = (hits % 2 ? 1 : -1) * 0.05;
    }
    if (t < 1) return;
    me.chop = null;
    me.axe.setEnabled(false);
    me.saw.setEnabled(false);
    me.pick.setEnabled(false);
    if (c.rock) {
      const rock = c.rock;
      rock.down = true;
      this.rockAt.delete(rock.key);
      this.mined.add(rock.key);
      this.world.burst(rock.x, rock.y, { count: 16, color: '#9aa0aa', size: [5, 11], dist: [20, 60], ms: 500, h: 12 });
      rock.node.dispose();
      sound.boom(0.2);
      if (!me.holding) {
        this.hold('rock');
        this.hint('🪨 Got a rock! Take it to the barn. (5 rocks there make a 🪚 chainsaw.)', 3500);
      } else {
        this.dropItem('rock', rock.x, rock.y);
        this.hint('🪨 Your hands are full, so the rock is on the ground.');
      }
      this.save();
      return;
    }
    if (c.crop) {
      if (!this.crops.has(c.crop.k)) return;
      this.harvest(c.crop);
      if (!me.holding) {
        this.hold('hay');
        this.hint('🌾 Got hay! Feed it to the chickens, or take it to the barn to build with.');
      } else {
        this.dropItem('hay', c.crop.x, c.crop.y);
        this.hint('🌾 Your hands are full, so the hay is on the ground.');
      }
      return;
    }
    const tree = c.tree;
    tree.down = true;
    this.treeAt.delete(tree.key);
    this.chopped.add(tree.key);
    const node = tree.node;
    const dir = tree.x < this.world.W / 2 ? 1 : -1; // (falls away from the yard)
    this.world.animate(500, (k) => { node.rotation.z = dir * k * k * 1.5; }, () => {
      this.world.burst(tree.x - dir * 50, tree.y, { count: 14, color: '#6b8f3a', size: [5, 10], dist: [30, 80], ms: 500, h: 10 });
      node.dispose(false, false);
    });
    sound.boom(0.25);
    // Logs fall on the ground (on the yard side): carry them to the barn.
    const toward = Math.atan2(me.y - tree.y, me.x - tree.x);
    const logs = clamp(this.roomFor('wood'), 1, WOOD_PER_TREE);
    for (let n = 0; n < logs; n++) {
      const a = toward + (n - (logs - 1) / 2) * 0.9;
      this.dropItem('wood', tree.x + Math.cos(a) * 26, tree.y + Math.sin(a) * 26);
    }
    this.hint('🪵 Logs! Carry them to the barn door one at a time, or load them on the 🚜 mower\'s trailer.', 3500);
    this.save();
  }

  // What you're carrying shows on you (and in the counts at the top).
  showCarrying() {
    const me = this.me;
    me.sack.setEnabled(me.holding === 'hay');
    me.log.setEnabled(me.holding === 'wood');
    me.rock.setEnabled(me.holding === 'rock');
    me.pouch.setEnabled(me.seeds > 0);
    this.showStatus();
  }

  placeMe() {
    const me = this.me;
    const m = me.model;
    m.position.copyFrom(this.world.at(me.x, me.y, me.h));
    m.rotation.y = me.heading;
    const swing = me.moving && me.h === 0 ? Math.sin(me.step) * 0.7 : 0;
    m.legs[0].rotation.x = swing + (me.h > 0 ? 0.25 : 0);
    m.legs[1].rotation.x = -swing + (me.h > 0 ? 0.1 : 0);
    m.arms[0].rotation.x = me.water > 0 ? 0 : -swing; // (holding the pail)
    const inFront = me.holding === 'wood' || me.holding === 'rock' || me.holding === 'hen';
    m.arms[1].rotation.set(me.holding === 'hay' ? -Math.PI + 0.4 : inFront ? -1.1 : swing, 0, 0); // (hay on the shoulder, a log or rock in front)
    if (inFront) m.arms[0].rotation.x = -1.1;
    // Riding the ATV: sitting on its seat.
    if (me.driving) {
      m.position.y += 2; // (hips on the seat)
      m.legs[0].rotation.x = -1.3;
      m.legs[1].rotation.x = -1.3;
      m.arms[0].rotation.x = -1.2;
      m.arms[1].rotation.set(-1.2, 0, 0);
    }
    const flying = me.h > 0 && me.vh > 0;
    m.flame.setEnabled(flying);
    if (flying) m.flame.scaling.y = 0.8 + Math.random() * 0.5;
    if (flying && Math.random() < 0.4) this.world.burst(me.x, me.y, { count: 1, color: Math.random() < 0.5 ? '#ffb347' : '#fff2c4', size: [4, 8], dist: [5, 20], ms: 300, h: Math.max(0, me.h - 10) });
  }

  // The ramp is on the front (+y) side of the hen house.
  coopAtDoor(x, y) {
    return this.things.find((t) => t.type === 'house' &&
      Math.abs(x - t.x) <= 25 && y >= t.y + 30 && y <= t.y + t.r + 14);
  }

  setPail(water, source = null) {
    this.me.water = water;
    this.me.waterSource = source;
    this.me.pail.setEnabled(water > 0);
  }

  scoopWater(bowl) {
    const me = this.me;
    if (me.water > 0 || me.h >= 20 || me.chop || me.dig || !this.things.includes(bowl) || bowl.level <= 0.01 ||
      Math.hypot(me.x - bowl.x, me.y - bowl.y) > bowl.r + TOUCH_REACH) return;
    const water = Math.min(bowl.level, 1 / SIPS);
    this.setLevel(bowl, bowl.level - water);
    this.setPail(water, bowl);
    this.world.burst(bowl.x, bowl.y, { count: 8, color: '#8fd3ff', size: [4, 8], dist: [20, 50], ms: 400, h: 16 });
    sound.flap(0.2);
    this.hint('💧 Got water! Walk onto a planted square to water it.');
    this.save();
  }

  // Walking into things: the stream fills your pail, the sacks give you
  // seeds, crops get watered, bowls and feeders get filled, eggs go from nests to your basket
  // and then to a hen house, and your ship takes you to space.
  touchThings() {
    const me = this.me;
    const toShip = Math.hypot(me.x - this.ship.x, me.y - this.ship.y);
    if (toShip > 100) me.shipArmed = true;
    if (me.shipArmed && toShip < 30) return this.boardShip();
    if (me.water === 0 && me.x > this.stream.left - 5 && me.x < this.stream.right + 5) {
      this.setPail(1);
      sound.flap(0.2);
      this.world.burst(me.x, me.y, { count: 10, color: '#8fd3ff', size: [4, 8], dist: [20, 50], ms: 450, h: 20 });
      this.hint('💧 Got water! Walk onto a planted square or up to a water bowl.');
    }
    if (!me.seeds && Math.hypot(me.x - this.sacks.x, me.y - this.sacks.y) < REACH) {
      me.seeds = SEED_BAG;
      this.showCarrying();
      sound.drum(false, 0.3);
      this.hint('🌱 Got seeds! Stand on the dirt and press Plant.');
    }
    if (me.waterSource && Math.hypot(me.x - me.waterSource.x, me.y - me.waterSource.y) > me.waterSource.r + TOUCH_REACH) {
      me.waterSource = null; // Give the player room to leave before the next automatic pour.
    }
    if (me.water > 0) {
      const crop = this.cropAt(me.x, me.y);
      if (crop?.wateredAt === null) {
        crop.wateredAt = performance.now();
        this.setPail(0);
        this.growStalks(crop, false);
        this.world.burst(crop.x, crop.y, { count: 10, color: '#8fd3ff', size: [4, 8], dist: [20, 50], ms: 450, h: 12 });
        sound.flap(0.2);
        this.hint('💧 Watered! The seed is growing into hay.');
        this.save();
      }
    }
    for (const t of this.things) {
      if (Math.hypot(me.x - t.x, me.y - t.y) > t.r + TOUCH_REACH) continue;
      if (t.type === 'water' && me.water > 0 && !me.waterSource && t.level < 0.99) {
        this.setLevel(t, t.level + me.water);
        this.setPail(0);
        this.world.burst(t.x, t.y, { count: 14, color: '#8fd3ff', size: [5, 10], dist: [20, 60], ms: 500, h: 20 });
        sound.flap(0.25);
        this.popText(t.x, t.y, t.level === 1 ? '💧 Full!' : '💧 Water added');
        this.save();
      }
      if (t.type === 'food' && me.holding === 'hay' && t.level < 0.99) {
        this.hold(null);
        this.setLevel(t, 1);
        this.world.burst(t.x, t.y, { count: 14, color: '#f0c64a', size: [5, 10], dist: [20, 60], ms: 500, h: 20 });
        sound.drum(true, 0.3);
        this.popText(t.x, t.y, '🌾 Full!');
        this.save();
      }
    }
    for (const e of [...this.eggs]) {
      if (Math.hypot(me.x - e.x, me.y - e.y) < 40) this.collectEgg(e);
    }
    // Pick up a log or hay (one thing at a time).
    if (!me.holding) {
      const item = this.items.find((it) => Math.hypot(it.x - me.x, it.y - me.y) < PICK_REACH);
      if (item) {
        this.takeItem(item);
        this.hold(item.kind);
        sound.drum(false, 0.25);
        this.hint(item.kind === 'hay' ? '🌾 Got hay! Feed the chickens, or take it to the barn.' : `${ICON[item.kind]} Got a ${item.kind === 'wood' ? 'log' : 'rock'}! Take it to the barn door.`);
      }
    }
    // At the barn door: put it in the barn.
    const door = this.barnDoor();
    if (me.holding && me.holding !== 'hen' && Math.hypot(door.x - me.x, door.y - me.y) < DOOR_REACH) {
      const kind = me.holding;
      if (this.storeOne(kind)) {
        this.hold(null);
        sound.clap(0.3);
        this.popText(door.x, door.y, `🏚️ ${ICON[kind]} ${this.store[kind]}/${this.barnRoom()}`);
        this.save();
      } else if (performance.now() > (this.fullHintAt || 0)) {
        this.fullHintAt = performance.now() + 4000;
        this.hint(`🏚️ The barn is full of ${kind === 'wood' ? 'wood' : kind === 'rock' ? 'rocks' : 'hay'}! ⬆️ Upgrade it with ${UPGRADE_FARMERS} farmer chickens.`, 3500);
      }
    }
    const coop = this.coopAtDoor(me.x, me.y);
    if (coop && coop !== me.coop && this.basket > 0) {
      if (coop.eggs.length >= HOUSE_EGGS) this.hint('🥚 This hen house is full. Try again after a chick hatches.');
      else this.eggIntoHouse(coop);
    }
    me.coop = coop;
    this.dropOff(); // (a chicken in your hands: the school, the trailer or the barn)
  }

  // What the big button next to you does right now (or nothing).
  nearbyAction(now) {
    return this.nearbyActions(now)[0] || null;
  }

  // Everything you could do where you're standing, most useful first.
  nearbyActions(now) {
    const me = this.me;
    if (me.flying) {
      if (this.landing || this.leaving) return [];
      const riders = this.hens.filter((h) => h.inShip).length;
      const dock = this.dockUnderShip();
      return [
        dock ? { label: '🛬 Land', go: () => this.landShip(dock) } : { label: '🛸 Fly to a dock to land', off: true },
        { label: `🚀 Space${riders ? ` 🐔${riders}/${SPACE_SEATS}` : ''}`, go: () => this.goToSpace() },
      ];
    }
    if (me.driving) return [{ label: '🚶 Get off', go: () => this.getOffAtv() }];
    if (me.h >= 20 || me.chop || me.dig) return [];
    const list = [];
    if (Math.hypot(this.ship.x - me.x, this.ship.y - me.y) < 70) list.push({ label: '🚀 Get in ship', go: () => this.boardShip() });
    if (Math.hypot(this.atv.x - me.x, this.atv.y - me.y) < 60) list.push({ label: '🚜 Ride mower', go: () => this.getOnAtv() });
    const door = this.barnDoor();
    if (Math.hypot(door.x - me.x, door.y - me.y) < DOOR_REACH + 20) {
      const farmers = this.hens.filter((h) => h.farmer && h.age >= 1).length;
      if (!me.chainsaw) {
        list.push(this.store.rock >= CHAINSAW_ROCKS
          ? { label: `🪚 Chainsaw (🪨${CHAINSAW_ROCKS})`, go: () => this.makeChainsaw() }
          : { label: `🪚 Chainsaw: 🪨 ${this.store.rock}/${CHAINSAW_ROCKS}`, off: true });
      }
      if (this.store.level >= BARN_TOP) list.push({ label: '🏚️ Biggest barn!', off: true });
      else list.push(farmers >= UPGRADE_FARMERS
        ? { label: `⬆️ Upgrade barn (${UPGRADE_FARMERS} 👨‍🌾)`, go: () => this.upgradeBarn() }
        : { label: `⬆️ Barn: ${farmers}/${UPGRADE_FARMERS} 👨‍🌾`, off: true });
    }
    const near = (t, extra = 40) => Math.hypot(t.x - me.x, t.y - me.y) < t.r + extra;
    if (me.water === 0) {
      const bowl = this.things
        .filter((t) => t.type === 'water' && t.level > 0.01 && near(t, TOUCH_REACH))
        .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
      if (bowl) list.push({ label: '💧 Scoop water', go: () => this.scoopWater(bowl) });
    }
    let closestFence = null;
    let fenceDist = GATE_REACH;
    for (const [e, fence] of this.fences) {
      const d = Math.hypot(fence.x - me.x, fence.y - me.y);
      if (d < fenceDist) {
        fenceDist = d;
        closestFence = e;
      }
    }
    const closest = closestFence && this.fences.get(closestFence);
    if (closest && !closest.hinge) {
      list.push({ label: '🚪 Build gate', go: () => this.buildGate(closestFence) });
    } else if (closest) {
      list.push({ label: closest.open ? '🚪 Shut gate' : '🚪 Open gate', go: () => this.toggleGate(closestFence) });
    }
    const crop = this.ripeCropNear(me.x, me.y, 70);
    if (crop) {
      list.push(this.roomFor('hay') > 0 ? { label: '🪓 Cut hay', go: () => this.startChop(crop) } : this.noRoomLabel('hay'));
    }
    const rock = this.rockNear(me.x, me.y, 75);
    if (rock) list.push(this.roomFor('rock') > 0 ? { label: '⛏️ Break rock', go: () => this.startChop(rock) } : this.noRoomLabel('rock'));
    const tree = this.trees.filter((t) => !t.down && Math.hypot(t.x - me.x, t.y - me.y) < CHOP_REACH)
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
    if (tree) list.push(this.roomFor('wood') > 0 ? { label: '🪓 Chop tree', go: () => this.startChop(tree) } : this.noRoomLabel('wood'));
    const dig = this.digAction();
    if (dig) list.push(dig);
    if (me.seeds > 0) {
      const spot = this.plantSpot();
      if (spot) list.push({ label: `🌱 Plant (${me.seeds})`, go: () => this.plantHere(spot) });
    }
    const army = this.things.find((t) => t.type === 'army' && near(t));
    if (army) {
      const recruit = this.recruitFor(army);
      if (army.busy) list.push({ label: '🎯 Training...', off: true });
      else list.push(recruit ? { label: '🎯 Train a chicken', go: () => this.train(army) } : { label: '🎖️ All trained!', off: true });
    }
    if (me.holding === 'hen') {
      list.unshift({ label: '⬇️ Put chicken down', go: () => this.dropHen() });
    } else if (!me.holding) {
      const hen = this.hens
        .filter((h) => h.node.isEnabled() && !h.carried && !h.inTrailer && !h.escaping && Math.hypot(h.x - me.x, h.y - me.y) < REACH + 10)
        .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
      if (hen) list.push({ label: `🐔 Pick up${hen.age < 1 ? ' 🐣' : ` ⭐${hen.level}`}`, go: () => this.pickUpHen(hen) });
    }
    return list;
  }

  plantHere(spot) {
    const me = this.me;
    if (!me.seeds || this.crops.has(spot.k)) return;
    me.seeds--;
    this.plant(spot.k);
    this.world.burst(spot.x, spot.y, { count: 8, color: '#8fd16a', size: [3, 7], dist: [10, 35], ms: 400, h: 8 });
    sound.flap(0.15);
    this.hint(me.water > 0 ? '🌱 Planted! Your pail will water the seed.' : '🌱 Planted! Bring water from a bowl or the stream.');
    this.showCarrying();
    this.save();
  }

  // The nearest chicken that hasn't been to the army yet.
  recruitFor(base) {
    return this.hens
      .filter((h) => h.age >= 1 && !h.soldier && !h.farmer && !h.escaping && !h.chore && !h.carried && !h.inTrailer && !h.followMe && h.node.isEnabled())
      .sort((a, b) => Math.hypot(a.x - base.x, a.y - base.y) - Math.hypot(b.x - base.x, b.y - base.y))[0];
  }

  train(base) {
    const h = this.recruitFor(base);
    if (!h || base.busy) return;
    if (h.goal) h.goal.busy = null;
    this.goTo(h, base);
    h.restless = 0;
    this.bubble(h, '🫡');
    this.hint('🎯 Off to the army base to learn to shoot!');
    sound.cluck(0.25, 1.2);
  }

  // ---------- Every frame ----------

  update(now, dt) {
    const s = dt / 1000;
    this.updateMe(now, s);
    this.updateGates(s);
    this.updateDocks(s);
    this.updateZoom(s);
    this.updateWater(now, s);
    if (now > (this.leadersAt || 0)) {
      this.leadersAt = now + 500;
      this.assignLeaders();
    }
    for (const h of [...this.hens]) this.updateHen(h, now, s);
    this.updateHatching(now);
    this.updateCrops(now);
    this.followMe(s);
    for (const e of this.eggs) e.node.rotation.y += s * 1.5;
    for (const r of this.ripples) {
      r.y += s * 60;
      if (r.y > r.bottom) r.y = r.top;
      r.mesh.position.copyFrom(this.world.at(r.x, r.y, 2));
    }
    this.drawHenLabels(now);
    this.showStatus();
    this.drawAlerts(now);
    this.drawButtons(now);
  }

  // The camera follows you round the farm (it doesn't go past the edges of the land).
  // The camera while flying: leaning back, looking just ahead of the ship.
  flyCamera() {
    const { world, ship } = this;
    const t = this.camTilt;
    const k = (t - TILT) / (FLY_TILT - TILT); // (0 on the ground .. 1 flying)
    world.tilt = t;
    const ground = world.at(world.cameraX + world.W / 2, world.cameraY + world.H / 2, 0);
    const ahead = world.at(ship.x, ship.y - 180 / this.zoom, ship.h * 0.6);
    const look = BABYLON.Vector3.Lerp(ground, ahead, k);
    let d = world.camDist;
    // (The camera stays inside the ring of mountains: near the edge it comes in closer.)
    const lx = look.x - world.originX + world.W / 2;
    const ly = world.H / 2 - look.z;
    const room = VALLEY_R - 450;
    const ox = lx - this.mid.x;
    const oy = ly - this.mid.y;
    const sin = Math.sin(t);
    // (furthest d with (ox, oy + d*sin) still inside the circle)
    const inside = room * room - ox * ox;
    if (inside > 0) d = Math.max(500, Math.min(d, (-oy + Math.sqrt(inside)) / sin));
    this.viewZoom = this.camDist / d; // (how zoomed out it really is, near the edge too)
    const cam = new BABYLON.Vector3(look.x, look.y + d * Math.cos(t), look.z - d * sin);
    // (Never down inside a mountain: up over it.)
    if (this.land) {
      const over = this.landAt(cam.x - world.originX + world.W / 2, world.H / 2 - cam.z).h + 250;
      if (cam.y < over) cam.y = over;
    }
    const camera = this.scene.activeCamera;
    camera.position.copyFrom(cam);
    camera.setTarget(look);
    camera.computeWorldMatrix(true);
  }

  // Flying, your finger steers: the ship heads the way your finger is from
  // it on the screen (so it works right up to the horizon).
  flyGoal(p) {
    const { world, me, ship } = this;
    const at = world.toScreen(ship.x, ship.y, ship.h);
    const dx = p.x - at.x;
    const dy = p.y - at.y;
    const d = Math.hypot(dx, dy);
    if (d < 25) return { x: me.x, y: me.y };
    const far = Math.min(d, 400) / this.zoom * 1.5;
    return { x: me.x + dx / d * far, y: me.y + dy / d * far };
  }

  // Flying: pinch out (or the mouse wheel) to zoom out and fly higher.
  setZoom(z) {
    this.zoomTo = this.me.flying ? clamp(z, FLY_ZOOM, 1) : 1;
  }

  updateZoom(s) {
    const want = this.me.flying ? this.zoomTo : 1;
    if (!this.me.flying) this.zoomTo = 1;
    if (Math.abs(this.zoom - want) < 0.002) {
      if (this.zoom === want) return;
      this.zoom = want;
    } else {
      this.zoom += (want - this.zoom) * Math.min(1, s * 8);
    }
    this.world.camDist = this.camDist / this.zoom;
  }

  followMe(s) {
    const { world, me, bounds } = this;
    const { W, H } = world;
    // Flying, the camera leans back behind the ship to look out over the
    // valley (and comes back down when you land).
    this.camTilt = (this.camTilt ?? TILT) + ((me.flying ? FLY_TILT : TILT) - (this.camTilt ?? TILT)) * Math.min(1, s * 2.5);
    if (me.flying || this.zoom < 0.999 || Math.abs(this.camTilt - TILT) > 0.002) {
      const k = Math.min(1, s * 4);
      world.cameraX += (me.x - W / 2 - world.cameraX) * k;
      world.cameraY += (me.y - H * 0.55 - world.cameraY) * k;
      if (Math.abs(this.camTilt - TILT) <= 0.002) {
        this.camTilt = TILT;
        world.tilt = TILT;
        world.placeCamera();
      } else {
        this.flyCamera();
      }
      return;
    }
    // It only moves when you get near the edge of the screen.
    let x = clamp(world.cameraX, me.x - W * 0.72, me.x - W * 0.28);
    let y = clamp(world.cameraY, me.y - H * 0.8, me.y - H * 0.3);
    x = clamp(x, 0, bounds.right + 40 - W);
    y = clamp(y, 0, bounds.bottom + 80 - H);
    const k = Math.min(1, s * 4);
    world.cameraX += (x - world.cameraX) * k;
    world.cameraY += (y - world.cameraY) * k;
    world.placeCamera();
  }

  // Over things: a ❗ when a feeder or water bowl is empty, and the eggs
  // keeping warm in a hen house.
  drawAlerts(now) {
    for (const t of this.things) {
      let text = '';
      if (t.level != null && t.level <= 0.01) text = t.type === 'water' ? '❗💧' : '❗🌾';
      if (t.eggs?.length) text = `🥚×${t.eggs.length}`;
      if (!t.alert) {
        if (!text) continue;
        t.alert = el('div', 'farm-alert');
        this.ui.append(t.alert);
      }
      t.alert.style.display = text ? '' : 'none';
      if (!text) continue;
      if (t.alert.textContent !== text) t.alert.textContent = text;
      const p = this.world.toScreen(t.x, t.y, (t.eggs ? 95 : 50) + Math.sin(now / 250) * 6);
      t.alert.style.left = `${p.x}px`;
      t.alert.style.top = `${p.y}px`;
    }
  }

  digAction() {
    const spot = this.digSpot();
    return spot && { label: '⛏️ Dig', go: () => this.startDig(spot) };
  }

  // The "do it" buttons: one, or two side by side (by the forest you can
  // chop a tree or dig the grass you've cleared).
  drawButtons(now) {
    const list = this.tool ? [] : this.nearbyActions(now);
    const action = list[0] || null;
    const second = list[1] || null;
    this.action = action;
    this.action2 = second;
    const { W } = this.world;
    const show = (b, a, x, width) => {
      if (!a) {
        b.style.display = 'none';
        return;
      }
      b.style.display = '';
      b.style.left = `${x}px`;
      b.style.width = `${width}px`;
      b.style.fontSize = width < 300 ? '22px' : '28px';
      if (b.textContent !== a.label) b.textContent = a.label;
      b.classList.toggle('off', !!a.off);
    };
    if (second) {
      show(this.actionBtn, action, W / 2 + 30 - 112, 210);
      show(this.actionBtn2, second, W / 2 + 30 + 112, 210);
    } else {
      show(this.actionBtn, action, W / 2, 320);
      show(this.actionBtn2, null);
    }
    this.fuelBar.style.width = `${Math.round(this.me.fuel * 100)}%`;
  }

  // ---------- Touches ----------

  listen() {
    this.stage = document.getElementById('stage');
    const toScreen = (e) => {
      const box = this.stage.getBoundingClientRect();
      return { x: (e.clientX - box.left) * (this.world.W / box.width), y: (e.clientY - box.top) * (this.world.H / box.height) };
    };
    const me = this.me;
    // Flying: two fingers pinch to zoom (as in space).
    const fingers = new Map();
    let pinch = null;
    const spread = () => {
      const [a, b] = [...fingers.values()];
      return Math.max(10, Math.hypot(a.x - b.x, a.y - b.y));
    };
    this.onDown = (e) => {
      const p = toScreen(e);
      fingers.set(e.pointerId, p);
      if (me.flying && fingers.size === 2) {
        pinch = { d: spread(), zoom: this.zoomTo };
        me.finger = null;
        me.pointerId = null;
        return;
      }
      if (pinch) return;
      const q = this.world.toBoard(p.x, p.y);
      if (this.tool) {
        // Tapped yourself: put the tool away and walk again.
        const you = this.world.toScreen(me.x, me.y, me.h + 45);
        if (Math.hypot(p.x - you.x, p.y - you.y) < 60) return this.pickTool(null);
        return this.buildAt(q);
      }
      // Flying the ship: your finger steers it (nothing else to tap).
      if (me.flying) {
        if (this.landing) return;
        me.pointerId = e.pointerId;
        me.finger = p;
        me.pressed = { t: performance.now(), p };
        me.target = null;
        return;
      }
      // A second finger while one walks you: the jetpack.
      if (me.finger && me.pointerId !== e.pointerId && e.pointerType !== 'mouse') {
        me.twoFinger = e.pointerId;
        return;
      }
      me.pendingHen = null;
      // Holding a chicken and tapped yourself: put it down.
      if (me.holding === 'hen' && !me.driving) {
        const you = this.world.toScreen(me.x, me.y, me.h + 45);
        if (Math.hypot(p.x - you.x, p.y - you.y) < 50) return this.dropHen();
      }
      // Tapped the trailer with chickens in it: let them out (walking over first).
      const tr = this.atv.trailer;
      const trailer = this.world.toScreen(tr.x, tr.y, 20);
      if (this.atv.load.includes('hen') && Math.hypot(p.x - trailer.x, p.y - trailer.y) < 42) {
        if (me.driving) this.getOffAtv();
        if (Math.hypot(tr.x - me.x, tr.y - me.y) < 90) return this.letHensOut();
        me.pendingChop = null;
        me.finger = null;
        me.target = { x: tr.x, y: tr.y + 30 };
        me.pendingUnload = true;
        return;
      }
      me.pendingUnload = false;
      // Tapped the mower: get on it (walking over first), or off it.
      const mower = this.world.toScreen(this.atv.x, this.atv.y, 30);
      if (Math.hypot(p.x - mower.x, p.y - mower.y) < 48) {
        if (me.driving) return this.getOffAtv();
        if (Math.hypot(this.atv.x - me.x, this.atv.y - me.y) < 60) return this.getOnAtv();
        me.pendingChop = null;
        me.finger = null;
        me.target = { x: this.atv.x, y: this.atv.y + 30 };
        me.pendingMount = true;
        return;
      }
      me.pendingMount = false;
      me.pendingGate = null;
      // Tapped a gate: open it or shut it.
      const gate = !me.driving && this.gateTapped(p);
      if (gate) return this.goToGate(gate);
      // Tapped a chicken: go and pick it up.
      if (!me.driving) {
        const hen = this.hens
          .filter((h) => h.node.isEnabled() && !h.carried && !h.inTrailer && !h.escaping)
          .map((h) => {
            const at = this.world.toScreen(h.x, h.y, h.hop + (h.age < 1 ? 12 : 25));
            return { h, d: Math.hypot(at.x - p.x, at.y - p.y) };
          })
          .filter((c) => c.d < (c.h.age < 1 ? 32 : 40))
          .sort((a, b) => a.d - b.d)[0]?.h;
        if (hen) return this.goGetHen(hen);
      }
      // Tapped the barn: how to make a farmer.
      const b = this.barn;
      if (Math.abs(q.x - b.x) < b.w / 2 && q.y > b.y - b.h / 2 - 40 && q.y < b.y + b.h / 2 + 10) return this.tapBarn();
      // Tapped a tree: walk over to it and chop it down.
      const tree = !this.coopAtDoor(q.x, q.y) && !this.cropAt(q.x, q.y) && (this.treeTapped(q, p) || this.rockTapped(q, p));
      if (tree) return this.goChop(tree);
      me.pendingChop = null;
      me.pointerId = e.pointerId;
      me.finger = p;
      me.pressed = { t: performance.now(), p };
      me.target = null;
    };
    this.onMove = (e) => {
      if (fingers.has(e.pointerId)) fingers.set(e.pointerId, toScreen(e));
      if (pinch && fingers.size === 2) return this.setZoom(pinch.zoom * spread() / pinch.d);
      if (me.pointerId === e.pointerId && me.finger) me.finger = toScreen(e);
    };
    this.onUp = (e) => {
      fingers.delete(e.pointerId);
      if (!fingers.size) pinch = null;
      if (me.twoFinger === e.pointerId) me.twoFinger = null;
      if (me.pointerId !== e.pointerId) return;
      const p = toScreen(e);
      const quick = me.pressed && performance.now() - me.pressed.t < TAP_MS && Math.hypot(p.x - me.pressed.p.x, p.y - me.pressed.p.y) < 30;
      me.target = quick ? (me.flying ? this.flyGoal(p) : this.world.toBoard(p.x, p.y)) : null; // (a tap: walk (or fly) there)
      me.finger = null;
      me.pointerId = null;
      me.twoFinger = null;
    };
    this.onWheel = (e) => {
      if (!me.flying) return;
      e.preventDefault();
      this.setZoom(this.zoomTo * Math.exp(-e.deltaY * 0.0012));
    };
    this.stage.addEventListener('wheel', this.onWheel, { passive: false });
    this.stage.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);
  }

  buildAt({ x, y }) {
    if (this.tool === 'fence') return this.fenceAt(x, y);
    if (this.tool === 'tidy') {
      const t = this.thingAt(x, y);
      if (t?.type === 'dock' && t === this.ship.dock) return this.hint('🚀 Your ship is parked on that dock!');
      if (t) {
        this.remove(t);
        this.pay(COSTS[t.type] || {}, true); // (what it cost goes back in the barn)
        this.save();
        return;
      }
      const e = [...this.fences.keys()].find((f) => {
        const s = this.edgeSpot(f);
        return Math.hypot(s.x - x, s.y - y) < 40;
      });
      if (e) {
        this.removeFence(e);
        this.pay(COSTS.fence, true);
        this.save();
      }
      return;
    }
    const r0 = TOOL[this.tool].r;
    if (!this.onDirt(x, y, this.tool === 'dock' ? DOCK_HALF / 0.7 : r0)) return this.hint('Build it on the dirt! 🟫 (⛏️ Dig more dirt by the grass)', 3000);
    if (this.things.length >= MAX_THINGS) return this.hint('The farm is full! Tidy 🧹 something first.');
    const r = TOOL[this.tool].r;
    if (this.things.find((t) => Math.hypot(t.x - x, t.y - y) < t.r + r - 6)) return this.hint('Too close! Pick another spot.');
    if ([...this.crops.values()].some((c) => Math.hypot(c.x - x, c.y - y) < r + 25)) return this.hint('🌱 That spot is planted! Pick another spot.');
    if (this.rockNear(x, y, r + 22)) return this.hint('🪨 A rock is in the way! ⛏️ Break it first.');
    if (SOLID.has(this.tool) && Math.hypot(x - this.me.x, y - this.me.y) < r + 20) return this.hint("You're standing there! 🧍");
    const cost = COSTS[this.tool] || {};
    if (!this.canAfford(cost)) return this.needHint(cost);
    this.pay(cost);
    this.build(this.tool, x, y);
    this.save();
  }

  // Fence: tap near the edge of the yard to put a section there (one wood each).
  fenceAt(x, y) {
    const near = this.fenceEdges().filter((e) => !this.fences.has(e))
      .map((e) => ({ e, d: Math.hypot(this.edgeSpot(e).x - x, this.edgeSpot(e).y - y) }))
      .filter((c) => c.d < 80)
      .sort((a, b) => a.d - b.d)[0];
    if (!near) return this.hint('🪵 Tap the edge of the dirt to put a fence there.');
    if (!this.canAfford(COSTS.fence)) return this.needHint(COSTS.fence);
    this.pay(COSTS.fence);
    this.buildFence(near.e);
    const left = this.fenceTotal() - this.fenceCount();
    this.hint(left ? `🪵 Fence: ${left} more to go all the way round` : '🎉 The fence goes all the way round! No more running away!', 3000);
    this.showStatus();
    this.save();
  }

  // ---------- Buttons and words ----------

  makeUi() {
    const { W, H } = this.world;
    const title = el('div', 'title');
    title.textContent = '🐔 Chicken Farm';
    Object.assign(title.style, { top: '128px', fontSize: `${Math.min(46, W / 17)}px`, color: '#fff', textShadow: '0 3px 0 #6b4a1e' });
    this.ui.append(title);
    setTimeout(() => { title.style.transition = 'opacity 1s'; title.style.opacity = '0'; }, 4000);
    this.status = el('div', 'farm-eggs');
    this.ui.append(this.status);
    this.showStatus();

    // The build bar.
    const bar = el('div', 'farm-bar');
    bar.style.width = `${Math.min(W - 20, 1040)}px`;
    bar.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.toolButtons = {};
    for (const t of TOOLS) {
      const b = el('div', 'farm-tool tap');
      const cost = COSTS[t.key];
      b.innerHTML = `<div class="farm-tool-icon">${t.icon}</div><div class="farm-tool-name">${t.name}</div>${cost ? `<div class="farm-tool-cost">${this.costText(cost)}</div>` : ''}`;
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.pickTool(this.tool === t.key ? null : t.key);
      });
      bar.append(b);
      this.toolButtons[t.key] = b;
    }
    this.ui.append(bar);

    // The jetpack (hold it), with its fuel.
    const jet = el('div', 'btn tap jet-btn');
    jet.innerHTML = '🚀 Jetpack<div class="farm-fuel"><div></div></div>';
    Object.assign(jet.style, { left: '110px', top: `${H - 190}px`, width: '180px', height: '70px', fontSize: '26px', background: '#3b8fd9' });
    const hold = (on) => (e) => {
      e.stopPropagation();
      this.me.jetBtn = on;
    };
    jet.addEventListener('pointerdown', hold(true));
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) jet.addEventListener(ev, hold(false));
    this.ui.append(jet);
    this.fuelBar = jet.querySelector('.farm-fuel div');

    // The big action buttons when you're next to something you can use.
    this.actionBtn = button(this.ui, W / 2, H - 190, '', () => {
      if (this.action && !this.action.off) this.action.go();
    }, { width: 320, height: 70, fontSize: 28, color: '#e0862b' });
    this.actionBtn.style.display = 'none';
    this.actionBtn2 = button(this.ui, W / 2, H - 190, '', () => {
      if (this.action2 && !this.action2.off) this.action2.go();
    }, { width: 210, height: 70, fontSize: 28, color: '#8a5a32' });
    this.actionBtn2.style.display = 'none';

    this.hintEl = el('div', 'farm-hint');
    this.hintEl.style.top = '190px';
    this.ui.append(this.hintEl);
    this.hint('🌱 Get seeds by the barn. 💧 Fill your pail at the stream.', 5500);
  }

  pickTool(key) {
    this.tool = key;
    for (const [k, b] of Object.entries(this.toolButtons)) b.classList.toggle('picked', k === key);
    if (key === 'tidy') this.hint('Tap something to take it away 🧹 (tap yourself to walk)');
    else if (key === 'fence') this.hint(`🪵 Tap the edge of the dirt: one wood each (the barn has ${this.store.wood}). Tap yourself to walk.`, 3500);
    else if (key) this.hint(`Tap the yard to put a ${TOOL[key].name} ${TOOL[key].icon} (${this.costText(COSTS[key] || {})} from the barn; tap yourself to walk)`, 3500);
    else this.hint('🚶 Walking!');
  }

  hint(text, ms = 2400) {
    this.hintEl.textContent = text;
    this.hintEl.style.opacity = '1';
    clearTimeout(this.hintTimer);
    this.hintTimer = setTimeout(() => { this.hintEl.style.opacity = '0'; }, ms);
  }

  popText(x, y, text) {
    const p = this.world.toScreen(x, y, 60);
    const t = el('div', 'farm-pop');
    t.textContent = text;
    Object.assign(t.style, { left: `${p.x}px`, top: `${p.y}px` });
    this.ui.append(t);
    setTimeout(() => t.remove(), 1000);
  }

  showStatus() {
    if (!this.status) return; // (not made yet)
    const grown = this.hens.filter((h) => h.age >= 1);
    const soldiers = grown.filter((h) => h.soldier && !h.farmer).length;
    const farmers = grown.filter((h) => h.farmer).length;
    const hens = grown.length - soldiers - farmers;
    const chicks = this.hens.length - grown.length;
    const part = (icon, n, title) => `<span class="farm-count" title="${title}">${icon} ${n}</span>`;
    const html = [
      part('🥚', this.basket, 'Eggs'), this.me?.seeds ? part('🌱', this.me.seeds, 'Seeds') : '',
      '<span class="farm-gap"></span>',
      part(`🏚️${this.store.level}`, '', 'Barn level'), part('🪵', `${this.store.wood}/${this.barnRoom()}`, 'Wood in the barn'), part('🌾', `${this.store.hay}/${this.barnRoom()}`, 'Hay in the barn'), part('🪨', `${this.store.rock}/${this.barnRoom()}`, 'Rocks in the barn'),
      this.me?.chainsaw ? part('🪚', '', 'Chainsaw') : '',
      '<span class="farm-gap"></span>',
      part('🐔', hens, 'Chickens'), part('🎖️', soldiers, 'Army chickens'), part('👨‍🌾', farmers, 'Farmer chickens'),
      chicks ? part('🐣', chicks, 'Chicks') : '', part('🏠', `${this.hens.length}/${this.henRoom()}`, 'Room in the hen houses'),
    ].join('');
    if (this.status.innerHTML !== html) this.status.innerHTML = html;
  }

  save() {
    const { W, H } = this.world;
    const now = performance.now();
    try {
      localStorage.setItem(SAVE, JSON.stringify({
        v: 4,
        basket: this.basket,
        store: this.store,
        items: this.items.map((it) => ({ kind: it.kind, x: Math.round(it.x), y: Math.round(it.y) })),
        atv: this.atv && { x: Math.round(this.atv.x), y: Math.round(this.atv.y), heading: +this.atv.heading.toFixed(2), load: this.atv.load.filter((k) => k !== 'hen') }, // (the chickens in it are saved with the chickens)
        holding: this.me?.holding || null,
        chainsaw: !!this.me?.chainsaw,
        mined: [...this.mined],
        hens: this.hens.map((h) => ({
          color: h.color, xp: h.xp, age: Math.round(h.age * 100) / 100,
          ...(h.soldier ? { soldier: true } : {}), ...(h.farmer ? { farmer: true } : {}),
          ...(h.inTrailer ? { inTrailer: true } : {}), ...(h.inShip ? { inShip: true } : {}),
        })),
        things: this.things.map((t) => ({
          type: t.type, dx: Math.round(t.x - W / 2), dy: Math.round(t.y - H / 2),
          ...(t.level != null ? { level: Math.round(t.level * 100) / 100 } : {}),
          ...(t.eggs?.length ? { eggs: t.eggs.map((at) => Math.max(0, Math.round(at - now))) } : {}),
        })),
        fences: [...this.fences.keys()],
        gates: [...this.fences].filter(([, fence]) => fence.hinge).map(([e]) => e),
        openGates: [...this.fences].filter(([, fence]) => fence.hinge && fence.open).map(([e]) => e),
        dug: [...this.dirt].filter((k) => !this.startDirt.has(k)),
        chopped: [...this.chopped].filter((k) => !this.dirt.has(k)), // (dug squares never grow trees anyway)
        shipDock: Math.max(0, this.docks().indexOf(this.ship?.dock || this.ship?.from)),
        crops: [...this.crops.values()].map((c) => ({ k: c.k, age: c.wateredAt === null ? null : Math.round(now - c.wateredAt) })),
        seeds: this.me?.seeds || 0,
        water: this.me?.water || 0,
      }));
    } catch { /* no storage: not remembered */ }
  }

  destroy() {
    this.save();
    this.stopFrame();
    this.stage.removeEventListener('pointerdown', this.onDown);
    this.stage.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onUp);
    clearTimeout(this.hintTimer);
    // (Glow colours are shared with the rest of the game: they stay.)
    for (const m of this.root.getChildMeshes()) if (m.material?.name?.startsWith('glow-')) m.material = null;
    this.root.dispose(false, true);
    for (const m of Object.values(this.mats)) m.dispose();
    this.scene.clearColor = this.previousClear;
    [this.sun.intensity, this.sky.intensity] = this.oldLight;
    this.world.cameraX = 0;
    this.world.cameraY = 0;
    this.world.camDist = this.camDist;
    this.scene.fogMode = this.oldFog.mode;
    this.scene.fogDensity = this.oldFog.density;
    this.scene.fogColor = this.oldFog.color;
    this.world.setTilt(0); // (and the camera's own far limit)
  }
}

function load() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(SAVE)); } catch { /* fine */ }
  if (![2, 3, 4].includes(s?.v)) s = null; // (an older farm: start fresh)
  // Fences used to go round a fixed yard: they're along the dirt now, so the
  // old ones come back as wood.
  const oldFences = s && s.v < 4 && Array.isArray(s.fences) ? s.fences.length : 0;
  const hens = Array.isArray(s?.hens) ? s.hens.slice(0, MAX_HENS).map((h) => ({
    color: Number.isFinite(h?.color) ? h.color : 0,
    xp: Number.isFinite(h?.xp) ? h.xp : 0,
    age: Number.isFinite(h?.age) ? clamp(h.age, 0, 1) : 1,
    soldier: !!h?.soldier,
    farmer: !!h?.farmer,
    inTrailer: !!h?.inTrailer,
    inShip: !!h?.inShip,
  })) : [];
  if (!s) while (hens.length < 5) hens.push({ color: hens.length, xp: 0, age: 1 }); // (the five you rescued)
  if (!hens.length) hens.push({ color: 0, xp: 0, age: 1 }, { color: 1, xp: 0, age: 1 }); // (never an empty farm)
  return {
    basket: Number.isFinite(s?.basket) ? s.basket : 0,
    // What's in the barn (wood you had before the barn kept it goes in there).
    store: {
      level: clamp(Math.floor(+s?.store?.level) || 1, 1, BARN_TOP),
      wood: Math.max(0, Number.isFinite(s?.store?.wood) ? s.store.wood : (Number.isFinite(s?.wood) ? s.wood : 0) + oldFences),
      hay: Math.max(0, Number.isFinite(s?.store?.hay) ? s.store.hay : 0),
      rock: Math.max(0, Number.isFinite(s?.store?.rock) ? s.store.rock : 0),
    },
    items: Array.isArray(s?.items) ? s.items.filter((it) => KINDS.includes(it?.kind) && Number.isFinite(it.x) && Number.isFinite(it.y)).slice(0, 200) : [],
    atv: s?.atv && Number.isFinite(s.atv.x) ? { x: s.atv.x, y: s.atv.y, heading: +s.atv.heading || 0, load: Array.isArray(s.atv.load) ? s.atv.load.filter((k) => KINDS.includes(k)) : [] } : null,
    holding: KINDS.includes(s?.holding) ? s.holding : (s?.grain > 0 ? 'hay' : null),
    chainsaw: !!s?.chainsaw,
    mined: Array.isArray(s?.mined) ? s.mined.filter((k) => typeof k === 'string' && /^-?\d+,-?\d+$/.test(k)) : [],
    hens,
    // (Old fence pieces don't carry over: fences go round the edge now.)
    things: Array.isArray(s?.things)
      ? s.things.filter((t) => TOOL[t?.type]?.r && Number.isFinite(t.dx) && Number.isFinite(t.dy)).slice(0, MAX_THINGS)
      : null,
    fences: s?.v === 4 && Array.isArray(s.fences) ? s.fences.filter((e) => typeof e === 'string') : [],
    gates: s?.v === 4 && Array.isArray(s.gates) ? s.gates.filter((e) => typeof e === 'string') : [],
    openGates: s?.v === 4 && Array.isArray(s.openGates) ? s.openGates.filter((e) => typeof e === 'string') : [],
    dug: s?.v === 4 && Array.isArray(s.dug) ? s.dug.filter((k) => typeof k === 'string' && /^-?\d+,-?\d+$/.test(k)) : [],
    crops: s?.v === 4 && Array.isArray(s.crops)
      ? s.crops.filter((c) => typeof c?.k === 'string' && /^-?\d+,-?\d+$/.test(c.k))
        .map((c) => ({ k: c.k, age: c.age == null ? null : clamp(+c.age || 0, 0, GROW_GRAIN_MS) }))
      : [],
    seeds: s?.v === 4 ? clamp(+s.seeds || 0, 0, SEED_BAG) : 0,
    water: s?.v === 4 ? clamp(+s.water || 0, 0, 1) : 0,
    shipDock: Number.isInteger(s?.shipDock) ? s.shipDock : 0,
    chopped: s?.v === 4 && Array.isArray(s.chopped) ? s.chopped.filter((k) => typeof k === 'string' && /^-?\d+,-?\d+$/.test(k)) : [],
  };
}
