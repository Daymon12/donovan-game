// The Log Road 🪵: from Zombie Jeep (wave 10) to the Mountain.
//
// At wave 10 in Zombie Jeep a road opens out of the field, and a horde of
// zombies chases you down it. Drive through and the camera swings down from
// above to beside the jeep: now it's 3D. You race along a forest road with
// the zombies running behind, and logs come rolling down the road at you.
//
//   Swipe up / down (or tap above / below the jeep) to change lanes and
//   dodge them. Hit one and it's a big bump: the jeep slows down and the
//   zombies catch up. Fast ones can reach the jeep, and the chicken gunner
//   shoots at the chase pack and at zombies running out of the trees.
//
//   Two ramp jumps open the road, then zombies run in the lanes and out of
//   the trees. The logs return after the zombie stretch. Towing a turret
//   trailer from Zombie Jeep? The first jump bounces it off.
//
// At the end of the road there's a cliff, with a big ramp right up to the
// edge: jump over the gap to the Mountain! (The zombies run straight off
// the cliff.) Then Mountain Climb starts, in the jeep.
import { button, el } from './hud.js';
import { hex } from './world.js';
import { makeJeep, makeTrailer, makeZombie, bobZombieArms } from './zombie.js';

const LENGTH = 22000;         // how long the road is
const SPEED = 590;            // driving speed
const JEEP_SCALE = 1.16;
const ZOMBIE_SCALE = 0.74;
const SLOW = 0.35;            // hit a log: down to this share of the speed...
const RECOVER_S = 1.3;        // ...and back up to full speed in this long
const LANES = [-140, 0, 140]; // the three lanes (near, middle, far)
const LANE_SWITCH = 9;        // how quickly the jeep slides over to its new lane
const LOG_ROLL = 90;          // logs roll towards you this fast
const REAR_SPACING = { slow: 420, fast: 255 };
const GUN_RANGE = 470;
const SHOT_INTERVAL_MS = 720;
const AMBUSHES = [[6100, 1], [9150, -1]];
const ROAD_ZOMBIES = [[5200, 1, 'slow'], [6500, 0, 'fast'], [7600, 2, 'slow'], [8050, 1, 'fast'], [10100, 0, 'slow'], [10600, 2, 'fast']];
const ROLLING_LOGS = [[14400, 0], [16100, 2], [18300, 1]];
const INTRO_MS = 1800;        // the camera swinging down from above to the side
const SWIPE = 25;             // a flick this far (screen pixels) changes lanes
const GRAVITY = 1600;         // pulls the jeep back down after a jump
const RAMP_LONG = 170;        // a ramp up onto a log is this long...
const RAMP_HIGH = 58;         // ...and this high at the top
const JUMP_UP = 560;          // off the top of a ramp: up this fast
const EDGE = LENGTH - 700;    // the end of the road: a cliff! (with a ramp right across, up to the edge)
const GAP = 650;              // how wide the gap is
const CLIFF_RAMP = 260;       // the cliff ramp: this long...
const CLIFF_HIGH = 80;        // ...and this high
const DROP = 620;             // how far down the bottom of the gap is
const JOIN_X = EDGE + GAP + 230;
const MOUNTAIN_AHEAD = 8200;
const TRAILER_BACK = 125;     // a towed trailer's middle is this far behind the jeep's (the next one 98 further)

