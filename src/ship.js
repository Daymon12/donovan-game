// A player's ship (Kenney 3D model). Follows a finger inside its own zone
// and shoots.
//
// zone   = the area the ship may move in (its strip behind its line),
//          as { left, right, top, bottom } in board pixels.
//          The ship can never leave its zone, so it can't cross its line.
// facing = 'up' (bottom player) or 'down' (top player).
//
// How each power fires while your finger is down:
//   ⚡ Electric - a steady stream of bolts.
//   ❄ Ice      - an ice crystal grows at the tip of the gun; when it's full,
//                a big ice blast fires. Then a cool-down before it can charge again.
//                Getting hit by the other player resets the charge.
//   🔥 Lava     - one fireball, then a cool-down (longer than the ice's).
//
// Built ships (see shipbuilder.js / shipparts.js): every gun fires from where
// it sits on the ship; boosters and size set the speed; hull sets the health.
// With no built ship, the classic Kenney ship is used.
//
// Health: 10 hits destroys the ship. It has 3 lives: after blowing up it
// comes back (with full health and a short safe time) until all 3 are used.
import * as settings from './settings.js';
import { paint, setVisibility, hex, glowMaterial } from './world.js';
import { makeBullet } from './bullets.js';
import * as shipParts from './shipparts.js';

const SHIP_SIZE = 84;        // how big the ship is on screen (pixels)
const FOLLOW_SPEED = 0.25;   // 0..1, how quickly the ship catches up to the finger
const FINGER_OFFSET = 70;    // ship sits this far ahead of the finger so it stays visible
const FIRE_EVERY_MS = 180;   // time between electric bolts while the finger is down
const ICE_CHARGE_MS = 1200;  // how long the ice takes to grow to full
const ICE_COOLDOWN_MS = 3000;  // wait after an ice blast before it can charge again
const LAVA_COOLDOWN_MS = 4500; // wait after a fireball before the next one
const ICE_BLAST_SIZE = 2.4;  // the ice blast is this many times bigger than a normal bullet
const ICE_BLAST_SPEED = 1.4; // ...and this many times faster
export const MAX_HEALTH = 10; // hits per life
export const MAX_LIVES = 3;   // ships per game
const RESPAWN_MS = 1500;      // wait before coming back after blowing up
const SAFE_MS = 1500;         // can't be hit for this long after coming back
const HALF_W = 36;            // half the ship's size, for keeping it inside its zone
const HALF_H = 40;
const HIT_W = 26;             // hit box (a bit smaller than the ship, so near-misses don't count)
const HIT_H = 30;
// Which way the Kenney ship model points; turn it so its nose faces "up" on screen.
const MODEL_TURN = Math.PI;
const CELL = 22;
const ZOOM_MIN = 0.15;      // all the way zoomed out (explore.js ZOOM_MIN): the full light-speed jet
// ⚡ Lightning heats the guns up. Let go before the bar is full - if it fills
// up, the guns overheat and are stuck for a while.
const HEAT_FULL_MS = 3000;     // nonstop lightning fills the heat bar in this long
const HEAT_COOL_MS = 1500;     // ...and an empty-handed bar cools from full in this long
const OVERHEAT_MS = 4000;      // overheated: stuck this long (less with solar wings)
// Open space thrusters (the Boost button), like a moon lander:
const BOOST_PUSH = 420;        // how hard the thrusters push (pixels/second, every second)
const BOOST_TOP = 3.5;         // boosting can reach this many times the normal cruise speed
const COAST_SLOWING = 0.85;    // coasting keeps this much of its speed each second
const COAST_NUDGE = 160;       // steering while coasting: little side thrusters               // a built ship's squares are this many pixels
// Bullet speed and size come from the Settings screen (see settings.js).

const COOLDOWNS = { freeze: ICE_COOLDOWN_MS, lava: LAVA_COOLDOWN_MS };

