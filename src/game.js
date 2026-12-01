// The game screen: two players face each other across an open middle
// with 5 asteroids floating in it.
//
//   ┌────┬────────────────────┬────┐
//   │ 3  │     ▼ orange       │⚡❄🔥│  ← orange strip (faces the top player)
//   ├ ─ ─┼ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─┼─ ─ ┤  ← top line
//   │    │   ●   ●   ●   ●   ●│    │  ← asteroids
//   ├ ─ ─┼ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─┼─ ─ ┤  ← bottom line
//   │⚡❄🔥│      ▲ blue        │ 2  │  ← blue strip
//   └────┴────────────────────┴────┘
//
// One player (picked in the Hangar): no top line or orange ship - knock the
// rocks off the top of the screen. The bottom line bounces rocks back.
//
// Shoot an asteroid past the OTHER player's line = 1 point.
// When all rocks are gone, the higher score wins.
// 10 hits destroys a ship; after 3 ships you're out and the other player wins.
//
// Then a surprise: the lines break apart and both ships fly off to explore
// space together (see explore.js).
//
// ⏸ For now the rock round is switched off (ROCK_ROUND below): Play goes
// straight out into open space. All of it is still here for when it comes back.
//
// Out in space every other game is a planet: fly over one to land there.
// Free flying (opts.free): the spaceship in Zombie Jeep or on top of a
// mountain brings you here. The ship lifts off from that game's planet and
// you just fly about - no gas to worry about - to any planet you like
// (or tap Home to go straight back). See travel.js.
import Ship from './ship.js';
import Rock from './rock.js';
import { makePanel, button, el, SIDE_COLUMN } from './hud.js';
import { glowMaterial } from './world.js';
import Explore from './explore.js';
import * as settings from './settings.js';
import * as stars from './stars.js';

// How deep each player's strip is, as a share of the screen height
// (0.25 = each player gets a quarter, the middle gets half).
const STRIP_SHARE = 0.25;
// The 10 asteroids: a mix of sizes, shuffled each game.
// (How many hits each size takes to break is in rock.js, SIZES.)
const ROCK_SIZES = ['big', 'big', 'big', 'medium', 'medium', 'medium', 'medium', 'small', 'small', 'small'];
const PIECE_SPREAD = 90;       // how fast the 4 pieces fly apart (sideways) when a rock breaks
const LAVA_PUSH = 3;           // a fireball pushes 3 times harder than a normal hit
const BLAST_RADIUS = 110;      // the ice blast explodes every rock this close to where it hits
const BLAST_SPREAD = 220;      // exploded pieces fly sideways this fast...
const BLAST_FLING = 340;       // ...and this fast toward the other player's line
const BLUE = '#2ec4ff';
const ORANGE = '#ff7a45';
const STICK_RADIUS = 70; // how far you drag the joystick for full speed
const SURPRISE_AFTER_MS = 1400; // how long "Blue wins!" shows before space opens up
// The rock round at the start (rocks, lines, scoring, then the surprise).
// false = skip it and start out in space. Set it back to true to bring it back.
const ROCK_ROUND = false;