export default class LogRoad {
  // trailers: how many turret trailers the jeep was towing in Zombie Jeep.
  constructor(world, ui, { onBack, prepareMountain, trailers = 0, entry = null }) {
    this.world = world;
    this.ui = ui;
    this.scene = world.scene;
    this.prepareMountain = prepareMountain;
    this.entry = entry;
    this.paint = entry?.paint || 'green';
    this.driver = entry?.driver || '#2ec4ff';
    const { scene } = this;
    const { W, H } = world;
    this.root = new BABYLON.TransformNode('logroad', scene);
    this.land = new BABYLON.TransformNode('cliff-approach', scene);
    this.land.parent = this.root;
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
    this.roadLight = this.lights.map((l) => l.intensity);
    if (entry) this.lights.forEach((l) => { l.intensity = entry.light[l.name]; });

    this.camera = new BABYLON.TargetCamera('road-cam', new BABYLON.Vector3(0, 900, -1), scene);
    this.camera.fov = W < H ? 0.92 : 0.75;
    this.camera.minZ = 5;
    this.camera.maxZ = 9000;
    this.roadFov = this.camera.fov;
    if (entry) {
      this.camera.position.copyFrom(entry.camera);
      this.camera.setTarget(entry.look);
      this.camera.fov = entry.fov;
    }
    scene.activeCamera = this.camera;

    this.ramps = [];
    this.logs = [];
    this.makeRoad();
    this.makeForest();

    // The jeep (Zombie Jeep's own), facing along the road (+x).
    const jeepMats = {
      gun: this.mat('#5d6470'), gunDark: this.mat('#2e3238'), shield: this.mat('#7fd3ff', 0.3),
      dozer: this.mat('#ffb21f'), armor: this.mat('#9aa6b8'),
    };
    const holder = new BABYLON.TransformNode('road-jeep', scene);
    holder.parent = this.root;
    const jeep = makeJeep({ world, root: holder, mats: jeepMats }, this.paint, { gunner: true });
    jeep.setDriver(this.driver);
    jeep.rotation.y = Math.PI / 2;
    jeep.scaling.setAll(entry?.scale ?? JEEP_SCALE);
    this.jeepModel = jeep;
    this.jeep = { x: 0, y: 0, z: LANES[1], lane: 1, speed: SPEED, slowT: 1, hop: 0, air: false, vx: 0, vy: 0, pitch: 0, model: holder };
    if (entry) {
      Object.assign(this.jeep, { x: entry.position.x, z: entry.position.z, speed: entry.speed });
      holder.position.copyFrom(entry.position);
      holder.rotation.y = entry.heading - Math.PI / 2;
    }
    this.shot = BABYLON.MeshBuilder.CreateBox('road-shot', { width: 5, height: 5, depth: 1 }, scene);
    this.shot.material = this.mat('#ffe14d');
    this.shot.material.emissiveColor = hex('#ffe14d');
    this.shot.parent = this.root;
    this.shot.setEnabled(false);
    this.nextShot = 0;
    // The turret trailers it was towing (a big jeep: two), hitched on behind.
    jeepMats.trailerBed = this.mat('#4d7a3a');
    this.trailers = [];
    for (let i = 0; i < Math.min(2, trailers); i++) {
      const t = makeTrailer({ world, root: holder, mats: jeepMats });
      t.rotation.y = Math.PI / 2; // (tow bar forwards, to the jeep)
      t.position.x = -TRAILER_BACK - i * 98;
      this.trailers.push(t);
    }

    // Keep a small pack behind you. The middle stretch has zombies ahead in
    // their own lanes, with two pairs that emerge from the woods.
    this.chasers = [];
    this.addChaser(-360, 0, 'fast');
    this.addChaser(-460, 2, 'slow');
    this.addChaser(-535, 1, 'slow');
    this.nextAmbush = 0;
    this.nextRoadZombie = 0;
    this.nextRollingLog = 0;

    for (const x of [1800, 3420, 12400, 19700]) this.addBigLog(x);
    this.addRamp(EDGE, null, CLIFF_RAMP, CLIFF_HIGH, 470, this.land).cliff = true;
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
    hint.textContent = 'Swipe ↑ ↓ to steer · Hit ramps to jump';
    Object.assign(hint.style, { left: `${W / 2}px`, top: `${H * 0.3}px` });
    ui.append(hint);
    setTimeout(() => hint.remove(), 4500);

    this.setUpTouch();
    this.stopFrames = world.onFrame((now, dt) => this.update(now, dt));
    window.road = this; // for testing from the browser console
  }

  destroy() {
    if (this.joined) {
      this.mountain.destroy();
      return;
    }
    this.mountain?.destroy();
    this.clearRoad();
  }