export default class Ship {
  constructor(game, x, y, { zone, facing, name, color, player }) {
    this.game = game;
    this.world = game.world;
    this.name = name;
    this.color = color;               // e.g. '#2ec4ff'
    this.zone = zone;
    this.dy = facing === 'up' ? -1 : 1;
    this.home = { x, y };
    this.x = x;
    this.y = y;
    this.target = { x, y };
    this.firing = false;      // shooting right now (the big shoot button is held)
    this.fireHeld = false;
    this.stick = null;        // joystick steering: { x, y } from -1 to 1, while a finger's down
    this.lastShot = 0;
    this.pointerId = null;   // which finger is driving this ship
    this.power = 'electric'; // picked with the power buttons
    this.bullets = [];
    this.iceCharge = 0;      // 0 = empty, 1 = full (fires)
    this.readyAt = { freeze: 0, lava: 0 }; // when each cool-down ends

    this.heat = 0;            // ⚡ heat bar: 0 = cool, 1 = overheated
    this.overheatUntil = 0;
    this.lives = MAX_LIVES;
    this.alive = true;
    this.safeUntil = 0;
    this.flashUntil = 0;

    // f = 1 facing up, -1 facing down: gun spots are measured for a ship
    // facing up, so the top player's are turned round.
    this.f = -this.dy;
    // Which way the nose points (0 = up the screen, PI = down). In the normal
    // game it never changes; in open space (free = true) the ship turns to
    // face where it flies.
    this.heading = facing === 'up' ? 0 : Math.PI;
    this.free = false;
    this.finger = null; // in open space: where the finger is on the screen
    const design = player && shipParts.load(player);
    if (design) this.buildFrom(design, color);
    else {
      // The classic 3D model: Kenney's ship, with its orange parts painted in our colour.
      this.model = this.world.spawn('ship', SHIP_SIZE);
      this.modelTurn = MODEL_TURN;
      const mine = hex(color);
      paint(this.model, (c) => (isColourful(c) ? mine : c));
      Object.assign(this, { halfW: HALF_W, halfH: HALF_H, hitW: HIT_W, hitH: HIT_H, follow: FOLLOW_SPEED, maxHealth: MAX_HEALTH,
        gasCap: 1, burn: 1, hasHook: false, heatUp: 1, coolDown: 1, repair: 0 });
      this.guns = [{ ox: 0, muzzle: -HALF_H, P: { shots: [0], rate: 1, speed: 1, size: 1 }, last: 0 }];
      this.flames = [];
    }
    this.model.parent = game.root;
    this.health = this.maxHealth;

    // The ice crystal that grows at the tip of the gun while charging.
    this.chargeMesh = makeBullet(this.world.scene, 'freeze', color, 1);
    this.chargeMesh.parent = game.root;
    this.chargeMesh.setEnabled(false);

    this.place();
  }

  // A ship made in the builder: one 3D model from its parts.
  buildFrom(design, color) {
    this.built = true;
    this.model = shipParts.buildModel(this.world.scene, design, color, CELL);
    this.modelTurn = 0;
    const b = shipParts.bounds(design);
    const st = shipParts.stats(design);
    this.halfW = b.w * CELL / 2;
    this.halfH = b.h * CELL / 2;
    this.hitW = this.halfW * 0.75;
    this.hitH = this.halfH * 0.75;
    this.follow = st.follow;
    this.maxHealth = st.maxHealth;
    this.gasCap = st.gasCap;      // tank size (1 = normal)
    this.burn = st.burn;          // how thirsty the boosters are
    this.hasHook = st.hook;
    this.repair = st.repair;      // Repair Bots (fix rock damage while you fly)
    this.heatUp = st.heatUp;
    this.coolDown = st.coolDown;
    const hook = this.model.parts.find((p) => p.P.kind === 'hook');
    if (hook) this.hookAt = { ox: hook.ox, oy: hook.oy + CELL * 0.45 };
    // Guns, front ones first (the ice blast comes out of the front one).
    this.guns = this.model.parts.filter((p) => p.P.kind === 'gun')
      .map((p) => ({ ox: p.ox, muzzle: p.oy - p.P.h * CELL / 2, P: p.P, node: p.node, last: 0 }))
      .sort((a, b2) => a.muzzle - b2.muzzle);
    this.flames = this.model.parts.filter((p) => p.node.flame)
      .map((p) => ({ mesh: p.node.flame, len: p.node.flameLen, z0: p.node.flame.position.z }));
  }