export default class Game {
  // onPlanet(key): landed on a game planet out in space (see travel.js).
  // spawn: how you arrive out in space (see arrive() in explore.js).
  // net: two players on two devices (local-coop.js). The orange ship is
  // steered from the other device (remoteInput), and both ships have to be
  // over a planet to land on it.
  constructor(world, ui, { onBack, onRestart, onPlanet = null, players = 2, free = null, spawn = null, net = null }) {
    this.world = world;
    this.ui = ui;
    this.onBack = onBack;
    this.onRestart = onRestart;
    this.free = free; // free flying: { home: 'zombie' | 'mountain', onLand(key) }
    this.onPlanet = onPlanet;
    this.spawn = spawn;
    const { W, H } = world;
    this.root = new BABYLON.TransformNode('game', world.scene);
    const STRIP = Math.round(H * STRIP_SHARE);
    const rockRound = ROCK_ROUND && !free;

    // --- The two lines ---
    this.dashes = [];
    this.topLineY = STRIP;
    this.bottomLineY = H - STRIP;
    this.onePlayer = players === 1;
    if (rockRound) {
      if (!this.onePlayer) this.drawDashedLine(this.topLineY, ORANGE);
      this.drawDashedLine(this.bottomLineY, BLUE);
    }

    // --- Ships: each lives in its own strip (between the side columns) ---
    // Blue, and orange too with two players.
    this.strip = STRIP;
    const blue = new Ship(this, W / 2, H - STRIP / 2, {
      zone: { left: SIDE_COLUMN, right: W - SIDE_COLUMN, top: this.bottomLineY + 4, bottom: H },
      facing: 'up', name: 'Blue', color: BLUE, player: 'blue',
    });
    blue.score = 0;
    blue.panel = makePanel(ui, blue, { top: false, y: H - STRIP, height: STRIP, width: W });
    this.ships = [blue];
    if (!this.onePlayer) this.addPlayer2();
    this.net = net;
    if (net && this.ships[1]) {
      this.ships[1].remote = true;
      this.ships[1].panel.el.style.display = 'none'; // (its buttons are on the other device)
    }

    // --- Asteroids: two staggered rows of 5 across the middle ---
    const sizes = rockRound ? shuffle([...ROCK_SIZES]) : [];
    this.rocks = sizes.map((size, i) => {
      const row = i < 5 ? 0 : 1;
      const col = i % 5;
      const x = W * (row === 0 ? 0.13 : 0.21) + col * W * 0.17;
      const y = H / 2 + (row === 0 ? -85 : 85);
      return new Rock(this, x, y, { size });
    });

    this.gameOver = false;
    this.setUpTouch();

    // Small "back" button on the left edge of the middle (away from both players).
    button(ui, SIDE_COLUMN / 2, H / 2, free && !free.replayChickenFlight ? '🏠 Home' : '◀ Back', () => this.onBack(),
      { width: 100, height: 52, fontSize: 22 });

    // No rock round: straight out into space.
    if (!rockRound) this.startExploring();

    this.stopFrames = world.onFrame((now, dt) => this.update(now, dt));
    window.game = this; // for testing from the browser console
  }

  // Leave the game screen: remove everything it made.
  destroy() {
    this.destroyed = true;
    this.stopFrames();
    this.stopTouch();
    for (const s of this.ships) s.destroy();
    clearTimeout(this.timer);
    for (const t of this.surpriseTimers || []) clearTimeout(t);
    if (this.explore) {
      this.explore.destroy();
      // Put the view back where the other games expect it.
      this.world.cameraX = 0;
      this.world.cameraY = 0;
      this.world.camera.position.x = 0;
      this.world.camera.position.z = 0;
    }
    // Ships and rocks have their own paint; lines and bullets share theirs.
    for (const thing of [...this.ships, ...this.rocks]) {
      if (!thing.model.isDisposed()) thing.model.dispose(false, true);
    }
    this.root.dispose();
    this.ui.innerHTML = '';
  }

  // The orange ship (two players).
  addPlayer2() {
    if (this.ships[1] || this.destroyed) return;
    const { W } = this.world;
    const STRIP = this.strip;
    const orange = new Ship(this, W / 2, STRIP / 2, {
      zone: { left: SIDE_COLUMN, right: W - SIDE_COLUMN, top: 0, bottom: this.topLineY - 4 },
      facing: 'down', name: 'Orange', color: ORANGE, player: 'orange',
    });
    orange.score = 0;
    orange.panel = makePanel(this.ui, orange, { top: true, y: 0, height: STRIP, width: W });
    this.ships.push(orange);
    this.world.burst(orange.x, orange.y, { count: 14, color: ORANGE, size: [8, 16], dist: [40, 110], ms: 500 });
    if (this.explore) {
      // Out in space: start right next to blue.
      const blue = this.ships[0];
      orange.x = blue.x + 120;
      orange.y = blue.y;
      orange.free = true;
      orange.target = { x: orange.x, y: orange.y };
      this.explore.addShip(orange);
    }
  }