  clearRoad(keepLand = false) {
    this.destroyed = true;
    this.stopFrames();
    this.stopTouch();
    this.releaseEntry();
    const { scene } = this;
    scene.activeCamera = this.saved.camera;
    scene.clearColor = this.saved.clear;
    scene.fogMode = this.saved.fogMode;
    scene.fogColor = this.saved.fogColor;
    scene.fogStart = this.saved.fogStart;
    scene.fogEnd = this.saved.fogEnd;
    this.lights.forEach((l, i) => { l.intensity = this.savedLight[i]; });
    for (const m of this.oldStars) if (!m.isDisposed()) m.setEnabled(true);
    const kept = keepLand ? new Set(this.land.getChildMeshes().map((m) => m.material)) : new Set();
    this.root.dispose(false, false);
    for (const m of this.mats) if (!kept.has(m)) m.dispose(false, true);
    this.camera.dispose();
    this.ui.innerHTML = '';
    return kept;
  }

  releaseEntry() {
    if (!this.entry) return;
    this.entry.release();
    this.entry = null;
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

  // The road, up to the edge of a cliff; a big gap (with a river way down
  // at the bottom); then the other side, where the Mountain is.
  makeRoad() {
    const { scene } = this;
    const grass = this.mat('#5f9a3a');
    const dirt = this.mat('#a98b63');
    const rock = this.mat('#a07b5d');
    rock.emissiveColor = hex('#33251e');
    const extent = 65000;
    for (const [from, to] of [[-extent, EDGE], [EDGE + GAP, extent]]) {
      const w = to - from;
      const mid = (from + to) / 2;
      const cliff = BABYLON.MeshBuilder.CreateBox('road-cliff', { width: 950, height: DROP, depth: extent * 2 }, scene);
      cliff.position.set(to === EDGE ? EDGE - 475 : EDGE + GAP + 475, -3 - DROP / 2, 0);
      cliff.material = rock;
      cliff.parent = this.land;
      const ground = BABYLON.MeshBuilder.CreateGround('road-grass', { width: w, height: extent * 2 }, scene);
      ground.position.set(mid, -2, 0);
      ground.material = grass;
      ground.parent = this.land;
    }
    const start = this.entry ? 420 : -2000;
    const road = BABYLON.MeshBuilder.CreateGround('road', { width: EDGE - start, height: 470 }, scene);
    road.position.set((EDGE + start) / 2, 0, 0);
    road.material = dirt;
    road.parent = this.land;
    if (this.entry) this.roadStrip('forest-exit', 0, start, 130, 235, 0, dirt);
    this.roadStrip('cliff-landing', EDGE + GAP, JOIN_X + 22, 235, 72, -0.5, dirt);
    const bottom = BABYLON.MeshBuilder.CreateGround('road-bottom', { width: GAP + 200, height: extent * 2 }, scene);
    bottom.position.set(EDGE + GAP / 2, -DROP, 0);
    bottom.material = this.mat('#5a4632');
    bottom.parent = this.land;
    const river = BABYLON.MeshBuilder.CreateGround('road-river', { width: 245, height: extent * 2 }, scene);
    river.position.set(EDGE + GAP / 2, -DROP + 3, 0);
    river.material = this.mat('#3f8fd0');
    river.parent = this.land;
    // Dashed lines between the lanes.
    const dash = BABYLON.MeshBuilder.CreateBox('road-dash', { width: 90, height: 1, depth: 8 }, scene);
    dash.material = this.mat('#f4ecd0');
    dash.parent = this.land;
    const mats = [];
    for (const z of [-70, 70]) {
      for (let x = start + 500; x < EDGE - CLIFF_RAMP - 60; x += 220) {
        mats.push(BABYLON.Matrix.Translation(x, 1, z));
      }
    }
    thin(dash, mats);
  }

  roadStrip(name, near, end, nearWidth, endWidth, endY, material) {
    const landing = new BABYLON.Mesh(name, this.scene);
    const patch = new BABYLON.VertexData();
    patch.positions = [near, 0, -nearWidth, near, 0, nearWidth, end, endY, -endWidth, end, endY, endWidth];
    patch.indices = [0, 2, 1, 1, 2, 3];
    patch.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
    patch.applyToMesh(landing);
    landing.material = material;
    landing.parent = this.land;
  }

  // Thick woods on the far shoulder and a sparser line along the near side.
  makeForest() {
    const { scene } = this;
    const leaves = BABYLON.MeshBuilder.CreateCylinder('road-tree', { diameterTop: 0, diameterBottom: 120, height: 230, tessellation: 7 }, scene);
    leaves.material = this.mat('#2f7d4a');
    leaves.parent = this.land;
    const trunk = BABYLON.MeshBuilder.CreateCylinder('road-trunk', { diameter: 26, height: 60, tessellation: 6 }, scene);
    trunk.material = this.mat('#6b4a2e');
    trunk.parent = this.land;
    const tops = [];
    const bottoms = [];
    for (let x = this.entry ? 170 : -1500; x < JOIN_X + 65; x += 70 + Math.random() * 90) {
      if (x > EDGE - 100 && x < EDGE + GAP + 40) continue; // (none over the gap)
      for (let row = 0; row < 4; row++) {
        if (row === 3 && Math.random() < 0.65) continue;
        const z = row === 3 ? -440 - Math.random() * 135 : 300 + row * 230 + Math.random() * 150;
        const k = row === 3 ? 0.5 + Math.random() * 0.3 : 0.7 + Math.random() * 0.7;
        const tx = x + Math.random() * 60;
        // Leave a break in the trees where each pair runs onto the road.
        if (Math.abs(z) < 660 && AMBUSHES.some(([ax, side]) => z * side > 0 && Math.abs(tx - ax) < 155)) continue;
        tops.push(BABYLON.Matrix.Compose(new BABYLON.Vector3(k, k, k), BABYLON.Quaternion.Identity(), new BABYLON.Vector3(tx, 30 * k + 115 * k, z)));
        bottoms.push(BABYLON.Matrix.Compose(new BABYLON.Vector3(k, k, k), BABYLON.Quaternion.Identity(), new BABYLON.Vector3(tx, 30 * k, z)));
      }
    }
    thin(leaves, tops);
    thin(trunk, bottoms);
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
    this.logs.push({ x, lane, node, hit: false, fixed: false });
  }

  // A big log right across the road, with a ramp up onto it
  // in the middle lane (the near and far lanes: bonk!).
  addBigLog(x) {
    if (!this.logMats) this.logMats = { bark: this.mat('#6e4a2a'), wood: this.mat('#d9b27a') };
    const node = new BABYLON.TransformNode('big-log', this.scene);
    node.parent = this.root;
    const body = BABYLON.MeshBuilder.CreateCylinder('log', { diameter: 60, height: 470, tessellation: 14 }, this.scene);
    body.material = this.logMats.bark;
    body.rotation.x = Math.PI / 2;
    body.parent = node;
    for (const end of [-1, 1]) {
      const ring = BABYLON.MeshBuilder.CreateCylinder('log-end', { diameter: 53, height: 2, tessellation: 14 }, this.scene);
      ring.material = this.logMats.wood;
      ring.rotation.x = Math.PI / 2;
      ring.position.z = end * 236;
      ring.parent = node;
    }
    node.position.set(x, 30, 0);
    for (const lane of [0, 2]) this.logs.push({ x, lane, node, hit: false, fixed: true });
    this.addRamp(x - 26, 1, RAMP_LONG + 20, RAMP_HIGH + 8, 120);
  }

  // A wooden ramp, up to x1 (in a lane, or lane null: right across the road).
  addRamp(x1, lane, long, high, width, parent = this.root) {
    if (!this.rampMat) this.rampMat = this.mat('#c99a5e');
    const z = lane == null ? 0 : LANES[lane];
    const plank = BABYLON.MeshBuilder.CreateBox('ramp', { width: Math.hypot(long, high), height: 8, depth: width }, this.scene);
    plank.material = this.rampMat;
    plank.parent = parent;
    plank.rotation.z = Math.atan2(high, long);
    plank.position.set(x1 - long / 2, high / 2 - 3, z);
    const post = BABYLON.MeshBuilder.CreateBox('ramp-post', { width: 12, height: high, depth: width - 10 }, this.scene);
    post.material = this.rampMat;
    post.parent = parent;
    post.position.set(x1 - 8, high / 2 - 2, z);
    const r = { x0: x1 - long, x1, h: high, lane };
    this.ramps.push(r);
    return r;
  }

  // ---------- Every frame ----------

  update(now, dt) {
    const s = dt / 1000;
    const J = this.jeep;
    const entry = this.entry;
    const intro = Math.min(1, (now - this.started) / INTRO_MS);
    // Speed: back up to full after a bump.
    J.slowT = Math.min(1, J.slowT + s / RECOVER_S);
    const cruise = entry ? entry.speed + (SPEED - entry.speed) * intro : SPEED;
    J.speed = cruise * (SLOW + (1 - SLOW) * J.slowT);
    if (J.air) J.x += J.vx * s; // (flying!)
    else if (!this.done) J.x += J.speed * s;
    else J.x += SPEED * 0.6 * s; // (rolling up to the mountain)
    if (!this.mountain && J.x > JOIN_X - MOUNTAIN_AHEAD) {
      this.mountain = this.prepareMountain(this.paint, this.driver);
      this.mountain.prepareRoadView(JOIN_X, JEEP_SCALE);
    }
    if (J.x > EDGE - 640) J.lane = 1;
    J.z += (LANES[J.lane] - J.z) * Math.min(1, s * LANE_SWITCH);
    J.hop = Math.max(0, J.hop - s * 3);
    this.ride(s);
    const tilt = (LANES[J.lane] - J.z) / 140; // (leans into lane changes)
    J.model.position.set(J.x, J.y + 60 * Math.sin(Math.PI * J.hop) + (J.air ? 0 : Math.sin(now / 70) * 1.2), J.z);
    J.model.rotation.y = -tilt * 0.35 + (entry ? (entry.heading - Math.PI / 2) * (1 - intro) : 0);
    J.model.rotation.z = J.pitch; // (nose up going up a ramp)
    if (entry && intro < 1) {
      this.jeepModel.scaling.setAll(entry.scale + (JEEP_SCALE - entry.scale) * intro);
      this.lights.forEach((l, i) => { l.intensity = entry.light[l.name] + (this.roadLight[i] - entry.light[l.name]) * intro; });
    } else if (entry) {
      this.jeepModel.scaling.setAll(JEEP_SCALE);
      this.lights.forEach((l, i) => { l.intensity = this.roadLight[i]; });
      if (J.x > 2300) this.releaseEntry();
    }

    const rolling = ROLLING_LOGS[this.nextRollingLog];
    if (rolling && rolling[0] < J.x + 950) {
      this.addLog(...rolling);
      this.nextRollingLog += 1;
    }
    for (const g of this.logs) {
      if (g.hit) continue;
      if (!g.fixed) {
        g.x -= LOG_ROLL * s;
        g.node.position.x = g.x;
        g.node.rotation.z += LOG_ROLL * s / 25; // (rolling)
      }
      // (Up in the air you fly right over them.)
      if (!this.done && J.y < 35 && Math.abs(g.x - J.x) < 75 && Math.abs(LANES[g.lane] - J.z) < 70) this.bump(g);
    }
    for (const g of this.logs) if (!g.hit && g.x < J.x - 900) { if (!g.node.isDisposed()) g.node.dispose(); g.gone = true; }
    this.logs = this.logs.filter((g) => !g.gone);

    this.moveChasers(now, s);
    this.updateGunner(now, s);
    this.moveCamera(now, s);
    const f = Math.min(1, J.x / LENGTH);
    this.barFill.style.width = `${f * 100}%`;
    this.barCar.style.left = `${f * 100}%`;
    if (J.cliff && !J.air && J.x >= JOIN_X) this.arrive();
  }

  addChaser(x, lane, kind, { oncoming = false, treeSide = 0 } = {}) {
    const m = makeZombie(this, kind);
    m.scaling.setAll(ZOMBIE_SCALE);
    m.position.set(x, 0, treeSide ? treeSide * (kind === 'fast' ? 480 : 540) : LANES[lane]);
    m.rotation.y = oncoming ? -Math.PI / 2 : Math.PI / 2;
    this.chasers.push({ m, kind, lane, oncoming, treeSide, vx: oncoming ? -120 : SPEED,
      health: kind === 'fast' ? 2 : 1, phase: Math.random() * 6 });
  }

  moveChasers(now, s) {
    const J = this.jeep;
    const roadZombie = ROAD_ZOMBIES[this.nextRoadZombie];
    if (roadZombie && J.x > roadZombie[0] - 780) {
      this.addChaser(...roadZombie, { oncoming: true });
      this.nextRoadZombie += 1;
    }
    const ambush = AMBUSHES[this.nextAmbush];
    if (ambush && J.x > ambush[0] - 500) {
      const [x, side] = ambush;
      this.addChaser(x - 50, side > 0 ? 2 : 0, 'fast', { oncoming: true, treeSide: side });
      this.addChaser(x + 65, 1, 'slow', { oncoming: true, treeSide: side });
      this.nextAmbush += 1;
    }
    for (const c of this.chasers) {
      const p = c.m.position;
      if (c.down) {
        c.down += s;
        p.z += (c.knock || 0) * s * Math.max(0, 1 - c.down * 2);
        c.m.rotation.x = -Math.min(Math.PI / 2, c.down * 8);
        continue;
      }
      if (c.fall) {
        c.fall.vy -= GRAVITY * s;
        p.x += 200 * s;
        p.y += c.fall.vy * s;
        c.m.rotation.x += s * 4;
        continue;
      }
      const t = now / 1000 + c.phase;
      const gap = J.x - p.x;
      if (c.oncoming && gap > 170 && !c.treeSide) c.oncoming = false;
      if (!c.oncoming && c.kind === 'fast' && !c.lungeUntil && J.speed < 485 && gap < 290 && Math.abs(p.z - J.z) < 65) {
        c.lungeUntil = now + 850;
      }
      let speed = J.speed + Math.max(-210, Math.min(c.kind === 'fast' ? 125 : 45, (gap - REAR_SPACING[c.kind]) * 1.5));
      if (c.oncoming) speed = c.treeSide ? -125 : c.kind === 'fast' ? -215 : -130;
      if (now < c.lungeUntil) speed = 680;
      c.vx += Math.max(-490 * s, Math.min(490 * s, speed - c.vx));
      const laneZ = LANES[c.lane] + Math.sin(t * 2) * 16;
      const laneSpeed = c.treeSide ? 390 : 95;
      const vz = Math.max(-laneSpeed, Math.min(laneSpeed, (laneZ - p.z) * 5));
      p.x += c.vx * s;
      p.z += vz * s;
      if (c.treeSide && Math.abs(p.z) < 245) c.treeSide = 0;
      const want = Math.atan2(c.vx, vz);
      const turn = want - c.m.rotation.y;
      c.m.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, s * 9);
      p.y = Math.abs(Math.sin(t * 11)) * 6;
      bobZombieArms(c.m, c.kind);
      if (p.x > EDGE) {
        c.fall = { vy: 250 };
        if (!this.fell) { this.fell = true; this.pop('🧟 Aaaaah!', '#9dff6a'); }
      } else if (!this.done && J.y < 35 && Math.abs(J.x - p.x) < 94 && Math.abs(J.z - p.z) < 52) {
        c.down = 0.001;
        c.knock = (p.z < J.z ? -1 : 1) * 430;
        J.slowT = Math.min(J.slowT, 0.7);
        this.pop(c.oncoming ? '🧟 Bonk!' : '🧟 At the bumper!', '#9dff6a');
      }
    }
    this.chasers = this.chasers.filter((c) => {
      const p = c.m.position;
      if (!(c.down > 0.65 || p.y < -DROP || p.x < J.x - 1150)) return true;
      c.m.dispose();
      return false;
    });
  }