  // The classic ship's jet out the back (open space only): an orange flame
  // with a white-hot middle. Its base sits at the origin and it points along -z,
  // so scaling.z is how long it is (pixels) and scaling.x how wide.
  makeJet() {
    const scene = this.world.scene;
    const jet = new BABYLON.TransformNode('jet', scene);
    jet.parent = this.model.parent;
    for (const [color, wide] of [['#ff9a2e', 1], ['#fff6c8', 0.45]]) {
      const cone = BABYLON.MeshBuilder.CreateCylinder('jet', { diameterTop: 0, diameterBottom: wide, height: 1, tessellation: 12 }, scene);
      cone.material = glowMaterial(scene, color);
      cone.rotation.x = -Math.PI / 2; // the point goes backward
      cone.position.z = -0.5;
      cone.position.y = wide < 1 ? 0.5 : 0; // (the white part on top)
      cone.parent = jet;
    }
    return jet;
  }

  // Booster flames: small up close, bigger while moving, always flickering a
  // little. Zoomed out they stretch into a long light-speed jet, almost as
  // long as the ship all the way out.
  burnFlames(now, moved) {
    const z = this.free ? this.world.zoom : 1;
    const far = Math.max(0, Math.min(1, (1 - z) / (1 - ZOOM_MIN))) ** 1.5;
    const go = Math.min(1, moved * z * 2.5); // (how fast it looks on the screen)
    const blast = this.engine === 2 ? 1 : 0; // boosting: big flames
    const power = Math.max(Math.min(1, moved * z * 6), blast); // (just cruising is enough for light speed)
    const shipLen = this.halfH * 2;
    for (const [i, fl] of this.flames.entries()) {
      const flicker = 0.12 * Math.sin(now / 45 + i * 2);
      const k = 0.4 + go * 0.9 + blast * 0.9 + flicker + far * power * shipLen * 0.85 / fl.len;
      fl.mesh.scaling.y = k;
      fl.mesh.scaling.x = fl.mesh.scaling.z = 1 + far * power * 0.5; // a fatter beam far out
      fl.mesh.position.z = fl.z0 + fl.len / 2 * (1 - k); // (the base stays on the booster)
    }
    if (this.built || !this.free) return;
    // The classic ship: its own jet, stuck to the back.
    this.jet ||= this.makeJet();
    const flicker = 2.5 * Math.sin(now / 40);
    const len = 8 + go * 20 + blast * 22 + flicker + far * power * shipLen * 0.85;
    const big = this.looksBigger();
    const back = this.turn(0, HALF_H * 0.7 * big);
    this.jet.position.copyFrom(this.world.at(this.x + back.x, this.y + back.y, 18));
    this.jet.rotation.y = this.heading;
    this.jet.scaling.set((12 + far * power * 10 + flicker) * big, 1, Math.max(4, len) * big);
  }

  // A spot measured on the ship as if it faced up (lx right, ly down)
  // -> how far that is from the ship's centre on the board, turned the way it faces.
  turn(lx, ly) {
    const c = Math.cos(this.heading);
    const s = Math.sin(this.heading);
    return { x: lx * c - ly * s, y: lx * s + ly * c };
  }

  // Where gun g's barrel ends, on the board.
  muzzleOf(g) {
    const o = this.turn(g.ox, g.muzzle);
    return { x: this.x + o.x, y: this.y + o.y };
  }

  // Called by the game when this ship's finger moves.
  aimAt(x, y) {
    if (this.free) {
      this.finger = { x, y };
      return;
    }
    this.target.x = x;
    this.target.y = y + this.dy * FINGER_OFFSET;
  }

