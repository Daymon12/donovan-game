// Chicken Planet: the chickens' farm.
//
// You're on foot (with your jetpack). Hold a finger on the ground to walk to
// it, or tap a spot to walk there; a second finger (or 🚀 Jetpack) flies.
// Walk onto your spaceship to fly back to space.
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
//      the army run away if they find a gap! Turn a fence section into a gate
//      to walk through, or jetpack over it. (Dig past a fence to get its wood back.)
//   🎖️ Army base: stand at it and press Train - a chicken learns to shoot,
//      gets a green army helmet, and never runs away.
//   🎓 Make them smarter: stand by a hen and press "Teach", or build a
//      School (hens with food and water go and study). Each level is an upgrade:
//        ⭐2 👓 Glasses   - lays eggs twice as fast
//        ⭐3 🎓 Cap       - brings its eggs to your basket by itself
//        ⭐4 🎒 Backpack  - gets hungry and thirsty half as fast
//        ⭐5 🚀 Jetpack   - flies about, and lays golden eggs (worth 3)
//   👨‍🌾 Tap the barn: your smartest chicken (⭐3 or more) becomes a farmer, in a
//      straw hat, and fills the water bowls and feeders for you (it cuts ripe
//      grain for the feeders, and plants that square again).
//
// Build things from the bar at the bottom (pick one, then tap the yard).
// The farm is saved on the device.
import { button, el } from './hud.js';
import { makeHen, makePerson } from './zombie.js';
import { hex, glowMaterial } from './world.js';
import * as sound from './sound.js';

const SAVE = 'donovan-chicken-farm';
const TILT = 0.5;
const HEN_COLORS = ['#f6f2ea', '#c97b3d', '#fff4dc', '#e8a33a', '#63554f', '#d9d2c4', '#a8582a'];
const CHICK_COLOR = '#ffe27a';
const HEN_SCALE = 1.9;
const CHICK_SCALE = 0.9;
const MAX_HENS = 14;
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
const WOOD_PER_TREE = 2;   // ...and gives this much wood (chopped trees don't grow back)
const CHOP_REACH = 85;     // stand this close to a tree to chop it

// The chickens.
const EGG_MS = 15000;      // an egg in a hen house hatches after this long
const HOUSE_EGGS = 3;      // eggs a hen house can keep warm at once
const GROW_MS = 60000;     // a chick grows up in this long
const SIPS = 12;           // a full bowl / feeder lasts this many drinks / meals
const TOUCH_REACH = 30;    // extra reach beyond a bowl or feeder's radius
const LEVEL_XP = [0, 3, 7, 12, 18]; // XP to reach level 1, 2, 3, 4, 5
const TEACH_WAIT = 8000;   // teach the same hen again after this long
const TRAIN_MS = 4000;     // army training takes this long
const FARMER_LEVEL = 3;    // smart enough to be a farmer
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
const GRAIN_CARRY = 3;     // you can carry this many bundles of grain
const UPGRADES = {
  2: '👓 Glasses: lays eggs twice as fast!',
  3: '🎓 Cap: brings its eggs to your basket! (tap the barn to make it a farmer)',
  4: '🎒 Backpack: not hungry so often!',
  5: '🚀 Jetpack: flies, and lays golden eggs!',
};

const TOOLS = [
  { key: 'house', icon: '🏠', name: 'Hen House', r: 58 },
  { key: 'nest', icon: '🪺', name: 'Nest', r: 30 },
  { key: 'food', icon: '🌾', name: 'Feeder', r: 32 },
  { key: 'water', icon: '💧', name: 'Water', r: 32 },
  { key: 'army', icon: '🎖️', name: 'Army', r: 60 },
  { key: 'school', icon: '🏫', name: 'School', r: 56 },
  { key: 'flowers', icon: '🌻', name: 'Flowers', r: 30 },
  { key: 'fence', icon: '🪵', name: 'Fence' },
  { key: 'tidy', icon: '🧹', name: 'Tidy' },
];
const TOOL = Object.fromEntries(TOOLS.map((t) => [t.key, t]));
const SOLID = new Set(['house', 'school', 'army']); // you walk round these

