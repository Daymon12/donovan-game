// Chicken Planet: the chickens' farm.
//
// You're on foot (with your jetpack). Hold a finger on the ground to walk to
// it, or tap a spot to walk there; a second finger (or 🚀 Jetpack) flies.
//
// Look after the chickens:
//   💧 Walk into the stream to fill your pail, then walk to a water bowl to pour it.
//   🌾 Grab a feed sack from the pile by the barn, then walk to a feeder to fill it.
//   🥚 Hens that have food and water lay eggs in the nests. Walk over an egg
//      to put it in your basket.
//   🐣 Stand by an empty nest and press "Hatch": the egg hatches into a chick,
//      and the chick grows up into a hen.
//   🎓 Make them smarter: stand by a hen and press "Teach", or build a
//      School (hens with food and water go and study). Each level is an upgrade:
//        ⭐2 👓 Glasses   - lays eggs twice as fast
//        ⭐3 🎓 Cap       - brings its eggs to your basket by itself
//        ⭐4 🎒 Backpack  - gets hungry and thirsty half as fast
//        ⭐5 🚀 Jetpack   - flies about, and lays golden eggs (worth 3)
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
const REACH = 62;          // walk this close to something to use it
const TAP_MS = 280;

// The chickens.
const EGG_MS = 15000;      // an egg in a nest hatches after this long
const GROW_MS = 60000;     // a chick grows up in this long
const SIPS = 12;           // a full bowl / feeder lasts this many drinks / meals
const LEVEL_XP = [0, 3, 7, 12, 18]; // XP to reach level 1, 2, 3, 4, 5
const TEACH_WAIT = 8000;   // teach the same hen again after this long
const UPGRADES = {
  2: '👓 Glasses: lays eggs twice as fast!',
  3: '🎓 Cap: brings its eggs to your basket!',
  4: '🎒 Backpack: not hungry so often!',
  5: '🚀 Jetpack: flies, and lays golden eggs!',
};

const TOOLS = [
  { key: 'house', icon: '🏠', name: 'Hen House', r: 58 },
  { key: 'nest', icon: '🪺', name: 'Nest', r: 30 },
  { key: 'food', icon: '🌾', name: 'Feeder', r: 32 },
  { key: 'water', icon: '💧', name: 'Water', r: 32 },
  { key: 'school', icon: '🏫', name: 'School', r: 56 },
  { key: 'flowers', icon: '🌻', name: 'Flowers', r: 30 },
  { key: 'fence', icon: '🪵', name: 'Fence', r: 40 },
  { key: 'tidy', icon: '🧹', name: 'Tidy' },
];
const TOOL = Object.fromEntries(TOOLS.map((t) => [t.key, t]));
const SOLID = new Set(['house', 'school']); // you walk round these

const between = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function chickenFarmScreen(world, ui, onBack) {
  const farm = new ChickenFarm(world, ui, onBack);
  return () => farm.destroy();
}

class ChickenFarm {
  constructor(world, ui, onBack) {
    this.world = world;
    this.ui = ui;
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
    this.sacks = { x: W / 2 - 150, y: this.yard.top + 20 };

    this.root = new BABYLON.TransformNode('chicken-farm', scene);
    this.mats = {};
    this.things = [];
    this.hens = [];
    this.eggs = [];
    this.tool = null;

    const saved = load();
    this.basket = saved.basket;

    this.makeGround();
    this.makeStream();
    this.makeTrees();
    this.makeBarn();
    this.makeSacks();
    this.makeShip();
    const things = saved.things || this.starterThings();
    for (const t of things) {
      const thing = this.build(t.type, W / 2 + t.dx, H / 2 + t.dy, { quiet: true });
      if (!thing) continue;
      if (thing.level != null) this.setLevel(thing, t.level ?? 1);
      if (t.hatchIn != null) this.startHatch(thing, t.hatchIn);
    }
    for (const h of saved.hens) this.addHen(h);
    this.makePlayer();

    this.makeUi(onBack);
    this.stopFrame = world.onFrame((now, dt) => this.update(now, dt));
    this.listen();
  }

  // ---------- The farm ----------