  // Picked a power button. Switching away from ice loses the charge.
  setPower(key) {
    if (key !== this.power) this.iceCharge = 0;
    this.power = key;
  }

  // 0..1: how much of this power's cool-down is left (0 = ready).
  cooldownLeft(key, now) {
    const total = COOLDOWNS[key];
    if (!total) return 0;
    return Math.max(0, (this.readyAt[key] - now) / total);
  }

  // Fire right away if this power is ready (a quick tap fires straight away).
  tryFire(now) {
    if (!this.alive) return;
    if (this.power === 'electric') {
      if (now < this.overheatUntil) return; // too hot!
      // Each gun keeps its own pace (big guns are slower, lasers quicker).
      for (const g of this.guns) {
        if (now - g.last > FIRE_EVERY_MS * g.P.rate) {
          this.shoot('electric', g);
          g.last = now;
        }
      }
    } else if (this.power === 'lava' && now >= this.readyAt.lava) {
      for (const g of this.guns) this.shoot('lava', g);
      this.readyAt.lava = now + LAVA_COOLDOWN_MS;
    }
    // Ice doesn't fire on a tap: it charges in update() while the finger is down.
  }

  update(now, dt) {
    this.moveBullets(dt);
    if (!this.alive) {
      this.chargeMesh.setEnabled(false);
      return;
    }

    const oldX = this.x;
    const oldY = this.y;
    // Joystick: aim a little way ahead in the direction the stick is pushed.
    if (this.stick) {
      const reach = this.free ? 400 : 45;
      this.target.x = this.x + this.stick.x * reach;
      this.target.y = this.y + this.stick.y * reach;
    }
    let lean;
    if (this.free) {
      lean = this.flyFree(dt);
    } else {
      // Glide toward the finger (same feel at any frame rate)...
      const k = 1 - Math.pow(1 - this.follow, dt / (1000 / 60));
      this.x += (this.target.x - this.x) * k;
      this.y += (this.target.y - this.y) * k;

      // ...but stay inside the zone (this is what makes the line a wall).
      const z = this.zone;
      this.x = clamp(this.x, z.left + this.halfW, z.right - this.halfW);
      this.y = clamp(this.y, z.top + this.halfH, z.bottom - this.halfH);
      // Lean into turns, like a real spaceship banking.
      lean = clamp((this.x - oldX) / Math.max(dt, 1) * 0.6, -0.6, 0.6) * -this.dy;
    }
    const moved = Math.hypot(this.x - oldX, this.y - oldY) / Math.max(dt, 1);
    this.aimTurrets();
    this.burnFlames(now, moved);
    this.model.rotation.z += (lean - this.model.rotation.z) * 0.2;

    this.heatGuns(now, dt);
    this.autoFire(now);
    if (this.firing) {
      this.tryFire(now);
      // Ice: grow the crystal; when full, blast it.
      if (this.power === 'freeze' && now >= this.readyAt.freeze && this.guns[0]) {
        this.iceCharge += dt / ICE_CHARGE_MS;
        if (this.iceCharge >= 1) {
          this.iceCharge = 0;
          this.shoot('iceblast', this.guns[0]);
          this.readyAt.freeze = now + ICE_COOLDOWN_MS;
          const tip = this.muzzleOf(this.guns[0]);
          const ahead = this.turn(0, -20);
          this.world.burst(tip.x + ahead.x, tip.y + ahead.y, {
            count: 8, color: '#dff8ff', size: [5, 10], dist: [20, 50], ms: 250,
          });
        }
      }
    }

    this.place();
    this.drawCharge(now);

    // Flicker when hit, blink while safe after coming back.
    let v = 1;
    if (now < this.flashUntil) v = 0.3;
    else if (now < this.safeUntil) v = Math.floor(now / 125) % 2 ? 0.25 : 1;
    setVisibility(this.model, v);
  }

