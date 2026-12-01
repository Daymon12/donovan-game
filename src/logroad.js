// The Log Road 🪵: from Zombie Jeep (wave 10) to the Mountain.
//
// At wave 10 in Zombie Jeep a road opens out of the field, and a horde of
// zombies chases you down it. Drive through and the camera swings down from
// above to beside the jeep: now it's 3D. You race along a forest road with
// the zombies running behind, and logs come rolling down the road at you.
//
//   Swipe up / down (or tap above / below the jeep) to change lanes and
//   dodge them. Hit one and it's a big bump: the jeep slows down and the
//   zombies catch up a bit (they never quite get you).
//
// At the end of the road: the Mountain! (Mountain Climb starts, in the jeep.)
import { button, el } from './hud.js';
import { hex } from './world.js';
import { makeJeep, makeZombie, bobZombieArms } from './zombie.js';

const LENGTH = 22000;         // how long the road is
const SPEED = 650;            // driving speed
const SLOW = 0.35;            // hit a log: down to this share of the speed...
const RECOVER_S = 1.3;        // ...and back up to full speed in this long
const LANES = [-140, 0, 140]; // the three lanes (near, middle, far)
const LANE_SWITCH = 9;        // how quickly the jeep slides over to its new lane
const LOG_EVERY = [520, 900]; // distance between rows of logs
const LOG_AHEAD = 3200;       // logs are put out this far ahead of the jeep
const LOG_ROLL = 90;          // logs roll towards you this fast
const ZOMBIE_GAP = 330;       // the zombies run this far behind the jeep (just in view)...
const ZOMBIE_CLOSER = 70;     // ...a log hit lets them this much closer...
const ZOMBIE_NEAREST = 180;   // ...but never closer than this
const INTRO_MS = 1800;        // the camera swinging down from above to the side
const SWIPE = 25;             // a flick this far (screen pixels) changes lanes

