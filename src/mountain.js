// Mountain Climb: run up a big round mountain on a path of ledges that
// spirals AROUND it, all the way to the snowy top.
//
// Two ways to move (the AUTO RUN button switches between them):
//   Auto run   - tap ahead of your climber (or behind to turn round) and they
//                run round the path that way, and keep going.
//   Point & go - tap a spot and they walk to it, then stop.
// With two players the screen is split: left half Blue, right half Orange. The path has 2 lanes (4 in the
// wide bits): swipe up to move in towards the mountain, swipe down to move out
// towards the edge. Careful - out in lane 3 or 4 when the path gets narrow
// again, and you go over the edge! Double-tap to stop. Steps up are climbed on their own; wide gaps need the
// jetpack: press and hold the screen (or BOOST). The bar at the top is its
// fuel - it fills up again while you're standing on something. Fall? You just
// drop to the loop of path below. Collect the gold stars on the way.
//
// The camera follows you round the mountain from a little above, so the
// mountain turns as you go. Pinch (or use the mouse wheel) to zoom in close, or
// all the way out to see the whole mountain.
//
// "Mountain units": the climber is about 2 tall, the mountain 80. Where a
// climber is on the path is an angle round the mountain (a) and a height (y).
import { button, el } from './hud.js';
import { glowMaterial, hex } from './world.js';
import * as stars from './stars.js';

const PEAK = 80;              // how tall the mountain is
const BASE_R = 38;            // how wide (radius) it is at the bottom
const LOOP_RISE = 7;          // one time round the mountain climbs this much
const RUN = 7;                // running speed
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
const ZOOM = { near: 8, start: 34, far: 210 };
const PLAYERS = [
  { name: 'Blue', color: '#2ec4ff' },
  { name: 'Orange', color: '#ff7a45' },
];
const TAU = Math.PI * 2;

// How far out the rock is at height y (a cone).
const rockR = (y) => BASE_R * (1 - Math.min(PEAK, Math.max(0, y)) / PEAK);
// Where a climber is at angle a, height y (angle 0 = the side facing you at the start).
const runR = (y) => rockR(y) + OUT;
// How far out lane `lane` (0 = inside, can be in between while moving) is at height y.
const laneR = (y, lane) => rockR(y) + LANE0 + lane * LANE_W;
const spot = (a, y, r = runR(y)) => new BABYLON.Vector3(Math.sin(a) * r, y, -Math.cos(a) * r);
const wrap = (a) => ((a % TAU) + TAU) % TAU;               // 0 .. 2π
const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));  // -π .. π (the short way round)

export default class Mountain {
  constructor(world, ui, { onBack, onRestart }) {
    this.world = world;
    this.ui = ui;
    this.scene = world.scene;
    this.onBack = onBack;
    this.onRestart = onRestart;
    const { scene } = this;
    this.root = new BABYLON.TransformNode('mountain', scene);
    this.mats = [];
    this.won = false;

    // A sky, with fog far away so the distance fades into it.
    this.saved = {
      camera: scene.activeCamera, clear: scene.clearColor.clone(),
      fogMode: scene.fogMode, fogColor: scene.fogColor.clone(), fogStart: scene.fogStart, fogEnd: scene.fogEnd,
    };
    const sky = hex('#8fd3ff');
    scene.clearColor = new BABYLON.Color4(sky.r, sky.g, sky.b, 1);
    scene.fogMode = BABYLON.Scene.FOGMODE_LINEAR;
    scene.fogColor = hex('#b9e4ff');
    scene.fogStart = 260;
    scene.fogEnd = 1100;
    this.oldStars = scene.meshes.filter((m) => /^star\d+$/.test(m.name) && m.isEnabled());
    for (const m of this.oldStars) m.setEnabled(false);
    this.glow = scene.getGlowLayerByName('glow');
    // Softer daylight than space (the space lights are strong for dark colours).
    this.lights = ['sky', 'sun'].map((n) => scene.getLightByName(n)).filter(Boolean);
    this.saved.light = this.lights.map((l) => l.intensity);
    this.saved.sunDir = scene.getLightByName('sun')?.direction.clone();
    for (const l of this.lights) l.intensity *= l.name === 'sun' ? 0.5 : 0.75;

    // Our own camera: perspective, from above, circling the mountain with you.
    this.camera = new BABYLON.TargetCamera('climb-cam', new BABYLON.Vector3(0, 20, -120), scene);
    this.camera.fov = 0.8;
    this.camera.minZ = 0.5;
    this.camera.maxZ = 3000;
    scene.activeCamera = this.camera;
    this.zoom = ZOOM.start;
    this.look = null;
    this.camAngle = 0;

    this.trees = [];
    this.makeScenery();
    this.makeLedges();
    this.makeStars();

    this.runners = [];
    this.addRunner(0);
    this.makeHud();
    this.setUpTouch();
    this.stopFrames = world.onFrame((now, dt) => this.update(now, dt));
    window.mountain = this; // for testing from the browser console
  }