  // ---------- Touch ----------

  // Touch the bottom half to drive the bottom ship, the top half for the top ship.
  // Two fingers at once work, so both players can play together.
  // Touching only steers: the big shoot button (hud.js) shoots.
  //   Follow finger: the ship flies to where your finger is.
  //   Joystick: touch anywhere, then drag - the ship goes the way you drag.
  setUpTouch() {
    const joystick = settings.get('controls').value === 'joystick';
    const { W, H } = this.world;
    const stage = document.getElementById('stage');
    const toBoard = (e) => {
      const r = stage.getBoundingClientRect();
      return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
    };

    // Out in space, pinch with two fingers to zoom (one player only: with
    // two players each finger is driving a ship). The mouse wheel too.
    const fingers = new Map();
    let pinch = null;
    const spread = () => {
      const [a, b] = [...fingers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const letGo = (ship) => {
      ship.pointerId = null;
      ship.finger = null;
      if (ship.stickFrom) {
        ship.stickFrom = null;
        ship.stick = null;
        ship.target = { x: ship.x, y: ship.y };
        ship.stickEl.remove();
      }
    };

    const mine = () => this.ships.filter((s) => !s.remote); // (not the ship on the other device)
    const down = (e) => {
      const p = toBoard(e);
      fingers.set(e.pointerId, p);
      if (this.explore && mine().length === 1 && fingers.size === 2) {
        letGo(this.ships[0]);
        pinch = { d: Math.max(10, spread()), zoom: this.explore.zoomTo };
        return;
      }
      if (pinch) return;
      if (this.explore) {
        const q = this.world.toBoard(p.x, p.y);
        if (this.explore.tapChickenPlanet(q.x, q.y)) return;
      }
      const ships = mine();
      let ship = p.y > H / 2 ? ships[0] : ships[1] || ships[0]; // (one player: anywhere drives blue)
      if (this.explore && !joystick) {
        // Open space: a finger drives the nearest ship that's free.
        const q = this.world.toBoard(p.x, p.y);
        const free = ships.filter((s) => s.pointerId === null);
        if (!free.length) return;
        ship = free.sort((a, b) => Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(b.x - q.x, b.y - q.y))[0];
        // Tapped an asteroid: go after it and shoot it. Tapped empty space:
        // stop chasing and fly there like normal.
        const rock = this.explore.rockAt(q.x, q.y);
        if (rock) {
          ship.finger = null;
          ship.chase(rock);
          return;
        }
        ship.chase(null);
      }
      if (ship.pointerId !== null) return; // that ship already has a finger
      ship.pointerId = e.pointerId;
      if (joystick) {
        // A joystick appears under the finger.
        ship.stickFrom = p;
        ship.stick = { x: 0, y: 0 };
        ship.stickEl = el('div', 'stick');
        ship.stickEl.style.left = `${p.x}px`;
        ship.stickEl.style.top = `${p.y}px`;
        ship.stickEl.style.borderColor = ship.color;
        ship.stickKnob = ship.stickEl.appendChild(el('div', 'stick-knob'));
        ship.stickKnob.style.background = ship.color;
        this.ui.append(ship.stickEl);
      } else {
        ship.aimAt(p.x, p.y);
      }
    };
    const move = (e) => {
      if (fingers.has(e.pointerId)) fingers.set(e.pointerId, toBoard(e));
      if (pinch && fingers.size === 2) {
        this.explore?.setZoom(pinch.zoom * spread() / pinch.d);
        return;
      }
      const ship = this.ships.find((s) => s.pointerId === e.pointerId);
      if (!ship) return;
      const p = toBoard(e);
      if (ship.stickFrom) {
        let dx = p.x - ship.stickFrom.x;
        let dy = p.y - ship.stickFrom.y;
        const d = Math.hypot(dx, dy);
        if (d > STICK_RADIUS) {
          dx *= STICK_RADIUS / d;
          dy *= STICK_RADIUS / d;
        }
        ship.stick = { x: dx / STICK_RADIUS, y: dy / STICK_RADIUS };
        ship.stickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      } else {
        ship.aimAt(p.x, p.y);
      }
    };
    const up = (e) => {
      fingers.delete(e.pointerId);
      if (fingers.size === 0) pinch = null;
      const ship = this.ships.find((s) => s.pointerId === e.pointerId);
      if (ship) {
        ship.pointerId = null;
        ship.finger = null; // open space: finger lifted, so stop where it was pointing
        if (ship.stickFrom) {
          // Let go of the joystick: stop.
          ship.stickFrom = null;
          ship.stick = null;
          ship.target = { x: ship.x, y: ship.y };
          ship.stickEl.remove();
        }
      }
    };

    const wheel = (e) => {
      if (!this.explore) return;
      e.preventDefault();
      this.explore.setZoom(this.explore.zoomTo * Math.exp(-e.deltaY * 0.0012));
    };
    stage.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    stage.addEventListener('wheel', wheel, { passive: false });
    this.stopTouch = () => {
      stage.removeEventListener('wheel', wheel);
      stage.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }

  // ---------- The other device's player (net games) ----------

  // A control from the other device, for ship slot (1 = orange).
  // Points are 0..1 across the screen, like a finger on this one.
  remoteInput(slot, a) {
    const ship = this.ships[slot];
    if (!ship?.remote || !a || typeof a !== 'object') return;
    const { W, H } = this.world;
    const clamp = (v) => Math.max(-1, Math.min(1, Number(v) || 0));
    switch (a.type) {
      case 'point': {
        const p = { x: Math.max(0, Math.min(1, Number(a.x) || 0)) * W, y: Math.max(0, Math.min(1, Number(a.y) || 0)) * H };
        if (a.tap && this.explore) {
          const q = this.world.toBoard(p.x, p.y);
          const rock = this.explore.rockAt(q.x, q.y);
          if (rock) {
            ship.pointerId = null;
            ship.finger = null;
            ship.chase(rock);
            return;
          }
          ship.chase(null);
        }
        ship.pointerId = 'remote';
        ship.aimAt(p.x, p.y);
        break;
      }
      case 'release-point':
        ship.pointerId = null;
        ship.finger = null;
        break;
      case 'axes': {
        const x = clamp(a.x);
        const y = clamp(a.y);
        ship.stick = x || y ? { x, y } : null;
        if (!ship.stick) ship.target = { x: ship.x, y: ship.y };
        break;
      }
      case 'fire':
        ship.fireHeld = !!a.held;
        ship.firing = !!a.held;
        if (a.held) ship.tryFire(performance.now());
        break;
      case 'boost': ship.boosting = !!a.held; break;
      case 'power':
        if (a.key === 'electric' || a.key === 'freeze') {
          ship.setPower(a.key);
          ship.onChange?.();
        }
        break;
      case 'zoom': this.explore?.toggleZoom(); break;
      case 'zoom-by': {
        // Pinching on the other device (it's one view, so it zooms for both).
        const k = Number(a.k);
        if (this.explore && k > 0) this.explore.setZoom(this.explore.zoomTo * Math.max(0.5, Math.min(2, k)));
        break;
      }
      case 'stop':
        ship.pointerId = null;
        ship.finger = null;
        ship.stick = null;
        ship.fireHeld = false;
        ship.firing = false;
        ship.boosting = false;
        break;
    }
  }

  // What the other device's player sees on their buttons.
  remoteState(slot) {
    const ship = this.ships[slot];
    if (!ship) return null;
    return {
      mode: 'space', power: ship.power, fuel: Math.round((ship.reserve ? 0 : ship.fuel) * 100) / 100,
      reserve: !!ship.reserve, health: ship.health, maxHealth: ship.maxHealth,
      banner: this.explore?.lastBanner ? { ...this.explore.lastBanner, age: performance.now() - this.explore.lastBanner.at } : null,
    };
  }

  // ---------- Every frame ----------

  update(now, dt) {
    for (const ship of this.ships) ship.panel.update(now); // cool-down shading on the buttons
    if (this.explore) {
      this.explore.update(now, dt);
      return;
    }
    if (this.gameOver) return;
    for (const ship of this.ships) ship.update(now, dt);

    const live = this.rocks.filter((r) => !r.scored);
    for (const rock of live) rock.tick(now, dt);
    this.bumpRocks(live);

    // Bullets hitting rocks and ships.
    const [blue, orange] = this.ships;
    for (const ship of this.ships) {
      const enemy = ship === blue ? orange : blue; // (none with one player)
      for (const b of [...ship.bullets]) {
        const rock = this.rocks.find((r) => !r.scored && Math.hypot(r.x - b.x, r.y - b.y) < r.r + b.r * 0.8);
        if (rock) {
          ship.removeBullet(b);
          this.rockHit(rock, b, now);
        } else if (enemy && enemy.alive && enemy.isHitBy(b)) {
          this.shipHit(ship, enemy, b, now);
        }
        if (this.gameOver) return;
      }
    }

    // Did a rock cross a line?
    for (const rock of this.rocks) {
      if (rock.scored) continue;
      // (One player: there's no top line, the rock has to go right off the screen.)
      const overTop = this.onePlayer ? rock.y < -rock.r : rock.y < this.topLineY;
      const overBottom = rock.y > this.bottomLineY;
      if (overBottom && !orange) {
        // One player: nobody's down there, so the line bounces it back.
        rock.y = this.bottomLineY - 1;
        rock.vy = -Math.abs(rock.vy);
        rock.place();
        continue;
      }
      if (overTop || overBottom) this.scorePoint(rock, overTop ? blue : orange);
    }
  }

  // Rocks bounce off each other like billiard balls (no speed lost).
  bumpRocks(rocks) {
    for (let i = 0; i < rocks.length; i++) {
      for (let j = i + 1; j < rocks.length; j++) {
        const a = rocks[i];
        const b = rocks[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dist = Math.hypot(dx, dy);
        const minDist = a.r + b.r;
        if (dist >= minDist || dist === 0) continue;
        const nx = dx / dist;
        const ny = dy / dist;
        // Push them apart so they don't overlap.
        // Heavier rocks get moved less.
        const total = a.mass + b.mass;
        const overlap = minDist - dist;
        a.x += nx * overlap * (b.mass / total); a.y += ny * overlap * (b.mass / total);
        b.x -= nx * overlap * (a.mass / total); b.y -= ny * overlap * (a.mass / total);
        // Bounce (only if moving toward each other): a small rock bounces off
        // a big one hard, a big one hardly notices a small one.
        const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (closing < 0) {
          const ka = 2 * b.mass / total * closing;
          const kb = 2 * a.mass / total * closing;
          a.vx -= ka * nx; a.vy -= ka * ny;
          b.vx += kb * nx; b.vy += kb * ny;
        }
      }
    }
  }

  // ---------- Powers ----------

  rockHit(rock, bullet, now) {
    switch (bullet.power) {
      case 'electric':
        // Zap: no push, just slows it down for a while.
        rock.zap(now);
        this.world.burst(rock.x, rock.y, { count: 8, color: '#ffe14d', size: [4, 8], dist: [rock.r, rock.r + 30], ms: 260 });
        break;
      case 'iceblast':
        this.iceBlast(bullet);
        return;
      case 'lava':
        rock.pushFrom(bullet.x, bullet.y, LAVA_PUSH * bullet.push);
        rock.heat(now);
        this.world.burst(bullet.x, bullet.y, { count: 6, color: '#ff8a1f', size: [5, 10], dist: [20, 50], ms: 300 });
        break;
      default:
        rock.pushFrom(bullet.x, bullet.y, bullet.push); // (a big cannon pushes harder)
    }

    // Any bullet chips a whole rock: after enough hits it breaks into 4 pieces
    // (bigger rocks take more hits - see SIZES in rock.js).
    if (!rock.piece && !rock.scored) {
      rock.hits += 1;
      if (rock.hits >= rock.hitsToBreak) this.shatter(rock);
    }
  }

  // The charged ice blast explodes: every rock near it bursts into
  // fast pieces flung toward the other player's line.
  iceBlast(bullet) {
    const forward = Math.sign(bullet.vy); // which way the blast was flying
    for (const rock of this.rocks) {
      if (rock.scored) continue;
      if (Math.hypot(rock.x - bullet.x, rock.y - bullet.y) > BLAST_RADIUS + rock.r) continue;
      if (!rock.piece) {
        this.shatter(rock, forward);
      } else {
        // Already a piece: send it flying away from the blast and forward.
        rock.zapUntil = 0;
        rock.pushFrom(bullet.x, bullet.y, 3);
        rock.vy += forward * BLAST_FLING;
      }
    }
    this.world.burst(bullet.x, bullet.y, { count: 22, color: '#dff8ff', size: [8, 18], dist: [60, BLAST_RADIUS + 60], ms: 550 });
    this.world.burst(bullet.x, bullet.y, { count: 10, color: '#6fc8ff', size: [6, 12], dist: [30, 90], ms: 400 });
    this.world.shake(200, 6);
  }

  // A whole rock breaks into 4 small icy pieces.
  // Normally they fly apart sideways only (so they don't drift over a line on
  // their own). An ice blast (fling = +1 down / -1 up) throws them hard that way.
  shatter(rock, fling = 0) {
    const r = Math.round(rock.r * 0.5);
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const piece = new Rock(this, rock.x + dx * r, rock.y + dy * r, {
        piece: true,
        r,
        vx: rock.vx + dx * (fling ? BLAST_SPREAD : PIECE_SPREAD),
        vy: fling ? fling * BLAST_FLING + dy * 40 : rock.vy,
      });
      if (!fling) {
        piece.zapUntil = rock.zapUntil; // keep any zap / heat it already had
        piece.hotUntil = rock.hotUntil;
      }
      this.rocks.push(piece);
    }
    this.world.burst(rock.x, rock.y, { count: 12, color: '#dff8ff', size: [5, 12], dist: [50, 90], ms: 450 });
    rock.remove(); // not a point, just gone
  }

  // ---------- Points and winning ----------

  // A rock crossed a line: the player on the OTHER side gets the point.
  scorePoint(rock, scorer) {
    rock.vanish();
    scorer.score += 1;
    stars.add(1); // (the shared ⭐ pile, for the ship builder)
    scorer.panel.setScore(scorer.score);

    // "+1" pops up where the rock crossed.
    const plus = el('div', 'plus');
    plus.textContent = '+1';
    plus.style.left = `${rock.x}px`;
    plus.style.top = `${Math.max(50, rock.y)}px`;
    plus.style.color = scorer.color;
    plus.style.setProperty('--rise', scorer === this.ships[0] ? '-60px' : '60px');
    this.ui.append(plus);
    setTimeout(() => plus.remove(), 900);

    if (this.rocks.every((r) => r.scored)) {
      this.timer = setTimeout(() => this.endRound(), 500);
    }
  }

  // All asteroids gone: higher score wins (frozen pieces can make a tie).
  endRound() {
    if (this.gameOver || this.destroyed) return;
    const [blue, orange] = this.ships;
    if (!orange) this.winBy(blue);
    else this.winBy(blue.score === orange.score ? null : blue.score > orange.score ? blue : orange);
  }

  // shooter's bullet hit the target ship.
  shipHit(shooter, target, bullet, now) {
    const result = target.takeHit(now);
    if (result === 'ignored') return; // safe after coming back: bullets pass through
    shooter.removeBullet(bullet);
    if (result === 'gameover') this.winBy(shooter);
  }

  stopPlay() {
    this.gameOver = true;
    for (const s of this.ships) s.firing = false;
  }

  // Someone won (null = a tie): no "Play again", straight into the surprise.
  winBy(winner) {
    if (this.gameOver) return;
    this.stopPlay();
    const { W, H } = this.world;
    const title = el('div', 'wave-banner space-banner');
    title.textContent = this.ships.length === 1 ? 'You did it!' : winner ? `${winner.name} wins!` : "It's a tie!";
    title.style.color = winner ? winner.color : '#ffd84d';
    title.style.left = `${W / 2}px`;
    title.style.top = `${H / 2}px`;
    this.ui.append(title);
    this.surpriseTimers = [setTimeout(() => this.surprise(), SURPRISE_AFTER_MS)];
  }

  // The surprise: the screen rumbles, the lines break into pieces and fly
  // away, and space opens up for both ships to explore.
  surprise() {
    if (this.destroyed) return;
    const { W, H } = this.world;
    const later = (ms, fn) => this.surpriseTimers.push(setTimeout(() => { if (!this.destroyed) fn(); }, ms));

    const what = el('div', 'wave-banner space-banner');
    what.textContent = 'Wait... 👀';
    what.style.left = `${W / 2}px`;
    what.style.top = `${H / 2}px`;
    this.ui.append(what);
    later(1800, () => what.remove());
    this.world.shake(1400, 7);

    later(1200, () => {
      // The dashes fly off in every direction, spinning and fading.
      for (const d of this.dashes) {
        const a = Math.random() * Math.PI * 2;
        const dist = 200 + Math.random() * 500;
        const from = d.position.clone();
        const spin = (Math.random() - 0.5) * 12;
        this.world.animate(900 + Math.random() * 500, (t) => {
          d.position.x = from.x + Math.cos(a) * dist * t;
          d.position.z = from.z + Math.sin(a) * dist * t;
          d.rotation.y = spin * t;
          d.visibility = 1 - t;
        }, () => d.dispose());
      }
      for (const y of [this.topLineY, this.bottomLineY]) {
        for (let x = 60; x < W; x += 160) {
          this.world.burst(x, y, { count: 4, color: y === this.topLineY ? ORANGE : BLUE, size: [5, 10], dist: [30, 120], ms: 700 });
        }
      }
      this.dashes = [];
      this.startExploring();
    });
  }

  startExploring() {
    const { W, H } = this.world;
    for (const r of this.rocks) if (!r.scored) r.remove();
    for (const ship of this.ships) {
      // Everyone comes along, even a ship that was out.
      clearTimeout(ship.respawnTimer);
      if (!ship.alive) {
        ship.x = ship.home.x;
        ship.y = ship.home.y;
        ship.alive = true;
        ship.model.setEnabled(true);
      }
      ship.health = ship.maxHealth;
      ship.safeUntil = 0;
      ship.free = true;
      ship.finger = null;
      ship.target = { x: ship.x, y: ship.y };
      ship.firing = ship.fireHeld;
      ship.onChange?.();
    }
    this.explore = new Explore(this, { free: this.free, spawn: this.spawn });
    if (this.free) return; // (the take-off says hello; no new game button)
    if (!this.spawn) this.explore.banner('🚀 Go explore!', '#ffd84d');
    // Back is on the left already; a new game button on the right.
    button(this.ui, W - SIDE_COLUMN / 2, H / 2, '↻ New', () => this.onRestart(),
      { width: 100, height: 52, fontSize: 22, color: '#2ecc71' });
  }

  drawDashedLine(y, color) {
    const { W } = this.world;
    const mat = glowMaterial(this.world.scene, color);
    for (let x = 0; x < W; x += 40) {
      const dash = BABYLON.MeshBuilder.CreateBox('dash', { width: 24, height: 2, depth: 6 }, this.world.scene);
      dash.material = mat;
      dash.position.copyFrom(this.world.at(x + 12, y, -10));
      dash.parent = this.root;
      this.dashes.push(dash);
    }
  }
}

// Mix a list into random order.
function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