  // ---------- Tap a rock: chase it and shoot it ----------
  //
  // Out in space, tapping an asteroid picks it (a red ring goes round it):
  // the ship flies over, stops a little way off, turns to face it and shoots
  // until it's smashed. Tap another rock to switch, or empty space to stop
  // shooting and fly there like normal. Without a picked rock it doesn't shoot
  // by itself.

  // rock = the asteroid to go after, or null to let it go.
  chase(rock) {
    if (rock === this.prey) return;
    this.prey = rock;
    if (!rock) {
      this.firing = this.fireHeld;
      this.target = { x: this.x, y: this.y };
    }
    this.markPrey(performance.now());
  }

  // The rock it's chasing, if it's still there (smashed or gone: stop).
  chasing() {
    const r = this.prey;
    if (!r) return null;
    if (r.scored || !this.alive || this.controlsOff || !(this.game.rocks || []).includes(r)) {
      this.chase(null);
      return null;
    }
    return r;
  }

  // How far off the rock to stop: clear of it, close enough to hit it.
  standOff(rock) {
    return rock.r + this.halfH + 110;
  }

  // Facing the rock (and near enough): fire! (The shoot button still works too.)
  autoFire(now) {
    const rock = this.chasing();
    this.markPrey(now);
    if (!rock) return;
    const goal = Math.atan2(rock.x - this.x, -(rock.y - this.y));
    const off = Math.abs(Math.atan2(Math.sin(goal - this.heading), Math.cos(goal - this.heading)));
    const near = Math.hypot(rock.x - this.x, rock.y - this.y) < this.standOff(rock) + 450;
    // ⚡ Lightning: rest the guns just before they'd get too hot, then carry on.
    if (this.power === 'electric') {
      if (this.heat > 0.85) this.resting = true;
      else if (this.heat < 0.35) this.resting = false;
    } else {
      this.resting = false;
    }
    this.firing = this.fireHeld || (off < 0.3 && near && !this.resting);
  }

  // The red ring round the picked rock (it pulses a little).
  markPrey(now) {
    const rock = this.prey;
    if (!rock) {
      this.preyRing?.setEnabled(false);
      return;
    }
    if (!this.preyRing) {
      const scene = this.world.scene;
      this.preyRing = BABYLON.MeshBuilder.CreateTorus('prey', { diameter: 1, thickness: 0.06, tessellation: 40 }, scene);
      this.preyRing.material = glowMaterial(scene, '#ff4d4d');
      this.preyRing.parent = this.model.parent;
    }
    this.preyRing.setEnabled(true);
    this.preyRing.position.copyFrom(this.world.at(rock.x, rock.y, 30));
    this.preyRing.scaling.setAll(rock.r * 2.6 * (1 + 0.06 * Math.sin(now / 120)));
  }

  // Zoomed out in space the ship is drawn bigger than it really is (only
  // the look, not what it bumps into), so it's never just a dot.
  // 1 = real size; all the way out it's about 2.5x.
  looksBigger() {
    return this.free ? Math.sqrt(1 / (this.world.zoom || 1)) : 1;
  }

  place() {
    this.baseScale ||= this.model.scaling.clone();
    // (Only flying in open space. Taking off, landing and the other games grow
    // and shrink the ship themselves: leave them be.)
    if (this.free && !this.controlsOff) this.model.scaling.copyFrom(this.baseScale.scale(this.looksBigger()));
    this.model.position.copyFrom(this.world.at(this.x, this.y, 20));
    this.model.rotation.y = this.modelTurn + this.heading;
  }