  destroy() {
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
    for (const t of this.trees) t.dispose(false, true);
    this.root.dispose(false, false);
    for (const m of this.mats) m.dispose(false, true);
    this.camera.dispose();
    this.ui.innerHTML = '';
  }

  mat(color, { glow = 0, alpha = 1, shiny = 0.08 } = {}) {
    const m = new BABYLON.StandardMaterial('climb', this.scene);
    m.diffuseColor = hex(color);
    m.specularColor = new BABYLON.Color3(shiny, shiny, shiny);
    if (glow) m.emissiveColor = hex(color).scale(glow);
    if (alpha < 1) m.alpha = alpha;
    this.mats.push(m);
    return m;
  }

  // ---------- The mountain and everything round it ----------

  makeScenery() {
    const { scene } = this;
    // The mountain: a big cone of rock.
    const rock = new BABYLON.StandardMaterial('rock', scene);
    rock.diffuseTexture = rockTexture(scene);
    rock.diffuseTexture.uScale = 8;
    rock.diffuseTexture.vScale = 3;
    rock.specularColor = new BABYLON.Color3(0.05, 0.05, 0.05);
    this.mats.push(rock);
    const cone = BABYLON.MeshBuilder.CreateCylinder('peak', { diameterTop: 0, diameterBottom: BASE_R * 2, height: PEAK, tessellation: 40 }, scene);
    cone.position.y = PEAK / 2;
    cone.material = rock;
    cone.parent = this.root;
    // Grass round the bottom, snow on top.
    const grassTop = PEAK * 0.16;
    const grassCone = BABYLON.MeshBuilder.CreateCylinder('grassy', { diameterTop: rockR(grassTop) * 2 + 0.6, diameterBottom: BASE_R * 2 + 1, height: grassTop, tessellation: 40 }, scene);
    grassCone.position.y = grassTop / 2 - 0.4;
    grassCone.material = this.mat('#5f9a3a');
    grassCone.parent = this.root;
    const snowH = PEAK * 0.22;
    const snow = BABYLON.MeshBuilder.CreateCylinder('snow', { diameterTop: 0, diameterBottom: rockR(PEAK - snowH) * 2 + 0.8, height: snowH, tessellation: 40 }, scene);
    snow.position.y = PEAK - snowH / 2 + 0.2;
    snow.material = this.mat('#f4f8ff', { glow: 0.25 });
    snow.parent = this.root;

    // The ground: green fields stretching away, a river.
    const ground = BABYLON.MeshBuilder.CreateGround('fields', { width: 3000, height: 3000 }, scene);
    ground.position.y = -0.6;
    ground.material = this.mat('#6fae45');
    ground.parent = this.root;
    const river = BABYLON.MeshBuilder.CreateGround('river', { width: 26, height: 3000 }, scene);
    river.position.set(150, -0.5, 0);
    river.rotation.y = 0.5;
    river.material = this.mat('#4aa8e0', { glow: 0.2, shiny: 0.6 });
    river.parent = this.root;

    // Far away mountains with snowy tops, all the way round.
    const far = this.mat('#7d93b8');
    const farSnow = this.mat('#eef4ff', { glow: 0.3 });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU;
      const d = 480 + (i % 3) * 140;
      const h = 90 + ((i * 37) % 70);
      const x = Math.sin(a) * d;
      const z = Math.cos(a) * d;
      const m = BABYLON.MeshBuilder.CreateCylinder('far', { diameterTop: 0, diameterBottom: h * 1.8, height: h, tessellation: 5 }, scene);
      m.position.set(x, h / 2 - 1, z);
      m.rotation.y = i;
      m.material = far;
      m.parent = this.root;
      const cap = BABYLON.MeshBuilder.CreateCylinder('farsnow', { diameterTop: 0, diameterBottom: h * 0.5, height: h * 0.28, tessellation: 5 }, scene);
      cap.position.set(x, h * 0.86 - 1, z);
      cap.rotation.y = i;
      cap.scaling.setAll(1.03);
      cap.material = farSnow;
      cap.parent = this.root;
    }