  updateGunner(now, s) {
    if (now >= this.shotUntil) this.shot.setEnabled(false);
    const J = this.jeep;
    const turret = this.jeepModel.turret;
    let target = null;
    let closest = GUN_RANGE;
    if (!this.done && !J.cliff) {
      for (const c of this.chasers) {
        if (c.down || c.fall || (c.treeSide && Math.abs(c.m.position.z) > 325)) continue;
        const p = c.m.position;
        const distance = Math.hypot(p.x - J.x, p.z - J.z);
        if (distance < closest) { closest = distance; target = c; }
      }
    }
    if (!target) {
      turret.rotation.y *= 1 - Math.min(1, s * 4);
      return;
    }
    const to = target.m.position.add(new BABYLON.Vector3(0, 55 * ZOMBIE_SCALE, 0));
    J.model.computeWorldMatrix(true);
    const jeepMatrix = this.jeepModel.computeWorldMatrix(true);
    const local = BABYLON.Vector3.TransformCoordinates(to, BABYLON.Matrix.Invert(jeepMatrix));
    const want = Math.atan2(local.x - turret.position.x, local.z - turret.position.z);
    const diff = Math.atan2(Math.sin(want - turret.rotation.y), Math.cos(want - turret.rotation.y));
    const delta = Math.max(-9 * s, Math.min(9 * s, diff));
    turret.rotation.y += delta;
    if (Math.abs(diff - delta) > 0.17 || now < this.nextShot) return;

    this.nextShot = now + SHOT_INTERVAL_MS;
    this.shotUntil = now + 90;
    const from = BABYLON.Vector3.TransformCoordinates(new BABYLON.Vector3(0, 5, 52), turret.computeWorldMatrix(true));
    const aim = to.subtract(from);
    this.shot.position.copyFrom(BABYLON.Vector3.Center(from, to));
    this.shot.rotation.set(-Math.atan2(aim.y, Math.hypot(aim.x, aim.z)), Math.atan2(aim.x, aim.z), 0);
    this.shot.scaling.z = aim.length();
    this.shot.setEnabled(true);
    target.health -= 1;
    if (target.health === 0) target.down = 0.001;
  }