const between = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// The same "random" number every time for a square (so the forest grows the same each visit).
const tileRandom = (i, j, n) => {
  const v = Math.sin(i * 127.1 + j * 311.7 + n * 74.7) * 43758.5453;
  return v - Math.floor(v);
};

export function chickenFarmScreen(world, ui, onBack) {
  const farm = new ChickenFarm(world, ui, onBack);
  return () => farm.destroy();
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
    this.wood = saved.wood;
    this.chopped = new Set(saved.chopped);
    this.crops = new Map();
    this.makeTiles(saved.dug);

    this.makeGround();
    this.makeStream();
    this.makeTrees();
    this.makeBarn();
    this.makeSacks();
    this.makeShip();
    this.makeFences(saved.fences, saved.gates);
    const things = saved.things || this.starterThings();
    for (const t of things) {
      const thing = this.build(t.type, W / 2 + t.dx, H / 2 + t.dy, { quiet: true });
      if (!thing) continue;
      if (thing.level != null) this.setLevel(thing, t.level ?? 1);
      if (thing.type === 'house' && Array.isArray(t.eggs)) {
        thing.eggs = t.eggs.slice(0, HOUSE_EGGS).map((ms) => performance.now() + clamp(+ms || 0, 0, EGG_MS));
      }
    }
    for (const h of saved.hens) this.addHen(h);
    for (const c of saved.crops) if (this.dirt.has(c.k)) this.plant(c.k, c.age);
    this.makePlayer();
    this.me.seeds = saved.seeds;
    this.me.grain = saved.grain;
    this.setPail(saved.water);
    this.showCarrying();

    this.makeUi();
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
    const { W, H } = this.world;
    const { scene } = this;
    const grass = BABYLON.MeshBuilder.CreateGround('farm-grass', { width: W * 6, height: H * 6 }, scene);
    grass.material = this.mat('#8fc25b');
    grass.parent = this.root;
    grass.position.copyFrom(this.world.at(W / 2 + MORE_LAND_X / 2, H / 2 + MORE_LAND_Y / 2, -1));
    // The dirt squares.
    this.dirtMeshes = new Map();
    for (const k of this.dirt) this.drawDirt(k);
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
        if (x0 < barn.x + barn.w / 2 && x0 + TILE > barn.x - barn.w / 2 && y0 < barn.y + barn.h / 2 && y0 + TILE > barn.y - barn.h / 2) {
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
        if (this.trees.some((t) => !t.down && t.key === k)) continue;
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
    if (back) {
      this.wood += back;
      this.popText(x, y, `+${back} 🪵`);
    }
    this.showStatus();
    this.save();
  }

  // The stream down the left side (fill your pail here), with ripples.
  makeStream() {
    const s = this.stream;
    const top = this.bounds.top - 400;
    const bottom = this.bounds.bottom + 400;
    const water = BABYLON.MeshBuilder.CreateGround('stream', { width: s.right - s.left, height: bottom - top }, this.scene);
    water.material = this.mat('#4aa8e8', '#1b4f7a');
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
    for (let i = Math.floor(bounds.left / TILE) - 2; i * TILE < bounds.right + 3 * TILE; i++) {
      for (let j = Math.floor(bounds.top / TILE) - 3; j * TILE < bounds.bottom + 3 * TILE; j++) {
        const k = this.tileKey(i, j);
        if (this.dirt.has(k) || this.barnTiles.has(k) || this.isWaterTile(i)) continue;
        const { x, y } = this.tileCenter(k);
        if (x > stream.left - 10 && x < yard.left) continue; // (the stream and its bank: the way to the water)
        if (Math.hypot(x - (yard.right - 50), y - (yard.bottom - 40)) < 120) continue; // (round your ship's pad)
        if (tileRandom(i, j, 1) > 0.93 || this.chopped.has(k)) continue; // (thick forest right up to the yard)
        const r = (n) => tileRandom(i, j, n);
        const tree = { key: k, x: x + (r(2) - 0.5) * 20, y: y + (r(3) - 0.5) * 20, size: 95 + r(4) * 55, look: r(5), turn: r(6) };
        this.plantTree(tree);
        this.trees.push(tree);
        this.treeAt.set(k, tree);
      }
    }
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

  // Your ship, parked on its pad at the bottom of the yard (walk onto it: space).
  makeShip() {
    const x = this.yard.right - 50;
    const y = this.yard.bottom - 40;
    const pad = BABYLON.MeshBuilder.CreateCylinder('farm-pad', { diameter: 120, height: 6, tessellation: 24 }, this.scene);
    this.put(pad, '#9aa0b5', 0, 0, 0, this.root);
    pad.position.copyFrom(this.world.at(x, y, 3));
    const ring = BABYLON.MeshBuilder.CreateTorus('farm-pad-ring', { diameter: 124, thickness: 4, tessellation: 40 }, this.scene);
    ring.material = glowMaterial(this.scene, '#7dffb0');
    ring.parent = this.root;
    ring.position.copyFrom(this.world.at(x, y, 7));
    const ship = this.world.spawn('ship', 110);
    ship.parent = this.root;
    ship.position.copyFrom(this.world.at(x, y, 26));
    this.shipSpot = { x, y, r: 70 };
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
    for (const k of this.dirt) {
      const { i, j } = this.tileCenter(k);
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = this.tileKey(i + a, j + b);
        if (this.dirt.has(n) || this.barnTiles.has(n)) continue;
        edges.push(this.edgeKey(i, j, i + a, j + b));
      }
    }
    return edges;
  }

  makeFences(built, gates) {
    this.fences = new Map();
    const edges = new Set(this.fenceEdges());
    const gateEdges = new Set(gates);
    for (const e of built) if (edges.has(e)) this.buildFence(e, { quiet: true, gate: gateEdges.has(e) });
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
    this.fences.set(e, { node, hinge, x: s.x, y: s.y });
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
    this.hint('🚪 Walk through the gate. It closes behind you!');
    this.save();
  }

  updateGates(s) {
    const { me } = this;
    for (const { hinge, x, y } of this.fences.values()) {
      if (!hinge) continue;
      const open = me.h <= OVER_FENCE && Math.hypot(me.x - x, me.y - y) <= GATE_REACH;
      const angle = open ? Math.PI / 2 : 0;
      hinge.rotation.y += clamp(angle - hinge.rotation.y, -8 * s, 8 * s);
    }
  }

  // Going from (x0, y0) to (x1, y1) crosses a built fence section (or the barn)?
  fenceBlocks(x0, y0, x1, y1, useGate = false) {
    const a = this.tileOf(x0, y0);
    const b = this.tileOf(x1, y1);
    if (a.i === b.i && a.j === b.j) return false;
    if (this.barnTiles.has(this.tileKey(b.i, b.j))) return true;
    const blocks = (e) => {
      const fence = this.fences.get(e);
      return !!fence && !(useGate && fence.hinge);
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
      goal: null, doing: null, until: 0, step: Math.random() * 10, taught: 0, hop: 0,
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
    h.node.dispose();
    h.tag.remove();
    h.bubble?.remove();
    this.showStatus();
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

  // Tap the barn: the smartest chicken (that's smart enough) becomes a farmer.
  tapBarn() {
    const smart = this.hens
      .filter((h) => h.age >= 1 && !h.farmer && !h.escaping && h.level >= FARMER_LEVEL)
      .sort((a, b) => b.xp - a.xp)[0];
    if (!smart) {
      const farmers = this.hens.filter((h) => h.farmer).length;
      return this.hint(farmers
        ? `👨‍🌾 ${farmers} farmer${farmers > 1 ? 's' : ''}! Teach another chicken to ⭐${FARMER_LEVEL} for more.`
        : `🎓 Teach a chicken to ⭐${FARMER_LEVEL}, then tap the barn to make a farmer!`, 3200);
    }
    smart.node.setEnabled(true);
    if (smart.goal) smart.goal.busy = null;
    this.wander(smart);
    this.makeFarmerOf(smart);
  }

  wander(h) {
    h.goal = null;
    h.doing = null;
    // Somewhere on the dirt (not up by the barn).
    const spots = [...this.dirt];
    for (let tries = 0; tries < 6; tries++) {
      const c = this.tileCenter(pick(spots));
      if (c.y < this.yard.top + 90) continue;
      h.target = { x: c.x + between(-20, 20), y: c.y + between(-20, 20) };
      return;
    }
    h.target = { x: between(this.yard.left + 30, this.yard.right - 30), y: between(this.yard.top + 110, this.yard.bottom - 30) };
  }

  // Run for the woods! (Through a gap in the fence, if there is one.)
  runAway(h) {
    const a = Math.random() * Math.PI * 2;
    h.target = { x: h.x + Math.cos(a) * 900, y: h.y + Math.abs(Math.sin(a)) * 700 }; // (anywhere but up past the barn)
    h.escaping = true;
    h.goal = null;
    h.doing = null;
    h.restless = 0;
    this.bubble(h, '💨');
    sound.cluck(0.3, 1.5);
  }

  canRun(h, now) {
    return h.age >= 1 && !h.soldier && !h.farmer && !h.escaping && !h.chore
      && now - this.startedAt > RUN_GRACE_MS
      && this.hens.filter((o) => o.age >= 1).length > KEEP_HENS;
  }

  // Farmers: a water bowl or feeder getting low? Go and fill it.
  findChore(h) {
    const low = this.things
      .filter((t) => (t.type === 'water' || t.type === 'food') && t.level < 0.5 && !this.hens.some((o) => o.chore?.thing === t))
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
      [grown && fed && h.level < 5 && Math.random() < 0.25, 'school'],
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
      if (h.doing === 'school') {
        h.xp++;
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
    // Chickens that haven't been to the army get restless...
    if (!h.soldier && !h.farmer && h.age >= 1) h.restless += s / h.runEvery;
    if (h.restless >= 1 && !h.doing && !h.goal && this.canRun(h, now)) this.runAway(h);
    const node = h.node;
    // Jetpack hens hop about in the air.
    const flying = h.level >= 5 && !h.doing;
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
    const dx = h.target.x - h.x;
    const dy = h.target.y - h.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) {
      if (h.escaping) return this.ranAway(h);
      if (h.chore) return this.doChore(h);
      if (h.goal) this.arrive(h, now);
      else this.think(h, now);
      return;
    }
    const speed = (h.escaping ? 135 : h.goal || h.chore ? 95 : 55) * (flying ? 1.6 : 1) * (h.age < 1 ? 0.8 : 1) * s;
    const nx = h.x + dx / d * Math.min(d, speed);
    const ny = h.y + dy / d * Math.min(d, speed);
    // The fence stops them (farmers know the way through).
    if (!h.farmer && this.fenceBlocks(h.x, h.y, nx, ny)) {
      if (h.escaping) {
        h.escaping = false;
        this.bubble(h, '😤');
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
    this.hint(this.fenceCount() < this.fenceTotal()
      ? '🐔💨 A chicken ran away! 🪓 Chop wood and build a 🪵 fence!'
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
      const shown = h.node.isEnabled();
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

  // Put an egg from your basket in a hen house: a chick hatches after a while.
  eggIntoHouse(house) {
    if (this.basket <= 0 || house.eggs.length >= HOUSE_EGGS) return;
    const coming = this.things.reduce((n, t) => n + (t.eggs?.length || 0), 0);
    if (this.hens.length + coming >= MAX_HENS) return this.hint('🐔 The farm is full of chickens!');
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
    // An axe, out while you chop.
    const axe = new BABYLON.TransformNode('axe', this.scene);
    axe.parent = m.arms[1];
    axe.position.set(0, -17, 3);
    this.put(BABYLON.MeshBuilder.CreateBox('axe-handle', { width: 2, height: 2, depth: 16 }, this.scene), '#8a5a32', 0, 0, 6, axe);
    this.put(BABYLON.MeshBuilder.CreateBox('axe-head', { width: 2, height: 8, depth: 6 }, this.scene), '#b8bec9', 0, 3, 13, axe);
    axe.setEnabled(false);
    // A pickaxe, out while you dig.
    const pickaxe = new BABYLON.TransformNode('pickaxe', this.scene);
    pickaxe.parent = m.arms[1];
    pickaxe.position.set(0, -17, 3);
    this.put(BABYLON.MeshBuilder.CreateBox('pick-handle', { width: 2, height: 2, depth: 17 }, this.scene), '#8a5a32', 0, 0, 6, pickaxe);
    const head = this.put(BABYLON.MeshBuilder.CreateBox('pick-head', { width: 2, height: 2.4, depth: 18 }, this.scene), '#8d96a8', 0, 0, 14, pickaxe);
    head.rotation.x = Math.PI / 2;
    pickaxe.setEnabled(false);
    this.me = {
      model: m, pail, sack, pouch, axe, pick: pickaxe, water: 0, waterSource: null, seeds: 0, grain: 0, dig: null,
      x: this.shipSpot.x - 100, y: this.shipSpot.y - 10, h: 0, vh: 0, fuel: 1,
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
    const tree = this.treeAt.get(this.tileKey(i, j));
    return !!tree && !tree.down;
  }

  canStep(x0, y0, x1, y1) {
    if (this.inForest(x1, y1) && !this.inForest(x0, y0)) return false; // (not even on the jetpack: the trees are too tall)
    if (this.me.h > OVER_FENCE) return true; // (flying over fences and buildings)
    return this.walkable(x1, y1) && !this.fenceBlocks(x0, y0, x1, y1, true);
  }

  updateMe(now, s) {
    const me = this.me;
    const jet = me.jetBtn || me.twoFinger != null;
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
    let goal = me.target;
    if (me.finger) goal = this.world.toBoard(me.finger.x, me.finger.y);
    const dx = goal ? goal.x - me.x : 0;
    const dy = goal ? goal.y - me.y : 0;
    const dist = Math.hypot(dx, dy);
    me.moving = dist > 6;
    if (me.moving) {
      const speed = Math.min((me.h > 0 ? JET_SPEED : WALK_SPEED * (me.water > 0 ? 0.85 : 1)), dist * 5) * s;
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
      } else if (this.fenceBlocks(me.x, me.y, nx, ny, true) && me.h <= OVER_FENCE && now > me.fenceHintAt) {
        me.fenceHintAt = now + 5000;
        this.hint('🪵 Build a gate here or hold 🚀 Jetpack to hop over.');
      }
      me.step += s * (me.h > 0 ? 4 : 12);
    } else if (!me.finger) {
      me.target = null;
    }
    this.placeMe();
    if (me.h < 20) this.touchThings();
    else me.coop = null;
  }

  // ---------- Grain ----------

  // The square under you, if you could plant seeds there.
  plantSpot() {
    const me = this.me;
    const { i, j } = this.tileOf(me.x, me.y);
    const k = this.tileKey(i, j);
    if (!this.dirt.has(k) || this.crops.has(k)) return null;
    const c = this.tileCenter(k);
    if (this.things.some((t) => Math.hypot(t.x - c.x, t.y - c.y) < t.r + 20)) return null;
    if (Math.hypot(c.x - this.shipSpot.x, c.y - this.shipSpot.y) < this.shipSpot.r + 30) return null;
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

  // Chop chop chop... timber! Wood for fences.
  startChop(target) {
    const me = this.me;
    me.chop = target.k && this.crops.get(target.k) === target ? { crop: target, t0: performance.now(), hits: 0 } : { tree: target, t0: performance.now(), hits: 0 };
    me.target = null;
    me.finger = null;
    me.heading = Math.atan2(target.x - me.x, -(target.y - me.y));
    me.axe.setEnabled(true);
  }

  chopping(now) {
    const me = this.me;
    const c = me.chop;
    const t = (now - c.t0) / CHOP_MS;
    me.moving = false;
    this.placeMe();
    me.model.arms[1].rotation.set(-Math.PI / 2 - Math.sin(t * Math.PI * 6) * 0.9, 0, 0);
    const hits = Math.floor(t * 3);
    const what = c.tree || c.crop;
    if (hits > c.hits) {
      c.hits = hits;
      sound.drum(false, 0.45);
      this.world.burst(what.x, what.y, { count: 5, color: c.crop ? '#f0c64a' : '#c79a5e', size: [3, 7], dist: [15, 40], ms: 350, h: c.crop ? 12 : 25 });
      if (c.tree) c.tree.node.rotation.z = (hits % 2 ? 1 : -1) * 0.05;
    }
    if (t < 1) return;
    me.chop = null;
    me.axe.setEnabled(false);
    if (c.crop) {
      if (!this.crops.has(c.crop.k)) return;
      this.harvest(c.crop);
      me.grain = Math.min(GRAIN_CARRY, me.grain + 1);
      this.showCarrying();
      this.popText(c.crop.x, c.crop.y, '+1 🌾');
      this.hint('🌾 Got hay! Take it to a feeder.');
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
    this.wood += WOOD_PER_TREE;
    this.popText(tree.x, tree.y, `+${WOOD_PER_TREE} 🪵`);
    this.showStatus();
    this.save();
  }

  // What you're carrying shows on you (and in the counts at the top).
  showCarrying() {
    const me = this.me;
    me.sack.setEnabled(me.grain > 0);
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
    m.arms[1].rotation.set(me.grain ? -Math.PI + 0.4 : swing, 0, 0); // (holding the grain on the shoulder)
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
    const toShip = Math.hypot(me.x - this.shipSpot.x, me.y - this.shipSpot.y);
    if (toShip > this.shipSpot.r + 50) me.shipArmed = true;
    if (me.shipArmed && toShip < this.shipSpot.r * 0.55 && !this.leaving) {
      this.leaving = true;
      this.hint('🚀 Off to space!');
      sound.boom(0.3);
      setTimeout(() => this.onBack(), 300);
      return;
    }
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
      if (t.type === 'food' && me.grain > 0 && t.level < 0.99) {
        me.grain--;
        this.showCarrying();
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
    const coop = this.coopAtDoor(me.x, me.y);
    if (coop && coop !== me.coop && this.basket > 0) {
      if (coop.eggs.length >= HOUSE_EGGS) this.hint('🥚 This hen house is full. Try again after a chick hatches.');
      else this.eggIntoHouse(coop);
    }
    me.coop = coop;
  }

  // What the big button next to you does right now (or nothing).
  nearbyAction(now) {
    return this.nearbyActions(now)[0] || null;
  }

  // Everything you could do where you're standing, most useful first.
  nearbyActions(now) {
    const me = this.me;
    if (me.h >= 20 || me.chop || me.dig) return [];
    const list = [];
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
    if (closestFence && !this.fences.get(closestFence).hinge) {
      list.push({ label: '🚪 Build gate', go: () => this.buildGate(closestFence) });
    }
    const crop = this.ripeCropNear(me.x, me.y, 70);
    if (crop) {
      list.push(me.grain < GRAIN_CARRY
        ? { label: '🪓 Cut hay', go: () => this.startChop(crop) }
        : { label: '🌾 Hands full!', off: true });
    }
    const tree = this.trees.filter((t) => !t.down && Math.hypot(t.x - me.x, t.y - me.y) < CHOP_REACH)
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
    if (tree) list.push({ label: '🪓 Chop tree', go: () => this.startChop(tree) });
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
    const hen = this.hens
      .filter((h) => h.node.isEnabled() && h.age >= 1 && !h.escaping && Math.hypot(h.x - me.x, h.y - me.y) < REACH + 10)
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
    if (hen) {
      if (hen.level >= 5) list.push({ label: '⭐ So smart!', off: true });
      else if (now - hen.taught < TEACH_WAIT) list.push({ label: '📚 Learning...', off: true });
      else list.push({ label: `🎓 Teach (⭐${hen.level})`, go: () => this.teach(hen) });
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
      .filter((h) => h.age >= 1 && !h.soldier && !h.farmer && !h.escaping && !h.chore && h.node.isEnabled())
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

  teach(h) {
    h.taught = performance.now();
    h.xp++;
    this.bubble(h, '📖');
    this.world.burst(h.x, h.y, { count: 8, color: '#9fd0ff', size: [4, 8], dist: [20, 50], ms: 500, h: 50 });
    sound.cluck(0.25, 1.3);
    const next = LEVEL_XP[h.level];
    if (h.xp < next) this.hint(`📚 ${next - h.xp} more to ⭐${h.level + 1}!`);
    this.levelUp(h);
    this.save();
  }

  // ---------- Every frame ----------

  update(now, dt) {
    const s = dt / 1000;
    this.updateMe(now, s);
    this.updateGates(s);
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
  followMe(s) {
    const { world, me, bounds } = this;
    const { W, H } = world;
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
    this.onDown = (e) => {
      const p = toScreen(e);
      const q = this.world.toBoard(p.x, p.y);
      if (this.tool) {
        // Tapped yourself: put the tool away and walk again.
        const you = this.world.toScreen(me.x, me.y, me.h + 45);
        if (Math.hypot(p.x - you.x, p.y - you.y) < 60) return this.pickTool(null);
        return this.buildAt(q);
      }
      // A second finger while one walks you: the jetpack.
      if (me.finger && me.pointerId !== e.pointerId && e.pointerType !== 'mouse') {
        me.twoFinger = e.pointerId;
        return;
      }
      // Tapped the barn: make a farmer.
      const b = this.barn;
      if (Math.abs(q.x - b.x) < b.w / 2 && q.y > b.y - b.h / 2 - 40 && q.y < b.y + b.h / 2 + 10) return this.tapBarn();
      // Tapped a tree: walk over to it and chop it down.
      const tree = !this.coopAtDoor(q.x, q.y) && !this.cropAt(q.x, q.y) && this.treeTapped(q, p);
      if (tree) return this.goChop(tree);
      me.pendingChop = null;
      me.pointerId = e.pointerId;
      me.finger = p;
      me.pressed = { t: performance.now(), p };
      me.target = null;
    };
    this.onMove = (e) => {
      if (me.pointerId === e.pointerId && me.finger) me.finger = toScreen(e);
    };
    this.onUp = (e) => {
      if (me.twoFinger === e.pointerId) me.twoFinger = null;
      if (me.pointerId !== e.pointerId) return;
      const p = toScreen(e);
      const quick = me.pressed && performance.now() - me.pressed.t < TAP_MS && Math.hypot(p.x - me.pressed.p.x, p.y - me.pressed.p.y) < 30;
      me.target = quick ? this.world.toBoard(p.x, p.y) : null; // (a tap: walk there)
      me.finger = null;
      me.pointerId = null;
      me.twoFinger = null;
    };
    this.stage.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);
  }

  buildAt({ x, y }) {
    if (this.tool === 'fence') return this.fenceAt(x, y);
    if (this.tool === 'tidy') {
      const t = this.thingAt(x, y);
      if (t) {
        this.remove(t);
        this.save();
        return;
      }
      const e = [...this.fences.keys()].find((f) => {
        const s = this.edgeSpot(f);
        return Math.hypot(s.x - x, s.y - y) < 40;
      });
      if (e) {
        this.removeFence(e);
        this.wood++;
        this.showStatus();
        this.save();
      }
      return;
    }
    const r0 = TOOL[this.tool].r;
    if (!this.onDirt(x, y, r0)) return this.hint('Build it on the dirt! 🟫 (⛏️ Dig more dirt by the grass)', 3000);
    if (this.things.length >= MAX_THINGS) return this.hint('The farm is full! Tidy 🧹 something first.');
    const r = TOOL[this.tool].r;
    if (Math.hypot(x - this.shipSpot.x, y - this.shipSpot.y) < this.shipSpot.r + r) return this.hint("That's where your ship is parked! 🚀");
    if (this.things.find((t) => Math.hypot(t.x - x, t.y - y) < t.r + r - 6)) return this.hint('Too close! Pick another spot.');
    if ([...this.crops.values()].some((c) => Math.hypot(c.x - x, c.y - y) < r + 25)) return this.hint('🌱 That spot is planted! Pick another spot.');
    if (SOLID.has(this.tool) && Math.hypot(x - this.me.x, y - this.me.y) < r + 20) return this.hint("You're standing there! 🧍");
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
    if (this.wood < 1) return this.hint('🪓 You need wood! Walk to a tree and chop it.', 3000);
    this.wood--;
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
      b.innerHTML = `<div class="farm-tool-icon">${t.icon}</div><div class="farm-tool-name">${t.name}</div>`;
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
    else if (key === 'fence') this.hint(`🪵 Tap the edge of the dirt: one wood each (you have ${this.wood}). Tap yourself to walk.`, 3500);
    else if (key) this.hint(`Tap the yard to put a ${TOOL[key].name} ${TOOL[key].icon} (tap yourself to walk)`);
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
      part('🥚', this.basket, 'Eggs'), part('🪵', this.wood, 'Wood'),
      this.me?.seeds ? part('🌱', this.me.seeds, 'Seeds') : '', this.me?.grain ? part('🌾', this.me.grain, 'Hay') : '',
      '<span class="farm-gap"></span>',
      part('🐔', hens, 'Chickens'), part('🎖️', soldiers, 'Army chickens'), part('👨‍🌾', farmers, 'Farmer chickens'),
      chicks ? part('🐣', chicks, 'Chicks') : '',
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
        wood: this.wood,
        hens: this.hens.map((h) => ({
          color: h.color, xp: h.xp, age: Math.round(h.age * 100) / 100,
          ...(h.soldier ? { soldier: true } : {}), ...(h.farmer ? { farmer: true } : {}),
        })),
        things: this.things.map((t) => ({
          type: t.type, dx: Math.round(t.x - W / 2), dy: Math.round(t.y - H / 2),
          ...(t.level != null ? { level: Math.round(t.level * 100) / 100 } : {}),
          ...(t.eggs?.length ? { eggs: t.eggs.map((at) => Math.max(0, Math.round(at - now))) } : {}),
        })),
        fences: [...this.fences.keys()],
        gates: [...this.fences].filter(([, fence]) => fence.hinge).map(([e]) => e),
        dug: [...this.dirt].filter((k) => !this.startDirt.has(k)),
        chopped: [...this.chopped].filter((k) => !this.dirt.has(k)), // (dug squares never grow trees anyway)
        crops: [...this.crops.values()].map((c) => ({ k: c.k, age: c.wateredAt === null ? null : Math.round(now - c.wateredAt) })),
        seeds: this.me?.seeds || 0,
        grain: this.me?.grain || 0,
        water: this.me?.water || 0,
      }));
    } catch { /* no storage: not remembered */ }
  }

  destroy() {
    this.save();
    this.stopFrame();
    this.stage.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onUp);
    clearTimeout(this.hintTimer);
    this.root.dispose(false, true);
    for (const m of Object.values(this.mats)) m.dispose();
    this.scene.clearColor = this.previousClear;
    [this.sun.intensity, this.sky.intensity] = this.oldLight;
    this.world.cameraX = 0;
    this.world.cameraY = 0;
    this.world.setTilt(0);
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
  })) : [];
  if (!s) while (hens.length < 5) hens.push({ color: hens.length, xp: 0, age: 1 }); // (the five you rescued)
  if (!hens.length) hens.push({ color: 0, xp: 0, age: 1 }, { color: 1, xp: 0, age: 1 }); // (never an empty farm)
  return {
    basket: Number.isFinite(s?.basket) ? s.basket : 0,
    wood: (Number.isFinite(s?.wood) ? s.wood : 0) + oldFences,
    hens,
    // (Old fence pieces don't carry over: fences go round the edge now.)
    things: Array.isArray(s?.things)
      ? s.things.filter((t) => TOOL[t?.type]?.r && Number.isFinite(t.dx) && Number.isFinite(t.dy)).slice(0, MAX_THINGS)
      : null,
    fences: s?.v === 4 && Array.isArray(s.fences) ? s.fences.filter((e) => typeof e === 'string') : [],
    gates: s?.v === 4 && Array.isArray(s.gates) ? s.gates.filter((e) => typeof e === 'string') : [],
    dug: s?.v === 4 && Array.isArray(s.dug) ? s.dug.filter((k) => typeof k === 'string' && /^-?\d+,-?\d+$/.test(k)) : [],
    crops: s?.v === 4 && Array.isArray(s.crops)
      ? s.crops.filter((c) => typeof c?.k === 'string' && /^-?\d+,-?\d+$/.test(c.k))
        .map((c) => ({ k: c.k, age: c.age == null ? null : clamp(+c.age || 0, 0, GROW_GRAIN_MS) }))
      : [],
    seeds: s?.v === 4 ? clamp(+s.seeds || 0, 0, SEED_BAG) : 0,
    grain: s?.v === 4 ? clamp(+s.grain || 0, 0, GRAIN_CARRY) : 0,
    water: s?.v === 4 ? clamp(+s.water || 0, 0, 1) : 0,
    chopped: s?.v === 4 && Array.isArray(s.chopped) ? s.chopped.filter((k) => typeof k === 'string' && /^-?\d+,-?\d+$/.test(k)) : [],
  };
}