    // Fluffy clouds drifting round the mountain (well out from the path).
    const cloudMat = this.mat('#ffffff', { glow: 0.75, alpha: 0.92 });
    this.clouds = [];
    for (let i = 0; i < 16; i++) {
      const c = new BABYLON.TransformNode('cloud', scene);
      c.parent = this.root;
      c.angle = Math.random() * TAU;
      c.dist = BASE_R + 45 + Math.random() * 70;
      c.position.y = 4 + Math.random() * 70;
      for (let k = 0; k < 5; k++) {
        const puff = BABYLON.MeshBuilder.CreateSphere('puff', { diameter: 6 + Math.random() * 6, segments: 8 }, scene);
        puff.material = cloudMat;
        puff.parent = c;
        puff.position.set((k - 2) * 3.5, Math.random() * 2, Math.random() * 3);
        puff.scaling.y = 0.6;
        puff.isPickable = false;
        this.glow?.addExcludedMesh(puff);
      }
      c.speed = 0.02 + Math.random() * 0.03;
      this.clouds.push(c);
    }

    // Pine trees on the ground round the mountain.
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * TAU;
      const d = BASE_R + 10 + Math.random() * 70;
      if (d < BASE_R + 14 && Math.abs(turn(a)) < 0.4) continue; // not right where you start
      this.tree(Math.sin(a) * d, 0, -Math.cos(a) * d, 4 + Math.random() * 4);
    }
  }

  tree(x, y, z, tall) {
    const t = this.world.spawn(Math.random() < 0.5 ? 'pine' : 'pineCrooked', tall, { by: 'height' });
    t.parent = this.root;
    t.position.set(x, y, z);
    t.rotation.y = Math.random() * 6;
    for (const m of t.getChildMeshes()) m.isPickable = false;
    this.trees.push(t); // (each tree has its own paint, thrown away with it)
    return t;
  }

  // ---------- The path: ledges spiralling up round the mountain ----------

  makeLedges() {
    const { scene } = this;
    const stone = this.mat('#b98a62');
    const grass = this.mat('#7cc04a');
    this.ledges = [];
    // A ledge from angle a0 to a1 at height y: a curved shelf, made of short
    // straight pieces.
    const lines = this.mat('#e9f5b8');
    // (lanes = how wide: 2 or 4 lanes. The shelf goes from a bit inside the
    // rock out past the last lane.)
    const addLedge = (a0, a1, y, lanes) => {
      const r = runR(y);
      if ((a1 - a0) * r < 1.5) return;
      const inner = rockR(y) - 0.6;
      const outer = rockR(y) + LANE0 - LANE_W / 2 + lanes * LANE_W + 0.15;
      const depth = outer - inner;
      const outR = outer;
      const pieces = Math.max(1, Math.ceil((a1 - a0) * outR / 2.5));
      for (let k = 0; k < pieces; k++) {
        const b0 = a0 + (a1 - a0) * k / pieces;
        const b1 = a0 + (a1 - a0) * (k + 1) / pieces;
        const mid = (b0 + b1) / 2;
        const len = 2 * Math.sin((b1 - b0) / 2) * outR + 0.3;
        const at = spot(mid, y, (inner + outer) / 2);
        const body = BABYLON.MeshBuilder.CreateBox('ledge', { width: len, height: 1.4, depth }, scene);
        body.position.set(at.x, y - 0.7, at.z);
        body.rotation.y = -mid;
        body.material = stone;
        body.parent = this.root;
        const top = BABYLON.MeshBuilder.CreateBox('grass', { width: len + 0.05, height: 0.3, depth: depth + 0.1 }, scene);
        top.position.set(at.x, y - 0.1, at.z);
        top.rotation.y = -mid;
        top.material = grass;
        top.parent = this.root;
        // Lines between the lanes.
        for (let l = 1; l < lanes; l++) {
          const lineAt = spot(mid, y, rockR(y) + LANE0 - LANE_W / 2 + l * LANE_W);
          const line = BABYLON.MeshBuilder.CreateBox('lane', { width: len * 0.55, height: 0.05, depth: 0.14 }, scene);
          line.position.set(lineAt.x, y + 0.07, lineAt.z);
          line.rotation.y = -mid;
          line.material = lines;
          line.parent = this.root;
        }
      }
      this.ledges.push({ a0, a1, y, r, lanes });
    };

    // Round and round: each ledge is a bit higher than the last, so one time
    // round climbs LOOP_RISE. Between ledges: a step up, or (now
    // and then) a wide gap for the jetpack.
    const rand = seeded(7);
    let a = 0.25;
    let y = 0.6; // (the first ledge is one step up from the ground)
    let wide = 0; // ledges left in a 4-lane stretch
    while (rockR(y) > 7) {
      const r = runR(y);
      const len = (5 + rand() * 6) / r;            // (angles: arc length / radius)
      if (!wide && rand() < 0.15) wide = 2 + Math.floor(rand() * 3);
      addLedge(a, a + len, y, wide ? 4 : 2);
      if (wide) wide -= 1;
      const roll = rand();
      let gap = 0;
      if (roll > 0.85) gap = 4.5 + rand() * 1.5; // a gap: use the jetpack!
      const step = len + gap / r;
      a += step;
      y += LOOP_RISE * step / TAU;
      // A tree now and then, at the back of the ledge against the rock.
      if (rand() < 0.22) {
        const t = spot(a - step + len * rand(), y, rockR(y) + 0.3);
        this.tree(t.x, y - LOOP_RISE * step / TAU, t.z, 2.5 + rand() * 2);
      }
    }
    // The summit: a round flat top with a flag.
    this.summitY = y;
    const capR = runR(y) + 2;
    const top = BABYLON.MeshBuilder.CreateCylinder('summit', { diameter: capR * 2, height: 1.4, tessellation: 24 }, scene);
    top.position.y = y - 0.7;
    top.material = this.mat('#e8eef8');
    top.parent = this.root;
    this.ledges.push({ a0: 0, a1: TAU, y, r: runR(y), all: true, lanes: MAX_LANES });
    const pole = BABYLON.MeshBuilder.CreateCylinder('pole', { diameter: 0.25, height: 6 }, scene);
    pole.position.set(0, y + 3, 0);
    pole.material = this.mat('#dddddd');
    pole.parent = this.root;
    this.flag = BABYLON.MeshBuilder.CreateBox('flag', { width: 3, height: 1.8, depth: 0.1 }, scene);
    this.flag.position.set(1.6, y + 5, 0);
    this.flag.material = this.mat('#ff4d4d', { glow: 0.3 });
    this.flag.parent = this.root;
  }

  // Is angle a over ledge L? (Any time round - angles wrap.)
  over(L, a, y) {
    if (L.all) return true;
    const pad = 0.3 / runR(y);
    return wrap(a - L.a0 + pad) <= L.a1 - L.a0 + 2 * pad;
  }

  // Gold stars along the way (they go into the ⭐ pile for every game).
  makeStars() {
    const mat = glowMaterial(this.scene, '#ffd84d');
    this.gems = [];
    this.ledges.forEach((L, i) => {
      if (i % 3 !== 1 || L.all) return;
      const m = BABYLON.MeshBuilder.CreatePolyhedron('star', { type: 1, size: 0.55 }, this.scene);
      m.material = mat;
      m.parent = this.root;
      m.isPickable = false;
      const a = (L.a0 + L.a1) / 2;
      const y = L.y + 1.4;
      const lane = Math.floor(seededPick(i) * L.lanes); // (a lane on this ledge - swipe to get it)
      m.position.copyFrom(spot(a, y, laneR(L.y, lane)));
      this.gems.push({ a, y, lane, m });
    });
    this.collected = 0;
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
    const part = (mesh, mat, x, y, z) => { mesh.material = mat; mesh.parent = node; mesh.position.set(x, y, z); mesh.isPickable = false; return mesh; };
    part(BABYLON.MeshBuilder.CreateCapsule('body', { radius: 0.32, height: 1.1, tessellation: 10 }, scene), jacket, 0, 1.25, 0);
    part(BABYLON.MeshBuilder.CreateSphere('head', { diameter: 0.6, segments: 10 }, scene), skin, 0.04, 2.05, 0);
    part(BABYLON.MeshBuilder.CreateSphere('hair', { diameter: 0.62, segments: 10, slice: 0.55 }, scene), pants, 0.0, 2.1, 0);
    // Jetpack and its flame.
    part(BABYLON.MeshBuilder.CreateBox('pack', { width: 0.36, height: 0.7, depth: 0.5 }, scene), metal, -0.42, 1.35, 0);
    const flame = part(BABYLON.MeshBuilder.CreateCylinder('jet', { diameterTop: 0.34, diameterBottom: 0, height: 0.9, tessellation: 10 }, scene),
      glowMaterial(scene, '#ff9a2e'), -0.42, 0.6, 0);
    node.flame = flame;
    // Legs and arms swing from the hips and shoulders.
    const limb = (mat, x, y, len, w) => {
      const pivot = new BABYLON.TransformNode('limb', scene);
      pivot.parent = node;
      pivot.position.set(x, y, 0);
      const m = BABYLON.MeshBuilder.CreateBox('l', { width: w, height: len, depth: w }, scene);
      m.material = mat;
      m.parent = pivot;
      m.position.y = -len / 2;
      m.isPickable = false;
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

  // AUTO RUN button: switch between auto run and point & go.
  toggleMode(r) {
    r.mode = r.mode === 'auto' ? 'point' : 'auto';
    r.running = false;
    r.goal = null;
  }

  moveRunner(r, s, now) {
    // Running round the path (until you double-tap to stop).
    // Slide over to the lane you swiped to.
    r.laneF += (r.lane - r.laneF) * (1 - Math.pow(0.0005, s));
    const myR = laneR(r.y, r.laneF);
    // Auto run: keep going. Point & go: walk to the spot, then stop.
    r.moving = false;
    if (!this.won && r.running) {
      r.a += r.dir * RUN * s / myR;
      r.moving = true;
    } else if (!this.won && r.goal !== null) {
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
    const jet = (r.boosting || r.touchJet) && r.fuel > 0 && !this.won;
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
    for (const L of this.ledges) {
      if (Math.abs(L.y - r.y) > 3 || !this.over(L, r.a, r.y)) continue;
      if (r.laneF > L.lanes - 0.5) continue; // out past the edge of a narrow bit: over you go!
      const falling = r.vy <= 0 && oldY >= L.y - 0.05 && r.y <= L.y;
      const stepUp = wasGround && r.vy <= 0 && L.y > oldY && L.y - oldY <= STEP; // a small step: just walk up it
      if (falling || stepUp) {
        r.y = L.y;
        r.vy = 0;
        r.ground = true;
      }
    }
    if (r.y <= 0) {
      r.y = 0;
      r.vy = 0;
      r.ground = true;
    }
    if (r.ground) r.fuel = Math.min(1, r.fuel + REFILL * s);

    // Place and animate the model (facing along the path).
    const m = r.model;
    m.position.copyFrom(spot(r.a, r.y, laneR(r.y, r.laneF)));
    m.rotation.y = -r.a + (r.dir > 0 ? 0 : Math.PI);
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
    this.holdToJet(now);
    for (const r of this.runners) this.moveRunner(r, s, now);
    for (const c of this.clouds) {
      c.angle += c.speed * s;
      c.position.x = Math.sin(c.angle) * c.dist;
      c.position.z = -Math.cos(c.angle) * c.dist;
      c.rotation.y = -c.angle;
    }
    // Stars: spin, and get picked up.
    for (const g of this.gems) {
      if (g.got) continue;
      g.m.rotation.y = now / 400;
      for (const r of this.runners) {
        if (Math.abs(turn(r.a - g.a)) * runR(r.y) < 1.2 && Math.abs(r.y + 1 - g.y) < 1.6 && Math.abs(r.laneF - g.lane) < 0.6) {
          g.got = true;
          g.m.setEnabled(false);
          this.collected += 1;
          stars.add(1);
          this.pop('+1 ⭐', r.color);
          break;
        }
      }
    }
    this.flag.rotation.y = Math.sin(now / 300) * 0.25;
    // The top!
    if (!this.won && this.runners.some((r) => r.ground && r.y >= this.summitY - 0.01)) this.win();
    this.moveCamera(s);
    this.drawHud();
  }

  // The camera sits out from the mountain behind the climbers (the middle of
  // two), a little above, and swings round the mountain with them. Zoomed
  // right out, it looks at the whole mountain.
  moveCamera(s) {
    const rs = this.runners;
    // Average angle (the short way round) and height.
    const a = Math.atan2(rs.reduce((t, r) => t + Math.sin(r.a), 0), rs.reduce((t, r) => t + Math.cos(r.a), 0));
    const y = rs.reduce((t, r) => t + r.y, 0) / rs.length;
    const k = 1 - Math.pow(0.03, s);
    this.camAngle += turn(a - this.camAngle) * k;
    let dist = this.zoom;
    if (rs.length > 1) {
      const p = rs.map((r) => spot(r.a, r.y, laneR(r.y, r.laneF)));
      dist = Math.max(dist, BABYLON.Vector3.Distance(p[0], p[1]) * 1.3 + 12);
    }
    this.camDist = (this.camDist ?? dist) + (dist - (this.camDist ?? dist)) * k;
    const t = Math.min(1, Math.max(0, (this.camDist - ZOOM.start) / (ZOOM.far - ZOOM.start)));
    const near = spot(this.camAngle, y + 1.5);
    const whole = new BABYLON.Vector3(0, PEAK * 0.42, 0);
    const want = BABYLON.Vector3.Lerp(near, whole, t * t);
    if (!this.look) this.look = want.clone();
    this.look.addInPlace(want.subtract(this.look).scale(k));
    // Out from the mountain, up a bit, and a little to the side.
    const ca = this.camAngle - 0.18;
    const dir = new BABYLON.Vector3(Math.sin(ca), 0.42, -Math.cos(ca)).normalize();
    this.camera.position.copyFrom(this.look.add(dir.scale(this.camDist)));
    this.camera.setTarget(this.look);
    // The sun stays behind the camera, so the side you're on is lit.
    const sun = this.scene.getLightByName('sun');
    if (sun) sun.direction.set(-Math.sin(ca) * 0.6, -1, Math.cos(ca) * 0.6);
  }

  // ---------- Touch: tap to run there, pinch to zoom ----------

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
      if (pinch) return;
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
      if (this.won) return;
      // Which climber: one player - always Blue. Two players - your half of
      // the screen (left = Blue, right = Orange). What it does is decided when
      // the finger lifts (a hold is the jetpack, not a tap).
      fingers.get(e.pointerId).r = this.runnerFor(e.clientX, stage);
    };
    // A quick tap: run that way (auto run) or walk there (point & go).
    // Two quick taps: stop.
    const tapped = (f, now) => {
      const r = f.r;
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
      if (f.r && !f.swiped && Math.abs(dy) > swipeDist() && Math.abs(dy) > Math.abs(f.x - f.x0)) {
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
      if (f?.r && !pinch && !this.won && !f.swiping && now - f.t < HOLD_MS) tapped(f, now);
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

  // dir: which way round the path the tap is (1 = the way the angle grows).
  // angle: how far round the path that spot is (for point & go).
  sideOf(at, r) {
    const eng = this.scene.getEngine();
    const view = this.camera.viewport.toGlobal(eng.getRenderWidth(), eng.getRenderHeight());
    const here = BABYLON.Vector3.Project(spot(r.a, r.y + 1), BABYLON.Matrix.Identity(), this.scene.getTransformMatrix(), view);
    const ahead = BABYLON.Vector3.Project(spot(r.a + 0.05, r.y + 1), BABYLON.Matrix.Identity(), this.scene.getTransformMatrix(), view);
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
    const eng = this.scene.getEngine();
    const view = this.camera.viewport.toGlobal(eng.getRenderWidth(), eng.getRenderHeight());
    const here = BABYLON.Vector3.Project(spot(r.a, r.y + 1), BABYLON.Matrix.Identity(), this.scene.getTransformMatrix(), view);
    const ahead = BABYLON.Vector3.Project(spot(r.a + 0.05, r.y + 1), BABYLON.Matrix.Identity(), this.scene.getTransformMatrix(), view);
    return onRight === (ahead.x > here.x) ? 1 : -1;
  }

  setZoom(z) {
    this.zoom = Math.min(ZOOM.far, Math.max(ZOOM.near, z));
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
    this.fuelEls = [];
    button(ui, W - 80, 52, '◀ Back', () => this.onBack(), { width: 130, height: 60, fontSize: 24 });
    this.controls = [];
    this.layoutControls();
    this.joinBtn = button(ui, W / 2, H - 70, '+ Player 2', () => this.addPlayer2(),
      { width: 220, height: 64, fontSize: 28, color: PLAYERS[1].color });
    const hint = el('div', 'climb-hint');
    hint.innerHTML = '👆 Tap ahead to run · Hold for jetpack · 👆👆 Double-tap to stop<br>Swipe ↑↓ to change lanes · AUTO RUN switches to point & go';
    Object.assign(hint.style, { left: `${W / 2}px`, top: `${H * 0.3}px` });
    ui.append(hint);
    setTimeout(() => hint.remove(), 4000);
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
    r.a = b.a - 2 / runR(b.y);
    r.y = b.y;
    r.lane = r.laneF = 1;
    r.dir = b.dir;
    this.layoutControls();
  }

  drawHud() {
    const best = Math.max(...this.runners.map((r) => r.y));
    this.altEl.textContent = `⛰️ ${Math.round(best * METERS)} m`;
    this.starEl.textContent = `⭐ ${this.collected}`;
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

  // ---------- The top! ----------

  win() {
    this.won = true;
    for (const r of this.runners) { r.boosting = false; r.running = false; }
    stars.add(10);
    const { W, H } = this.world;
    const box = el('div', 'winner');
    box.style.top = `${H * 0.3}px`;
    box.innerHTML = '<div class="winner-title" style="color:#ffd84d">🏔️ You made it!</div>'
      + `<div class="winner-sub">${Math.round(this.summitY * METERS)} m · ⭐ ${this.collected} + 10 for the top</div>`;
    this.ui.append(box);
    button(this.ui, W / 2, H * 0.3 + 150, 'Climb again', () => this.onRestart(),
      { width: 300, height: 84, fontSize: 38, color: '#2ecc71' });
  }
}

// ---------- Helpers ----------

// Rock: warm browns in blotches (it's stretched over the mountain).
function rockTexture(scene) {
  const t = new BABYLON.DynamicTexture('rock', { width: 256, height: 256 }, scene, true);
  const ctx = t.getContext();
  ctx.fillStyle = '#a8724e';
  ctx.fillRect(0, 0, 256, 256);
  const rand = seeded(3);
  const tones = ['#9a6644', '#b88160', '#8c5c3e', '#c08d68', '#7f5438'];
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = tones[Math.floor(rand() * tones.length)];
    const x = rand() * 256;
    const y = rand() * 256;
    const w = 12 + rand() * 30;
    const h = 8 + rand() * 18;
    ctx.beginPath();
    ctx.ellipse(x, y, w / 2, h / 2, rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(60, 35, 20, 0.35)';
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

// The same "random" numbers every time (so the mountain is always the same).
function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