  // Ramps and jumps: up a ramp (in its lane), off the top into the air,
  // and back down again (the cliff jump lands you at the Mountain).
  ride(s) {
    const J = this.jeep;
    if (J.air) {
      J.vy -= GRAVITY * s;
      J.y += J.vy * s;
      J.pitch = Math.max(-0.4, Math.min(0.4, (J.vy / J.vx) * 0.5));
      const overGap = J.x > EDGE && J.x < EDGE + GAP;
      if (J.y <= 0 && J.vy < 0 && !overGap) {
        // Landed! (a little bounce)
        Object.assign(J, { y: 0, air: false, pitch: 0, hop: 0.35 });
      }
      return;
    }
    J.y = 0;
    J.pitch = 0;
    for (const r of this.ramps) {
      if (r.used || J.x < r.x0 || J.x > r.x1 + 40) continue;
      if (r.lane != null && Math.abs(LANES[r.lane] - J.z) > 70) continue;
      const f = (J.x - r.x0) / (r.x1 - r.x0);
      if (f < 1) {
        J.y = f * r.h;
        J.pitch = Math.atan2(r.h, r.x1 - r.x0);
      } else this.launch(r);
      return;
    }
  }

  // Off the top of ramp r: JUMP!
  launch(r) {
    r.used = true;
    const J = this.jeep;
    Object.assign(J, { air: true, y: r.h });
    if (r.cliff) {
      // The big one: always far enough to get right over the gap.
      J.cliff = true;
      J.vx = SPEED;
      const t = (GAP + 300) / J.vx;
      J.vy = (GRAVITY * t * t / 2 - r.h) / t;
      this.pop('🚀 JUMP!!', '#ffd84d');
    } else {
      J.vx = J.speed;
      J.vy = JUMP_UP;
      this.pop('🚀 Jump!', '#7fe3ff');
    }
    this.dropTrailers();
  }