  mat(color, emissive = null, alpha = 1) {
    const key = color + (emissive || '') + alpha;
    if (!this.mats[key]) {
      const m = new BABYLON.StandardMaterial('farm-' + key, this.scene);
      m.diffuseColor = hex(color);
      m.specularColor = new BABYLON.Color3(0.05, 0.05, 0.05);
      if (emissive) m.emissiveColor = hex(emissive);
      m.alpha = alpha;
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
    const grass = BABYLON.MeshBuilder.CreateGround('farm-grass', { width: W * 4, height: H * 5 }, scene);
    grass.material = this.mat('#8fc25b');
    grass.parent = this.root;
    grass.position.set(0, -1, 0);
    // The dirt yard in the middle.
    const y = this.yard;
    const yard = BABYLON.MeshBuilder.CreateGround('farm-yard', { width: y.right - y.left + 40, height: y.bottom - y.top + 60 }, scene);
    yard.material = this.mat('#c9a46b');
    yard.parent = this.root;
    yard.position.copyFrom(this.world.at((y.left + y.right) / 2, (y.top + y.bottom) / 2, 0));
    // Some tufts of grass on the yard, so it isn't flat brown.
    for (let i = 0; i < 26; i++) {
      const tuft = BABYLON.MeshBuilder.CreateCylinder('tuft', { diameterTop: 0, diameterBottom: 9, height: 8, tessellation: 5 }, scene);
      this.put(tuft, pick(['#6fa346', '#7fb552', '#5e9640']), 0, 0, 0, this.root);
      tuft.position.copyFrom(this.world.at(between(y.left, y.right), between(y.top, y.bottom), 4));
    }
  }

  // The stream down the left side (fill your pail here), with ripples.
  makeStream() {
    const { H } = this.world;
    const s = this.stream;
    const top = this.view.top - 200;
    const bottom = H + 200;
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
    const { H } = this.world;
    const { view, yard, stream } = this;
    const shades = TREE_GREENS.map((c) => this.mat(c));
    const kinds = ['pine', 'pine', 'pineCrooked'];
    const spots = [];
    for (let y = view.top - 40; y <= H + 60; y += 62) {
      for (let x = view.left - 40; x < stream.left - 30; x += 64) spots.push([x, y]);
      for (let x = view.right + 40; x > yard.right + 50; x -= 66) spots.push([x, y]);
    }
    for (let x = stream.right + 20; x <= yard.right + 30; x += 70) spots.push([x, view.top - 20]); // behind the barn
    for (const [x, y] of spots) {
      const tree = this.world.spawn(pick(kinds), between(95, 150), { by: 'height' });
      tree.parent = this.root;
      tree.position.copyFrom(this.world.at(x + between(-14, 14), y + between(-16, 16), 0));
      tree.rotation.y = Math.random() * Math.PI * 2;
      const shade = pick(shades);
      for (const mesh of tree.getChildMeshes()) mesh.material = shade;
    }
  }

  // The big red barn at the top of the yard.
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
      const sack = this.makeSack();
      sack.parent = node;
      sack.position.set(x, y, z);
      sack.rotation.y = i * 0.6;
    });
  }

  makeSack() {
    const node = new BABYLON.TransformNode('sack', this.scene);
    const bag = BABYLON.MeshBuilder.CreateSphere('sack', { diameter: 28, segments: 8 }, this.scene);
    this.put(bag, '#d8c08a', 0, 13, 0, node);
    bag.scaling.set(0.9, 1.1, 0.7);
    this.put(BABYLON.MeshBuilder.CreateCylinder('sack-top', { diameter: 10, height: 8, tessellation: 8 }, this.scene), '#b89a5e', 0, 28, 0, node);
    this.put(BABYLON.MeshBuilder.CreateBox('sack-label', { width: 12, height: 9, depth: 1 }, this.scene), '#f0c64a', 0, 14, -9.5, node);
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

  // Your ship, parked on its pad at the bottom of the yard.
  makeShip() {
    const x = this.yard.right - 50;
    const y = this.yard.bottom - 40;
    const pad = BABYLON.MeshBuilder.CreateCylinder('farm-pad', { diameter: 120, height: 6, tessellation: 24 }, this.scene);
    this.put(pad, '#9aa0b5', 0, 0, 0, this.root);
    pad.position.copyFrom(this.world.at(x, y, 3));
    const ship = this.world.spawn('ship', 110);
    ship.parent = this.root;
    ship.position.copyFrom(this.world.at(x, y, 26));
    this.shipSpot = { x, y, r: 70 };
  }

  // What a new farm starts with: water, food and two nests.
  starterThings() {
    const { W, H } = this.world;
    const { yard } = this;
    const at = (type, x, y, level) => ({ type, dx: x - W / 2, dy: y - H / 2, level });
    return [
      at('water', yard.right - 90, yard.top + 210, 1),
      at('food', W / 2 + 80, yard.top + 140, 1),
      at('nest', yard.left + 60, yard.top + 250),
      at('nest', yard.left + 60, yard.top + 340),
    ];
  }

  // ---------- Things you build ----------

  build(type, x, y, { quiet = false } = {}) {
    const tool = TOOL[type];
    if (!tool?.r) return null;
    x = clamp(x, this.yard.left + tool.r, this.yard.right - tool.r);
    y = clamp(y, this.yard.top + 60 + tool.r, this.yard.bottom - tool.r);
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

  make_house(node) {
    const s = this.scene;
    this.put(BABYLON.MeshBuilder.CreateBox('house', { width: 80, height: 50, depth: 60 }, s), '#d8a24a', 0, 25, 0, node);
    const roof = BABYLON.MeshBuilder.CreateCylinder('house-roof', { diameter: 66, height: 92, tessellation: 3 }, s);
    this.put(roof, '#b8352b', 0, 62, 0, node);
    roof.rotation.set(0, 0, Math.PI / 2);
    this.put(BABYLON.MeshBuilder.CreateBox('house-door', { width: 22, height: 26, depth: 2 }, s), '#4a2e1c', 0, 13, -31, node);
    const ramp = BABYLON.MeshBuilder.CreateBox('house-ramp', { width: 18, height: 2, depth: 28 }, s);
    this.put(ramp, '#a77a45', 0, 5, -42, node);
    ramp.rotation.x = -0.35;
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

  make_fence(node) {
    const s = this.scene;
    for (const x of [-36, -12, 12, 36]) {
      this.put(BABYLON.MeshBuilder.CreateBox('post', { width: 6, height: 30, depth: 6 }, s), '#8a5a32', x, 15, 0, node);
    }
    for (const y of [10, 22]) {
      this.put(BABYLON.MeshBuilder.CreateBox('rail', { width: 82, height: 4, depth: 3 }, s), '#a77a45', 0, y, 0, node);
    }
  }

  remove(thing) {
    this.things.splice(this.things.indexOf(thing), 1);
    if (thing.egg) this.dropEgg(thing.egg);
    for (const hen of this.hens) {
      if (hen.goal !== thing) continue;
      hen.node.setEnabled(true);
      this.wander(hen);
    }
    this.world.burst(thing.x, thing.y, { count: 8, color: '#d9c7a0', size: [5, 10], dist: [20, 60], ms: 400, h: 15 });
    thing.alert?.remove();
    const node = thing.node;
    this.world.animate(200, (t) => node.scaling.setAll(1 - t), () => node.dispose(false, false));
  }

  thingAt(x, y) {
    return this.things.find((t) => Math.hypot(t.x - x, t.y - y) < t.r + 12);
  }

  // ---------- Chickens ----------

  // saved: { color, xp, age } (age < 1: still a chick).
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
      gear: {},
    };
    h.parts = node.getChildMeshes().filter((m) => ['henBody', 'henTail', 'henHead'].includes(m.name)).map((m) => m.material);
    this.paintHen(h);
    this.levelUp(h, true);
    this.wander(h);
    this.hens.push(h);
    this.placeHen(h);
    h.tag = el('div', 'farm-tag');
    this.ui.append(h.tag);
    return h;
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
    if (!quiet && level > before) {
      this.world.burst(h.x, h.y, { count: 22, color: '#ffe066', size: [6, 12], dist: [40, 120], ms: 800, h: 40 });
      sound.bawk(0.3, 1.3);
      this.hint(`⭐ Level ${level}! ${UPGRADES[level]}`, 3500);
      this.save();
    }
  }

  addGear(h, level) {
    if (h.gear[level]) return;
    const s = this.scene;
    const n = h.node;
    const add = (mesh, color, x, y, z) => {
      mesh.material = this.mat(color);
      mesh.parent = n;
      mesh.position.set(x, y, z);
      return mesh;
    };
    if (level === 2) {
      for (const x of [-3, 3]) {
        const lens = add(BABYLON.MeshBuilder.CreateTorus('glasses', { diameter: 4.2, thickness: 0.9, tessellation: 12 }, s), '#222222', x, 25.5, 10.6);
        lens.rotation.x = Math.PI / 2;
      }
      add(BABYLON.MeshBuilder.CreateBox('glasses-bridge', { width: 2, height: 0.7, depth: 0.7 }, s), '#222222', 0, 25.6, 11);
    } else if (level === 3) {
      add(BABYLON.MeshBuilder.CreateBox('cap', { width: 12, height: 1.4, depth: 12 }, s), '#1d1d2e', 0, 30.5, 6).rotation.y = Math.PI / 4;
      add(BABYLON.MeshBuilder.CreateCylinder('cap-base', { diameter: 7, height: 3, tessellation: 10 }, s), '#1d1d2e', 0, 29, 6);
      add(BABYLON.MeshBuilder.CreateBox('tassel', { width: 0.8, height: 5, depth: 0.8 }, s), '#f0c64a', 5, 28.5, 6);
    } else if (level === 4) {
      add(BABYLON.MeshBuilder.CreateBox('backpack', { width: 10, height: 9, depth: 5 }, s), '#e0322a', 0, 16, -9);
    } else if (level === 5) {
      add(BABYLON.MeshBuilder.CreateBox('hen-jet', { width: 9, height: 10, depth: 4 }, s), '#8a8f9c', 0, 15, -12);
      const flame = BABYLON.MeshBuilder.CreateCylinder('hen-flame', { diameterTop: 4, diameterBottom: 0, height: 9, tessellation: 8 }, s);
      flame.material = glowMaterial(s, '#ff9a2e');
      flame.parent = n;
      flame.position.set(0, 7, -12);
      h.flame = flame;
    }
    h.gear[level] = true;
  }

  wander(h) {
    h.goal = null;
    h.doing = null;
    h.target = {
      x: between(this.yard.left + 30, this.yard.right - 30),
      y: between(this.yard.top + 110, this.yard.bottom - 30),
    };
  }

  // What a hen wants to do next.
  think(h, now) {
    const free = (t) => !t.busy && (t.level == null || t.level > 0.01) && !(t.type === 'nest' && (t.egg || t.hatch));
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
      h.goal = t;
      h.doing = null;
      t.busy = h;
      const a = Math.random() * Math.PI * 2;
      const d = type === 'nest' ? 0 : t.r + 10;
      h.target = type === 'house' || type === 'school'
        ? { x: t.x, y: t.y + t.r - 10 }
        : { x: t.x + Math.cos(a) * d, y: t.y + Math.sin(a) * d * 0.7 };
      return;
    }
    // Hungry or thirsty with nothing to eat or drink: sad.
    if (h.hunger > 0.9 || h.thirst > 0.9) this.bubble(h, h.thirst > h.hunger ? '😢💧' : '😢🌾');
    this.wander(h);
    h.until = now + between(400, 2500); // (stand about a moment first)
    h.doing = 'idle';
  }

  // Got there: do the thing.
  arrive(h, now) {
    const t = h.goal;
    if (!t || !this.things.includes(t) || (t.level != null && t.level <= 0.01)) {
      if (t) t.busy = null;
      return this.think(h, now);
    }
    const say = { food: '🌾', water: '💧', nest: '🥚', flowers: '💛', house: '💤', school: '📚' }[t.type];
    h.doing = t.type;
    h.until = now + { food: 2600, water: 2000, nest: 3200, flowers: 1800, house: 3500, school: 4000 }[t.type];
    this.bubble(h, say);
    if (t.type === 'house' || t.type === 'school') h.node.setEnabled(false);
    if (t.type === 'flowers') this.world.burst(h.x, h.y, { count: 6, color: '#ff8fc0', size: [4, 8], dist: [20, 50], ms: 700, h: 40 });
    sound.cluck(0.12, 1.1);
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
    if (h.doing === 'house' || h.doing === 'school') {
      h.node.setEnabled(true);
      h.y = (here ? t.y : h.y) + 50;
      if (h.doing === 'school') {
        h.xp++;
        this.bubble(h, '🎓');
        this.levelUp(h);
      }
    }
    if (h.doing === 'nest' && here && !t.egg && !t.hatch) {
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
    // Jetpack hens hop about in the air.
    const flying = h.level >= 5 && !h.doing;
    h.hop += ((flying ? 40 + Math.sin(now / 400 + h.step) * 12 : 0) - h.hop) * Math.min(1, s * 3);
    if (h.flame) {
      h.flame.setEnabled(h.hop > 5);
      h.flame.scaling.y = 0.8 + Math.random() * 0.5;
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
      if (h.goal) this.arrive(h, now);
      else this.think(h, now);
      return;
    }
    const speed = (h.goal ? 95 : 55) * (flying ? 1.6 : 1) * (h.age < 1 ? 0.8 : 1) * s;
    h.x += dx / d * Math.min(d, speed);
    h.y += dy / d * Math.min(d, speed);
    h.step += s * 14;
    node.rotation.y = Math.atan2(dx, -dy);
    node.rotation.z = flying ? 0 : Math.sin(h.step) * 0.15;
    node.rotation.x = 0;
    this.placeHen(h);
    if (!flying) node.position.y += Math.abs(Math.sin(h.step)) * 3;
  }

  // A little picture over a hen's head (what it's doing).
  bubble(h, text) {
    if (!h.bubble) {
      h.bubble = el('div', 'farm-bubble');
      this.ui.append(h.bubble);
    }
    h.bubble.textContent = text;
    h.bubbleUntil = performance.now() + 1600;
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
      const tag = h.age < 1 ? '🐣' : h.level > 1 ? `⭐${h.level}` : '';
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
    sound.clap(0.3);
    this.showStatus();
    this.save();
  }

  // Put an egg from your basket in a nest: it hatches after a while.
  startHatch(nest, ms = EGG_MS) {
    const egg = BABYLON.MeshBuilder.CreateSphere('hatch-egg', { diameter: 16, segments: 10 }, this.scene);
    egg.material = this.mat('#fff2d6', '#3a352c');
    egg.scaling.set(0.85, 1.15, 0.85);
    egg.parent = nest.node;
    egg.position.set(0, 14, 0);
    nest.hatch = { egg, at: performance.now() + ms };
  }

  updateHatching(now) {
    for (const t of this.things) {
      if (!t.hatch) continue;
      const left = t.hatch.at - now;
      t.hatch.egg.rotation.z = left < 4000 ? Math.sin(now / 60) * 0.25 : 0; // wobbles when it's nearly time
      if (left > 0) continue;
      t.hatch.egg.dispose();
      t.hatch = null;
      if (this.hens.length >= MAX_HENS) {
        this.hint('🐔 The farm is full of chickens!');
        continue;
      }
      const chick = this.addHen({ age: 0, color: Math.floor(Math.random() * HEN_COLORS.length) }, t.x, t.y + 26);
      this.world.burst(t.x, t.y, { count: 18, color: '#fff0a0', size: [6, 12], dist: [40, 110], ms: 700, h: 30 });
      sound.bawk(0.3, 1.5);
      this.bubble(chick, '🐣');
      this.hint('🐣 Peep! A chick hatched!');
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
    const sack = this.makeSack();
    sack.parent = m;
    sack.position.set(6, 40, -2);
    sack.scaling.setAll(0.6);
    sack.rotation.z = -Math.PI / 2.4;
    sack.setEnabled(false);
    this.me = {
      model: m, pail, sack, full: false, hasSack: false,
      x: this.shipSpot.x - 90, y: this.shipSpot.y, h: 0, vh: 0, fuel: 1,
      heading: Math.PI, step: 0, moving: false, finger: null, target: null, jetBtn: false, twoFinger: null,
    };
    this.placeMe();
  }

  walkable(x, y) {
    const b = this.barn;
    if (Math.abs(x - b.x) < b.w / 2 + 14 && y > b.y - b.h / 2 - 14 && y < b.y + b.h / 2 + 14) return false;
    return !this.things.some((t) => SOLID.has(t.type) && Math.hypot(t.x - x, t.y - y) < t.r);
  }

  updateMe(now, s) {
    const me = this.me;
    const jet = me.jetBtn || me.twoFinger != null;
    if (jet && me.fuel > 0) {
      me.vh = JET_UP;
      me.fuel = Math.max(0, me.fuel - s / JET_FUEL_SECS);
    } else {
      me.vh = -JET_FALL;
    }
    me.h = clamp(me.h + me.vh * s, 0, JET_TOP);
    if (me.h === 0) me.fuel = Math.min(1, me.fuel + JET_REFILL * s);
    let goal = me.target;
    if (me.finger) goal = this.world.toBoard(me.finger.x, me.finger.y);
    const dx = goal ? goal.x - me.x : 0;
    const dy = goal ? goal.y - me.y : 0;
    const dist = Math.hypot(dx, dy);
    me.moving = dist > 6;
    if (me.moving) {
      const speed = Math.min((me.h > 0 ? JET_SPEED : WALK_SPEED * (me.full ? 0.85 : 1)), dist * 5) * s;
      me.heading = Math.atan2(dx, -dy);
      const nx = clamp(me.x + dx / dist * speed, this.stream.left, this.yard.right + 30);
      const ny = clamp(me.y + dy / dist * speed, this.yard.top - 70, this.yard.bottom + 30);
      // Up on the jetpack you fly over everything.
      if (me.h > 40 || this.walkable(nx, ny)) {
        me.x = nx;
        me.y = ny;
      } else if (this.walkable(nx, me.y)) {
        me.x = nx;
      } else if (this.walkable(me.x, ny)) {
        me.y = ny;
      }
      me.step += s * (me.h > 0 ? 4 : 12);
    } else if (!me.finger) {
      me.target = null;
    }
    this.placeMe();
    if (me.h < 20) this.touchThings();
  }

  placeMe() {
    const me = this.me;
    const m = me.model;
    m.position.copyFrom(this.world.at(me.x, me.y, me.h));
    m.rotation.y = me.heading;
    const swing = me.moving && me.h === 0 ? Math.sin(me.step) * 0.7 : 0;
    m.legs[0].rotation.x = swing + (me.h > 0 ? 0.25 : 0);
    m.legs[1].rotation.x = -swing + (me.h > 0 ? 0.1 : 0);
    m.arms[0].rotation.x = me.full ? 0 : -swing; // (holding the pail)
    m.arms[1].rotation.set(me.hasSack ? -Math.PI + 0.4 : swing, 0, 0); // (holding the sack on the shoulder)
    const flying = me.h > 0 && me.vh > 0;
    m.flame.setEnabled(flying);
    if (flying) m.flame.scaling.y = 0.8 + Math.random() * 0.5;
    if (flying && Math.random() < 0.4) this.world.burst(me.x, me.y, { count: 1, color: Math.random() < 0.5 ? '#ffb347' : '#fff2c4', size: [4, 8], dist: [5, 20], ms: 300, h: Math.max(0, me.h - 10) });
  }

  // Walking into things: the stream fills your pail, the sacks give you
  // feed, bowls and feeders get filled, eggs go in your basket.
  touchThings() {
    const me = this.me;
    if (!me.full && me.x > this.stream.left - 5 && me.x < this.stream.right + 5) {
      me.full = true;
      me.pail.setEnabled(true);
      sound.flap(0.2);
      this.world.burst(me.x, me.y, { count: 10, color: '#8fd3ff', size: [4, 8], dist: [20, 50], ms: 450, h: 20 });
      this.hint('💧 Got water! Take it to a water bowl.');
    }
    if (!me.hasSack && Math.hypot(me.x - this.sacks.x, me.y - this.sacks.y) < REACH) {
      me.hasSack = true;
      me.sack.setEnabled(true);
      sound.drum(false, 0.3);
      this.hint('🌾 Got food! Take it to a feeder.');
    }
    for (const t of this.things) {
      if (Math.hypot(me.x - t.x, me.y - t.y) > t.r + 30) continue;
      if (t.type === 'water' && me.full && t.level < 0.99) {
        me.full = false;
        me.pail.setEnabled(false);
        this.setLevel(t, 1);
        this.world.burst(t.x, t.y, { count: 14, color: '#8fd3ff', size: [5, 10], dist: [20, 60], ms: 500, h: 20 });
        sound.flap(0.25);
        this.popText(t.x, t.y, '💧 Full!');
        this.save();
      }
      if (t.type === 'food' && me.hasSack && t.level < 0.99) {
        me.hasSack = false;
        me.sack.setEnabled(false);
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
  }

  // What the big button next to you does right now (or nothing).
  nearbyAction(now) {
    const me = this.me;
    if (me.h > 20) return null;
    const nest = this.things.find((t) => t.type === 'nest' && !t.egg && !t.hatch && !t.busy && Math.hypot(t.x - me.x, t.y - me.y) < REACH);
    if (nest) {
      return this.basket > 0
        ? { label: '🐣 Hatch an egg', go: () => this.hatchAt(nest) }
        : { label: '🥚 No eggs yet', off: true };
    }
    const hen = this.hens
      .filter((h) => h.node.isEnabled() && h.age >= 1 && Math.hypot(h.x - me.x, h.y - me.y) < REACH + 10)
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
    if (hen) {
      if (hen.level >= 5) return { label: '⭐ So smart!', off: true };
      if (now - hen.taught < TEACH_WAIT) return { label: '📚 Learning...', off: true };
      return { label: `🎓 Teach (⭐${hen.level})`, go: () => this.teach(hen) };
    }
    return null;
  }

  hatchAt(nest) {
    if (this.basket <= 0 || nest.egg || nest.hatch) return;
    if (this.hens.length + this.things.filter((t) => t.hatch).length >= MAX_HENS) return this.hint('🐔 The farm is full of chickens!');
    this.basket--;
    this.startHatch(nest);
    sound.cluck(0.2, 1.4);
    this.hint('🥚 Keep it warm... it hatches soon!');
    this.showStatus();
    this.save();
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
    for (const h of this.hens) this.updateHen(h, now, s);
    this.updateHatching(now);
    for (const e of this.eggs) e.node.rotation.y += s * 1.5;
    for (const r of this.ripples) {
      r.y += s * 60;
      if (r.y > r.bottom) r.y = r.top;
      r.mesh.position.copyFrom(this.world.at(r.x, r.y, 2));
    }
    this.drawHenLabels(now);
    this.drawAlerts(now);
    this.drawButtons(now);
  }

  // A ❗ over empty feeders and water bowls.
  drawAlerts(now) {
    for (const t of this.things) {
      if (t.level == null) continue;
      if (!t.alert) {
        t.alert = el('div', 'farm-alert');
        t.alert.textContent = t.type === 'water' ? '❗💧' : '❗🌾';
        this.ui.append(t.alert);
      }
      const empty = t.level <= 0.01;
      t.alert.style.display = empty ? '' : 'none';
      if (!empty) continue;
      const p = this.world.toScreen(t.x, t.y, 50 + Math.sin(now / 250) * 6);
      t.alert.style.left = `${p.x}px`;
      t.alert.style.top = `${p.y}px`;
    }
  }

  drawButtons(now) {
    const action = this.tool ? null : this.nearbyAction(now);
    this.action = action;
    const b = this.actionBtn;
    if (!action) {
      b.style.display = 'none';
    } else {
      b.style.display = '';
      if (b.textContent !== action.label) b.textContent = action.label;
      b.classList.toggle('off', !!action.off);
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
      if (this.tool) return this.buildAt(this.world.toBoard(p.x, p.y));
      // A second finger while one walks you: the jetpack.
      if (me.finger && me.pointerId !== e.pointerId && e.pointerType !== 'mouse') {
        me.twoFinger = e.pointerId;
        return;
      }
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
    if (this.tool === 'tidy') {
      const t = this.thingAt(x, y);
      if (t) {
        this.remove(t);
        this.save();
      }
      return;
    }
    const inYard = x > this.yard.left && x < this.yard.right && y > this.yard.top + 50 && y < this.yard.bottom;
    if (!inYard) return this.hint('Build it in the yard! 🟫');
    if (this.things.length >= MAX_THINGS) return this.hint('The farm is full! Tidy 🧹 something first.');
    const r = TOOL[this.tool].r;
    if (Math.hypot(x - this.shipSpot.x, y - this.shipSpot.y) < this.shipSpot.r + r) return this.hint("That's where your ship is parked! 🚀");
    if (this.things.find((t) => Math.hypot(t.x - x, t.y - y) < t.r + r - 6)) return this.hint('Too close! Pick another spot.');
    if (SOLID.has(this.tool) && Math.hypot(x - this.me.x, y - this.me.y) < r + 20) return this.hint("You're standing there! 🧍");
    this.build(this.tool, x, y);
    this.save();
  }

  // ---------- Buttons and words ----------

  makeUi(onBack) {
    const { W, H } = this.world;
    const title = el('div', 'title');
    title.textContent = '🐔 Chicken Farm';
    Object.assign(title.style, { top: '128px', fontSize: `${Math.min(46, W / 17)}px`, color: '#fff', textShadow: '0 3px 0 #6b4a1e' });
    this.ui.append(title);
    setTimeout(() => { title.style.transition = 'opacity 1s'; title.style.opacity = '0'; }, 4000);
    this.status = el('div', 'farm-eggs');
    this.ui.append(this.status);
    this.showStatus();
    button(this.ui, W - 120, 58, '🚀 Space', onBack, { width: 190, height: 62, fontSize: 25, color: '#5b6ee1' });

    // The build bar.
    const bar = el('div', 'farm-bar');
    bar.style.width = `${Math.min(W - 20, 1000)}px`;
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

    // The big "do it" button (Hatch, Teach) when you're next to something.
    this.actionBtn = button(this.ui, W / 2, H - 190, '', () => {
      if (this.action && !this.action.off) this.action.go();
    }, { width: 300, height: 70, fontSize: 28, color: '#e0862b' });
    this.actionBtn.style.display = 'none';

    this.hintEl = el('div', 'farm-hint');
    this.hintEl.style.top = '190px';
    this.ui.append(this.hintEl);
    this.hint('💧 Fill your pail at the stream, 🌾 grab food by the barn!', 5000);
  }

  pickTool(key) {
    this.tool = key;
    for (const [k, b] of Object.entries(this.toolButtons)) b.classList.toggle('picked', k === key);
    if (key === 'tidy') this.hint('Tap something to take it away 🧹 (tap 🧹 again to walk)');
    else if (key) this.hint(`Tap the yard to put a ${TOOL[key].name} ${TOOL[key].icon} (tap it again to walk)`);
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
    this.status.textContent = `🥚 ${this.basket}   🐔 ${this.hens.length}`;
  }

  save() {
    const { W, H } = this.world;
    const now = performance.now();
    try {
      localStorage.setItem(SAVE, JSON.stringify({
        v: 2,
        basket: this.basket,
        hens: this.hens.map((h) => ({ color: h.color, xp: h.xp, age: Math.round(h.age * 100) / 100 })),
        things: this.things.map((t) => ({
          type: t.type, dx: Math.round(t.x - W / 2), dy: Math.round(t.y - H / 2),
          ...(t.level != null ? { level: Math.round(t.level * 100) / 100 } : {}),
          ...(t.hatch ? { hatchIn: Math.max(0, Math.round(t.hatch.at - now)) } : {}),
        })),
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
    this.world.setTilt(0);
  }
}

function load() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(SAVE)); } catch { /* fine */ }
  if (s?.v !== 2) s = null; // (an older farm: start fresh)
  const hens = Array.isArray(s?.hens) ? s.hens.slice(0, MAX_HENS).map((h) => ({
    color: Number.isFinite(h?.color) ? h.color : 0,
    xp: Number.isFinite(h?.xp) ? h.xp : 0,
    age: Number.isFinite(h?.age) ? clamp(h.age, 0, 1) : 1,
  })) : [];
  while (hens.length < 5) hens.push({ color: hens.length, xp: 0, age: 1 }); // (the five you rescued)
  return {
    basket: Number.isFinite(s?.basket) ? s.basket : 0,
    hens,
    things: Array.isArray(s?.things)
      ? s.things.filter((t) => TOOL[t?.type]?.r && Number.isFinite(t.dx) && Number.isFinite(t.dy)).slice(0, MAX_THINGS)
      : null,
  };
}