export default class LogRoad {
  constructor(world, ui, { onBack, onArrive }) {
    this.world = world;
    this.ui = ui;
    this.scene = world.scene;
    this.onArrive = onArrive;
    const { scene } = this;
    const { W, H } = world;
    this.root = new BABYLON.TransformNode('logroad', scene);
    this.mats = [];

    // Daytime in the forest: sky, fog far away, softer light.
    this.saved = {
      camera: scene.activeCamera, clear: scene.clearColor.clone(),
      fogMode: scene.fogMode, fogColor: scene.fogColor.clone(), fogStart: scene.fogStart, fogEnd: scene.fogEnd,
    };
    const sky = hex('#9fdcff');
    scene.clearColor = new BABYLON.Color4(sky.r, sky.g, sky.b, 1);
    scene.fogMode = BABYLON.Scene.FOGMODE_LINEAR;
    scene.fogColor = hex('#c4e8ff');
    scene.fogStart = 2200;
    scene.fogEnd = 6500;
    this.oldStars = scene.meshes.filter((m) => /^star\d+$/.test(m.name) && m.isEnabled());
    for (const m of this.oldStars) m.setEnabled(false);
    this.lights = ['sky', 'sun'].map((n) => scene.getLightByName(n)).filter(Boolean);
    this.savedLight = this.lights.map((l) => l.intensity);
    for (const l of this.lights) l.intensity *= l.name === 'sun' ? 0.55 : 0.8;

    this.camera = new BABYLON.TargetCamera('road-cam', new BABYLON.Vector3(0, 900, -1), scene);
    this.camera.fov = 0.75;
    this.camera.minZ = 5;
    this.camera.maxZ = 9000;
    scene.activeCamera = this.camera;

    this.makeRoad();
    this.makeForest();
    this.makeMountain();

    // The jeep (Zombie Jeep's own), facing along the road (+x).
    const jeepMats = {
      gun: this.mat('#5d6470'), gunDark: this.mat('#2e3238'), shield: this.mat('#7fd3ff', 0.3),
      dozer: this.mat('#ffb21f'), armor: this.mat('#9aa6b8'),
    };
    const holder = new BABYLON.TransformNode('road-jeep', scene);
    holder.parent = this.root;
    const jeep = makeJeep({ world, root: holder, mats: jeepMats }, 'green', { gunner: true }); // (the chicken's on the gun 🐔)
    jeep.setDriver('#2ec4ff'); // (you, at the wheel)
    jeep.rotation.y = Math.PI / 2;
    this.jeep = { x: 0, z: LANES[1], lane: 1, speed: SPEED, slowT: 1, hop: 0, model: holder };

    // The zombies, running after you.
    this.chasers = [];
    for (let i = 0; i < 6; i++) {
      const m = makeZombie({ world, root: this.root }, i % 3 ? 'fast' : 'slow');
      m.rotation.y = Math.PI / 2;
      this.chasers.push({ m, lane: i % 3, back: (i % 2) * 70 + Math.random() * 40, phase: Math.random() * 6, kind: i % 3 ? 'fast' : 'slow' });
    }
    this.zGap = ZOMBIE_GAP;

    this.logs = [];
    this.nextLogAt = 1400;
    this.hits = 0;
    this.started = performance.now();
    this.done = false;

    // On top: Back, how far to the mountain, and a hint.
    button(ui, 80, 44, '◀ Back', onBack, { width: 130, height: 56, fontSize: 24 });
    const bar = el('div', 'road-bar');
    Object.assign(bar.style, { left: `${W / 2}px`, top: '44px', width: `${Math.min(560, W * 0.5)}px` });
    bar.innerHTML = '<div class="road-fill"></div><div class="road-car">🚙</div><div class="road-end">⛰️</div>';
    ui.append(bar);
    this.barFill = bar.querySelector('.road-fill');
    this.barCar = bar.querySelector('.road-car');
    const hint = el('div', 'road-hint');
    hint.textContent = '🧟 RUN! Swipe ↑ ↓ to dodge the logs 🪵';
    Object.assign(hint.style, { left: `${W / 2}px`, top: `${H * 0.3}px` });
    ui.append(hint);
    setTimeout(() => hint.remove(), 4500);

    this.setUpTouch();
    this.stopFrames = world.onFrame((now, dt) => this.update(now, dt));
    window.road = this; // for testing from the browser console
  }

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
    this.lights.forEach((l, i) => { l.intensity = this.savedLight[i]; });
    for (const m of this.oldStars) if (!m.isDisposed()) m.setEnabled(true);
    this.root.dispose(false, true);
    for (const m of this.mats) m.dispose(false, true);
    this.camera.dispose();
    this.ui.innerHTML = '';
  }

  mat(color, alpha = 1) {
    const m = new BABYLON.StandardMaterial('road', this.scene);
    m.diffuseColor = hex(color);
    m.specularColor = new BABYLON.Color3(0.05, 0.05, 0.05);
    m.alpha = alpha;
    this.mats.push(m);
    return m;
  }

  // ---------- The world ----------

  makeRoad() {
    const { scene } = this;
    const long = LENGTH + 6000;
    const ground = BABYLON.MeshBuilder.CreateGround('road-grass', { width: long, height: 6000 }, scene);
    ground.position.set(long / 2 - 2000, -2, 0);
    ground.material = this.mat('#5f9a3a');
    ground.parent = this.root;
    const road = BABYLON.MeshBuilder.CreateGround('road', { width: long, height: 470 }, scene);
    road.position.set(long / 2 - 2000, 0, 0);
    road.material = this.mat('#b98a5a');
    road.parent = this.root;
    // Dashed lines between the lanes.
    const dash = BABYLON.MeshBuilder.CreateBox('road-dash', { width: 90, height: 1, depth: 8 }, scene);
    dash.material = this.mat('#f4ecd0');
    dash.parent = this.root;
    const mats = [];
    for (const z of [-70, 70]) {
      for (let x = -1500; x < LENGTH + 2500; x += 220) mats.push(BABYLON.Matrix.Translation(x, 1, z));
    }
    thin(dash, mats);
  }

  // Pine trees all along the far side of the road (the near side would be in
  // the camera's way), and a few behind.
  makeForest() {
    const { scene } = this;
    const leaves = BABYLON.MeshBuilder.CreateCylinder('road-tree', { diameterTop: 0, diameterBottom: 120, height: 230, tessellation: 7 }, scene);
    leaves.material = this.mat('#2f7d4a');
    leaves.parent = this.root;
    const trunk = BABYLON.MeshBuilder.CreateCylinder('road-trunk', { diameter: 26, height: 60, tessellation: 6 }, scene);
    trunk.material = this.mat('#6b4a2e');
    trunk.parent = this.root;
    const tops = [];
    const bottoms = [];
    for (let x = -1500; x < LENGTH + 3000; x += 70 + Math.random() * 90) {
      for (let row = 0; row < 3; row++) {
        const z = 300 + row * 230 + Math.random() * 150;
        const k = 0.7 + Math.random() * 0.7;
        const tx = x + Math.random() * 60;
        tops.push(BABYLON.Matrix.Compose(new BABYLON.Vector3(k, k, k), BABYLON.Quaternion.Identity(), new BABYLON.Vector3(tx, 30 * k + 115 * k, z)));
        bottoms.push(BABYLON.Matrix.Compose(new BABYLON.Vector3(k, k, k), BABYLON.Quaternion.Identity(), new BABYLON.Vector3(tx, 30 * k, z)));
      }
    }
    thin(leaves, tops);
    thin(trunk, bottoms);
  }

  // The mountain at the end of the road (it looms up as you get close).
  makeMountain() {
    const { scene } = this;
    const m = BABYLON.MeshBuilder.CreateCylinder('road-mountain', { diameterTop: 0, diameterBottom: 4200, height: 3200, tessellation: 40 }, scene);
    m.position.set(LENGTH + 2600, 1600, 900);
    m.material = this.mat('#a8724e');
    m.parent = this.root;
    const snow = BABYLON.MeshBuilder.CreateCylinder('road-snow', { diameterTop: 0, diameterBottom: 1100, height: 840, tessellation: 40 }, scene);
    snow.position.set(LENGTH + 2600, 2780, 900);
    snow.material = this.mat('#f4f8ff');
    snow.parent = this.root;
  }

  // A log lying across a lane, rolling towards you.
  addLog(x, lane) {
    const node = new BABYLON.TransformNode('log', this.scene);
    node.parent = this.root;
    if (!this.logMats) this.logMats = { bark: this.mat('#6e4a2a'), wood: this.mat('#d9b27a') };
    const body = BABYLON.MeshBuilder.CreateCylinder('log', { diameter: 50, height: 120, tessellation: 12 }, this.scene);
    body.material = this.logMats.bark;
    body.rotation.x = Math.PI / 2; // (lying across the lane)
    body.parent = node;
    for (const end of [-1, 1]) {
      const ring = BABYLON.MeshBuilder.CreateCylinder('log-end', { diameter: 44, height: 2, tessellation: 12 }, this.scene);
      ring.material = this.logMats.wood;
      ring.rotation.x = Math.PI / 2;
      ring.position.z = end * 61;
      ring.parent = node;
    }
    node.position.set(x, 25, LANES[lane]);
    this.logs.push({ x, lane, node, hit: false });
  }

  // ---------- Every frame ----------

  update(now, dt) {
    const s = dt / 1000;
    const J = this.jeep;
    // Speed: back up to full after a bump.
    J.slowT = Math.min(1, J.slowT + s / RECOVER_S);
    J.speed = SPEED * (SLOW + (1 - SLOW) * J.slowT);
    if (!this.done) J.x += J.speed * s;
    else J.x += SPEED * 0.6 * s; // (rolling up to the mountain)
    J.z += (LANES[J.lane] - J.z) * Math.min(1, s * LANE_SWITCH);
    J.hop = Math.max(0, J.hop - s * 3);
    const tilt = (LANES[J.lane] - J.z) / 140; // (leans into lane changes)
    J.model.position.set(J.x, 60 * Math.sin(Math.PI * J.hop) + Math.sin(now / 70) * 1.2, J.z);
    J.model.rotation.y = -tilt * 0.35;

    // Logs: put more out ahead, roll them, bump into them.
    while (this.nextLogAt < J.x + LOG_AHEAD && this.nextLogAt < LENGTH - 600) {
      // One lane is always clear. Later on, sometimes both the others have a log.
      const free = Math.floor(Math.random() * 3);
      const others = [0, 1, 2].filter((l) => l !== free);
      const two = Math.random() < 0.35 && this.nextLogAt > 4000;
      for (const l of two ? others : [others[Math.floor(Math.random() * 2)]]) this.addLog(this.nextLogAt, l);
      this.nextLogAt += LOG_EVERY[0] + Math.random() * (LOG_EVERY[1] - LOG_EVERY[0]);
    }
    for (const g of this.logs) {
      if (g.hit) continue;
      g.x -= LOG_ROLL * s;
      g.node.position.x = g.x;
      g.node.rotation.z += LOG_ROLL * s / 25; // (rolling)
      if (!this.done && Math.abs(g.x - J.x) < 75 && Math.abs(LANES[g.lane] - J.z) < 70) this.bump(g);
    }
    for (const g of this.logs) if (!g.hit && g.x < J.x - 900) { g.node.dispose(); g.gone = true; }
    this.logs = this.logs.filter((g) => !g.gone);

    // The zombies, running after you (closer after a bump, dropping back again).
    this.zGap = Math.min(ZOMBIE_GAP, this.zGap + 25 * s);
    for (const c of this.chasers) {
      const t = now / 1000 + c.phase;
      c.m.position.set(J.x - this.zGap - c.back, Math.abs(Math.sin(t * 9)) * 6, LANES[c.lane] + Math.sin(t * 1.3) * 30);
      bobZombieArms(c.m, c.kind);
    }

    this.moveCamera(now, s);
    const f = Math.min(1, J.x / LENGTH);
    this.barFill.style.width = `${f * 100}%`;
    this.barCar.style.left = `${f * 100}%`;
    if (!this.done && J.x >= LENGTH) this.arrive();
  }

  // Bonk: the log flies off, the jeep hops and slows down, and the zombies get closer.
  bump(g) {
    g.hit = true;
    const J = this.jeep;
    J.slowT = 0;
    J.hop = 1;
    this.hits += 1;
    this.zGap = Math.max(ZOMBIE_NEAREST, this.zGap - ZOMBIE_CLOSER);
    const from = g.node.position.clone();
    const side = g.lane === 0 ? -1 : 1;
    this.world.animate(800, (t) => {
      g.node.position.set(from.x + 300 * t, from.y + 260 * Math.sin(Math.PI * t * 0.8), from.z + side * 500 * t);
      g.node.rotation.x = t * 6;
    }, () => g.node.dispose());
    this.pop('🪵 Bonk!', '#ffd84d');
  }

  // The camera starts right above the jeep (like Zombie Jeep), then swings
  // down to beside and behind it: the road in 3D.
  moveCamera(now, s) {
    const J = this.jeep;
    const t = Math.min(1, (now - this.started) / INTRO_MS);
    const e = t * t * (3 - 2 * t);
    const side = new BABYLON.Vector3(J.x - 560, 360, -640);
    const top = new BABYLON.Vector3(J.x, 1100, J.z - 2);
    const want = BABYLON.Vector3.Lerp(top, side, e);
    if (!this.camAt) this.camAt = want.clone();
    this.camAt = t < 1 ? want : BABYLON.Vector3.Lerp(this.camAt, want, Math.min(1, s * 6));
    this.camera.position.copyFrom(this.camAt);
    const look = BABYLON.Vector3.Lerp(new BABYLON.Vector3(J.x, 0, J.z), new BABYLON.Vector3(J.x + 200, 0, 40), e);
    this.camera.setTarget(look);
  }

  // The end of the road: the mountain!
  arrive() {
    this.done = true;
    const { W, H } = this.world;
    const b = el('div', 'climb-banner');
    b.innerHTML = '<div>⛰️ The Mountain!</div><div class="climb-banner-sub">You got away from the zombies!</div>';
    Object.assign(b.style, { left: `${W / 2}px`, top: `${H * 0.32}px` });
    this.ui.append(b);
    for (const c of this.chasers) c.m.setEnabled(false); // (they give up)
    setTimeout(() => { if (!this.destroyed) this.onArrive(); }, 2200);
  }

  pop(text, color) {
    const { W, H } = this.world;
    const p = el('div', 'plus');
    p.textContent = text;
    Object.assign(p.style, { left: `${W / 2}px`, top: `${H * 0.4}px`, color });
    p.style.setProperty('--rise', '-70px');
    this.ui.append(p);
    setTimeout(() => p.remove(), 900);
  }

  // ---------- Steering: swipe (or tap above / below the jeep) to change lanes ----------

  changeLane(d) {
    if (this.done) return;
    this.jeep.lane = Math.max(0, Math.min(LANES.length - 1, this.jeep.lane + d));
  }

  setUpTouch() {
    const stage = document.getElementById('stage');
    const canvas = this.scene.getEngine().getRenderingCanvas();
    const fingers = new Map();
    const down = (e) => fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, swiped: false });
    const move = (e) => {
      const f = fingers.get(e.pointerId);
      if (!f || f.swiped) return;
      const dy = e.clientY - f.y;
      if (Math.abs(dy) > SWIPE && Math.abs(dy) > Math.abs(e.clientX - f.x)) {
        f.swiped = true;
        this.changeLane(dy < 0 ? 1 : -1); // (up the screen = the far lane)
      }
    };
    const up = (e) => {
      const f = fingers.get(e.pointerId);
      fingers.delete(e.pointerId);
      if (!f || f.swiped) return;
      // A tap: above the jeep = the lane further away, below = the nearer one.
      const eng = this.scene.getEngine();
      const rect = canvas.getBoundingClientRect();
      const view = this.camera.viewport.toGlobal(eng.getRenderWidth(), eng.getRenderHeight());
      const p = BABYLON.Vector3.Project(this.jeep.model.position, BABYLON.Matrix.Identity(), this.scene.getTransformMatrix(), view);
      const jy = rect.top + p.y * rect.height / eng.getRenderHeight();
      this.changeLane(e.clientY < jy ? 1 : -1);
    };
    const key = (e) => {
      if (e.key === 'ArrowUp') this.changeLane(1);
      if (e.key === 'ArrowDown') this.changeLane(-1);
    };
    stage.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('keydown', key);
    this.stopTouch = () => {
      stage.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('keydown', key);
    };
  }
}

// Draw one mesh many times (trees, road dashes) in one go.
function thin(mesh, matrices) {
  const buf = new Float32Array(matrices.length * 16);
  matrices.forEach((m, i) => m.copyToArray(buf, i * 16));
  mesh.thinInstanceSetBuffer('matrix', buf, 16, true);
}