  // Bump! Any trailers bounce right off the back, tumble over and land on
  // their sides in the road (and get left behind).
  dropTrailers() {
    if (!this.trailers.length) return;
    const J = this.jeep;
    this.trailers.forEach((t, i) => {
      const from = new BABYLON.Vector3(J.x + t.position.x, J.y, J.z);
      t.parent = this.root;
      t.position.copyFrom(from);
      const side = i % 2 ? -1 : 1;
      this.world.animate(1100, (k) => {
        t.position.set(from.x + 260 * k, Math.max(0, from.y * (1 - k)) + 220 * Math.sin(Math.PI * k) + 30 * k, from.z + side * 110 * k);
        t.rotation.z = side * Math.PI * 2.5 * k; // (rolls over and over: ends up on its side)
        t.rotation.x = Math.sin(Math.PI * k) * 0.4;
      });
    });
    this.trailers = [];
    setTimeout(() => { if (!this.destroyed) this.pop('😱 The trailer bounced off!', '#ff9f1a'); }, 600);
  }

  // Bonk: the log flies off, the jeep hops and slows down, and the zombies get closer.
  // (A fixed log - the big one, or one with a ramp - stays put: you bounce over it.)
  bump(g) {
    g.hit = true;
    const J = this.jeep;
    J.slowT = 0;
    J.hop = 1;
    this.hits += 1;
    this.dropTrailers();
    if (g.fixed) {
      this.pop('🪵 Bonk!', '#ffd84d');
      return;
    }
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
    const reveal = Math.max(0, Math.min(1, (J.x - EDGE + 940) / 700));
    const side = new BABYLON.Vector3(J.x - 500 - 130 * reveal, 580 + J.y * 0.65 + 430 * reveal, -735 - 225 * reveal);
    const entry = this.entry;
    const travel = entry ? new BABYLON.Vector3(J.x - entry.position.x, 0, J.z - entry.position.z) : null;
    const top = entry ? entry.camera.add(travel) : new BABYLON.Vector3(J.x, 1100, J.z - 2);
    const want = BABYLON.Vector3.Lerp(top, side, e);
    if (!this.camAt) this.camAt = want.clone();
    this.camAt = t < 1 ? want : BABYLON.Vector3.Lerp(this.camAt, want, Math.min(1, s * 6));
    this.camera.position.copyFrom(this.camAt);
    const startLook = entry ? entry.look.add(travel) : new BABYLON.Vector3(J.x, 0, J.z);
    const look = BABYLON.Vector3.Lerp(startLook, new BABYLON.Vector3(J.x + 65 + 125 * reveal, J.y * 0.45 - 110 * reveal, 20), e);
    this.camera.fov = entry ? entry.fov + (this.roadFov - entry.fov) * e : this.roadFov;
    this.camera.setTarget(look);
  }

  // The same landscape and camera framing carry through to Mountain Climb.
  arrive() {
    this.done = true;
    this.joined = true;
    const entry = {
      position: this.jeep.model.position.clone(), speed: this.jeep.vx,
      camera: this.camera.position.clone(), look: this.camera.getTarget().clone(), fov: this.camera.fov,
      land: this.land, saved: { ...this.saved, light: this.savedLight }, stars: this.oldStars, // (the lights from before the road, too)
      sky: this.scene.clearColor.clone(), fog: this.scene.fogColor.clone(),
      fogStart: this.scene.fogStart, fogEnd: this.scene.fogEnd,
      light: this.lights.map((l) => l.intensity),
    };
    this.land.parent = null;
    entry.materials = this.clearRoad(true);
    this.mountain.enterFromRoad(entry);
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
    if (this.done || this.jeep.x > EDGE - 640) return;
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