  // Open space: fly toward the finger (no lines, no zone), turning to face
  // the way it's going. Bigger boosters = faster. Returns how much to lean.
  flyFree(dt) {
    const s = dt / 1000;
    if (this.finger) {
      // The finger is on the screen and the view moves, so the spot it
      // points at moves too: hold a finger out in front and the ship keeps going.
      const at = this.world.toBoard(this.finger.x, this.finger.y); // (zoomed out too)
      this.target.x = at.x;
      this.target.y = at.y;
    }
    // Chasing a rock you tapped: fly to a spot a little way off it (on the
    // side you're coming from), so it slows down and stops before it bumps it.
    const rock = this.chasing();
    if (rock) {
      const ax = this.x - rock.x;
      const ay = this.y - rock.y;
      const ad = Math.hypot(ax, ay) || 1;
      const off = this.standOff(rock);
      this.target = { x: rock.x + ax / ad * off, y: rock.y + ay / ad * off };
    }
    // Map open: hands off the controls (the ship just drifts to a stop).
    if (this.controlsOff) this.target = { x: this.x, y: this.y };
    // Out in space it's a calm, slow cruise. Out of gas (on reserve): just a
    // crawl, enough to limp to a station.
    const top = this.fuel <= 0 ? 30 : 65 + 450 * this.follow;
    const dx = this.target.x - this.x;
    const dy = this.target.y - this.y;
    const d = Math.hypot(dx, dy);
    const steering = !this.controlsOff && (this.finger || this.stick || rock) && d > 5;
    this.vx = this.vx || 0;
    this.vy = this.vy || 0;
    const speed0 = Math.hypot(this.vx, this.vy);
    // How hard the engine works (for gas): 0 = coasting, 1 = cruising, 2 = boosting.
    this.engine = 0;
    if (this.boosting && !this.controlsOff && this.fuel > 0) {
      // Thrusters: push the way you're steering (or straight ahead).
      const ux = steering ? dx / d : Math.sin(this.heading);
      const uy = steering ? dy / d : -Math.cos(this.heading);
      this.vx += ux * BOOST_PUSH * s;
      this.vy += uy * BOOST_PUSH * s;
      const sp = Math.hypot(this.vx, this.vy);
      if (sp > top * BOOST_TOP) {
        this.vx *= top * BOOST_TOP / sp;
        this.vy *= top * BOOST_TOP / sp;
      }
      this.engine = 2;
    } else if (speed0 > top * 1.05 && !rock) {
      // Faster than cruising: coast through space, slowing only a little.
      // Steering gives it little nudges. (Chasing a rock it brakes instead.)
      const keep = Math.pow(COAST_SLOWING, s);
      this.vx *= keep;
      this.vy *= keep;
      if (steering) {
        this.vx += dx / d * COAST_NUDGE * s;
        this.vy += dy / d * COAST_NUDGE * s;
        this.engine = 1;
      }
    } else {
      // (How far the finger is on the screen sets the speed.)
      const want = Math.min(top, d * (this.world.zoom || 1) * 4);
      const k = 1 - Math.pow(0.002, s); // speed catches up quickly, but smoothly
      this.vx += ((d ? dx / d * want : 0) - this.vx) * k;
      this.vy += ((d ? dy / d * want : 0) - this.vy) * k;
      this.engine = d > 3 ? 1 : 0;
    }
    // Speeds are how fast it looks on the screen, so zoomed out (seeing
    // further) the ship really goes faster: 3x out = 3x the speed through space.
    const zoom = this.world.zoom || 1;
    this.x += this.vx * s / zoom;
    this.y += this.vy * s / zoom;
    const speed = Math.hypot(this.vx, this.vy);
    let turnBy = 0;
    if (rock || speed > 40) {
      // Face the way it's going (or, chasing a rock, face the rock to shoot it).
      const goal = rock ? Math.atan2(rock.x - this.x, -(rock.y - this.y)) : Math.atan2(this.vx, -this.vy);
      turnBy = Math.atan2(Math.sin(goal - this.heading), Math.cos(goal - this.heading));
      this.heading += clamp(turnBy, -7 * s, 7 * s);
    }
    return clamp(turnBy * 0.5, -0.6, 0.6);
  }

  // The ice crystal at the gun tip: grows (and wobbles) as it charges.
  // ⚡ heat: shooting lightning fills the bar, letting go cools it. If it gets
  // all the way to the top, the guns overheat: stuck, then back to cool.
  heatGuns(now, dt) {
    if (now < this.overheatUntil) return;
    if (this.overheatUntil) {
      this.overheatUntil = 0;
      this.heat = 0;
    }
    const shooting = this.firing && this.power === 'electric' && this.guns.length;
    if (shooting) {
      this.heat += dt / HEAT_FULL_MS * this.heatUp;
      if (this.heat >= 1) {
        this.heat = 1;
        this.overheatUntil = now + OVERHEAT_MS / this.coolDown;
        this.world.burst(this.x, this.y, { count: 10, color: '#d8d8d8', size: [8, 16], dist: [20, 70], ms: 700, h: 50 }); // steam
      }
    } else {
      this.heat = Math.max(0, this.heat - dt / HEAT_COOL_MS * this.coolDown);
    }
  }

  drawCharge(now) {
    const c = this.iceCharge;
    const m = this.chargeMesh;
    if (c <= 0 || this.power !== 'freeze' || !this.guns[0]) {
      m.setEnabled(false);
      return;
    }
    m.setEnabled(true);
    const size = settings.get('bulletSize').value;
    const wobble = 1 + 0.08 * Math.sin(now / 40) * c;
    m.scaling.setAll(size * (0.3 + (ICE_BLAST_SIZE - 0.3) * c) * wobble);
    const tip = this.muzzleOf(this.guns[0]);
    const ahead = this.turn(0, -(8 + 22 * c));
    m.position.copyFrom(this.world.at(tip.x + ahead.x, tip.y + ahead.y, 30));
  }

  // ---------- Bullets ----------

  // kind = 'electric', 'lava' or 'iceblast'; g = which gun fires it.
  shoot(kind, g = this.guns[0]) {
    if (!this.alive || !g) return;
    let size = settings.get('bulletSize').value * g.P.size;
    let speed = settings.get('bulletSpeed').value * g.P.speed;
    if (kind === 'iceblast') {
      size = settings.get('bulletSize').value * ICE_BLAST_SIZE;
      speed = settings.get('bulletSpeed').value * ICE_BLAST_SPEED;
    }
    const tip = this.muzzleOf(g);
    // Which ways the bullets go: straight, a fan, or (turret) at the nearest rock.
    let shots = g.P.shots.map((side) => ({ side, angle: 0 }));
    if (g.P.fan) shots = g.P.fan.map((angle) => ({ side: 0, angle }));
    if (g.P.aims) shots = [{ side: 0, angle: this.turretAngle(tip) }];
    if (kind === 'iceblast') shots = [{ side: 0, angle: 0 }];
    for (const { side, angle } of shots) {
      const off = this.turn(side * CELL, 0);
      const dir = this.turn(Math.sin(angle), -Math.cos(angle));
      const b = {
        x: tip.x + off.x,
        y: tip.y + off.y,
        vx: dir.x * speed,
        vy: dir.y * speed,
        r: 12 * size,
        power: kind,
        push: g.P.push || 1,
        mesh: makeBullet(this.world.scene, kind === 'iceblast' ? 'freeze' : kind, this.color, size),
      };
      b.mesh.parent = this.game.root;
      b.mesh.rotation.y = Math.atan2(b.vx, -b.vy); // point the way it flies
      b.mesh.position.copyFrom(this.world.at(b.x, b.y, 20));
      this.bullets.push(b);
    }
  }

  // A turret aims at the nearest rock in front of the ship (0 = straight ahead).
  turretAngle(from) {
    let best = null;
    let bestD = Infinity;
    const c = Math.cos(-this.heading);
    const sn = Math.sin(-this.heading);
    for (const r of this.game.rocks || []) {
      if (r.scored) continue;
      const dx = r.x - from.x;
      const dy = r.y - from.y;
      // That rock as seen from the ship (lx = to its right, ly < 0 = in front).
      const lx = dx * c - dy * sn;
      const ly = dx * sn + dy * c;
      if (ly >= 0) continue; // only rocks in front
      const d = Math.hypot(dx, dy);
      if (d < bestD) { bestD = d; best = { lx, ly }; }
    }
    if (!best) return 0;
    // Angle away from straight ahead (positive = toward the ship's right).
    return clamp(Math.atan2(best.lx, -best.ly), -1.2, 1.2);
  }

  // Turn the turret domes to face where they'd shoot.
  aimTurrets() {
    for (const g of this.guns) {
      if (!g.node || !g.node.aim) continue;
      g.node.aim.rotation.y = this.turretAngle(this.muzzleOf(g));
    }
  }

  moveBullets(dt) {
    const { W, H } = this.world;
    const v = this.world.view();
    for (const b of this.bullets) {
      b.x += b.vx * dt / 1000;
      b.y += b.vy * dt / 1000;
      b.mesh.position.x = b.x - W / 2;
      b.mesh.position.z = H / 2 - b.y;
      // Gone once it leaves the screen (in open space the view moves).
      if (b.y < v.top - 60 || b.y > v.bottom + 60 || b.x < v.left - 60 || b.x > v.right + 60) this.removeBullet(b);
    }
  }

  // Take a bullet away (off screen, or after it hits something).
  removeBullet(b) {
    if (b.gone) return;
    b.gone = true;
    b.mesh.dispose();
    this.bullets = this.bullets.filter((x) => x !== b);
  }

  // Did bullet b hit this ship?
  isHitBy(b) {
    return Math.abs(b.x - this.x) < this.hitW + b.r && Math.abs(b.y - this.y) < this.hitH + b.r;
  }

  // ---------- Health and lives ----------

  // Lose 1 health. Returns 'ignored' (safe or already blown up), 'hit',
  // 'destroyed' (blew up, will come back) or 'gameover' (no lives left).
  takeHit(now) {
    if (!this.alive || now < this.safeUntil) return 'ignored';
    this.iceCharge = 0; // getting hit knocks out the ice charge: start again
    this.health -= 1;
    if (this.health > 0) {
      this.flashUntil = now + 140;
      this.onChange?.();
      return 'hit';
    }
    this.lives -= 1;
    this.explode();
    this.onChange?.();
    if (this.lives > 0) {
      this.respawnTimer = setTimeout(() => this.respawn(), RESPAWN_MS);
      return 'destroyed';
    }
    return 'gameover';
  }

  respawn() {
    if (this.game.destroyed) return;
    this.health = this.maxHealth;
    this.x = this.home.x;
    this.y = this.home.y;
    this.target = { ...this.home };
    this.alive = true;
    this.firing = this.fireHeld; // keep shooting if the shoot button is still held
    this.safeUntil = performance.now() + SAFE_MS;
    this.model.setEnabled(true);
    this.jet?.setEnabled(true);
    this.place();
    this.onChange?.();
  }

  // Blow up: glowing pieces fly out in the ship's colour and it disappears.
  explode() {
    this.alive = false;
    this.firing = false;
    this.world.burst(this.x, this.y, { count: 12, color: this.color, size: [10, 22], dist: [60, 170], ms: 750 });
    this.world.burst(this.x, this.y, { count: 6, color: '#ffd84d', size: [8, 16], dist: [40, 120], ms: 600 });
    this.world.shake(300, 10);
    this.model.setEnabled(false);
    this.chargeMesh.setEnabled(false);
    this.jet?.setEnabled(false);
    this.chase(null);
  }

  destroy() {
    clearTimeout(this.respawnTimer);
    // A built ship shares glow paint with other things: throw away only its own.
    if (this.built && !this.model.isDisposed()) this.model.dispose(false, false);
    this.jet?.dispose(false, false); // (keeps the shared glow paint)
    this.preyRing?.dispose(false, false);
  }
}

// The bright "paint" parts of the Kenney model (its orange stripes),
// as opposed to the white / grey body.
function isColourful(c) {
  return Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) > 0.3;
}

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}
