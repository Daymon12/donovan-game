// The local session owns player slots and seats. ZombieGame still owns the
// terrain, jeep physics, weapons, enemies, and wave progression.
export default class LocalJeepPlayers {
  constructor(game, { makePerson, colors, walkScale, jeepRadius, walkerRadius, enterReach, jetSafe, jetOver }) {
    this.game = game;
    this.jeep = game.jeeps[0];
    this.makePerson = makePerson;
    this.colors = colors;
    this.walkScale = walkScale;
    this.jeepRadius = jeepRadius;
    this.walkerRadius = walkerRadius;
    this.enterReach = enterReach;
    this.jetSafe = jetSafe;
    this.jetOver = jetOver;
    this.players = [null, null];
    this.driver = null;
    this.gunner = null;
    this.target = null;
    const model = this.jeep.model;
    this.driverSeat = model.driver.position.clone();
    this.henSeat = model.hen.position.clone();
    this.gunnerModel = makePerson(game.world.scene, colors[1], { seated: true });
    this.gunnerModel.parent = model.turret;
    this.gunnerModel.position.set(0, -12, -14);
    this.gunnerModel.scaling.setAll(0.72);
    this.gunnerModel.setEnabled(false);
    this.connect(0);
    this.updateSeats();
  }

  connect(slot) {
    if (this.players[slot]) return;
    const model = this.makePerson(this.game.world.scene, this.colors[slot]);
    model.parent = this.game.root;
    model.scaling.setAll(this.walkScale);
    const player = {
      slot, color: this.colors[slot], weapon: this.jeep.weapon, boost: this.jeep.boost,
      park: this.jeep, safeUntil: performance.now() + 1600,
      walker: { model, heading: this.jeep.heading, h: 0, vh: 0, fuel: 1, step: 0 },
    };
    this.players[slot] = player;
    this.placeBesideJeep(player);
  }

  disconnect(slot) {
    const player = this.players[slot];
    if (!player) return;
    this.leaveSeat(player);
    this.players[slot] = null;
    player.walker.model.dispose();
  }

  placeBesideJeep(player) {
    const j = this.jeep;
    const side = player.slot ? 1 : -1;
    const right = { x: Math.cos(j.heading), y: Math.sin(j.heading) };
    const back = { x: -Math.sin(j.heading), y: Math.cos(j.heading) };
    const spots = [[right, side * 62], [right, -side * 62], [back, 85], [back, -85]];
    const at = spots.map(([v, d]) => ({ x: j.x + v.x * d, y: j.y + v.y * d }))
      .find((p) => this.game.walkable(p.x, p.y, this.walkerRadius)) || j;
    player.x = at.x;
    player.y = at.y;
    player.finger = null;
    Object.assign(player.walker, { heading: j.heading, h: 0, vh: 0, goIn: false, armed: false, jet: false, moving: false });
    player.walker.model.setEnabled(true);
    this.game.placeWalker(player, performance.now());
  }

  leaveSeat(player) {
    if (this.driver === player) {
      this.driver = this.gunner;
      this.gunner = null;
      this.jeep.speed = 0;
    } else if (this.gunner === player) {
      this.gunner = null;
    } else {
      return;
    }
    this.target = null;
    if (this.driver) {
      this.driver.finger = null;
      this.driver.pad = null;
    }
    player.pad = null;
    this.placeBesideJeep(player);
    this.updateSeats();
  }

  enter(player) {
    if (this.gunner || player === this.driver || this.jeep.out) return;
    if (this.driver) this.gunner = player;
    else this.driver = player;
    player.finger = null;
    player.pad = null;
    player.walker.goIn = false;
    player.walker.model.setEnabled(false);
    this.updateSeats();
  }

  updateSeats() {
    const model = this.jeep.model;
    model.setDriver(this.driver?.color);
    model.driver.position.copyFrom(this.driverSeat);
    if (this.gunner) {
      // The first player keeps steering with the chicken shown at the wheel.
      model.driver.position.x *= -1;
      model.hen.parent = model;
      model.hen.position.copyFrom(this.driverSeat);
      this.gunnerModel.jacket.diffuseColor = BABYLON.Color3.FromHexString(this.gunner.color);
    } else {
      model.hen.parent = model.turret;
      model.hen.position.copyFrom(this.henSeat);
    }
    this.gunnerModel.setEnabled(!!this.gunner);
  }

  role(slot) {
    const player = this.players[slot];
    if (this.game.over) return 'ended';
    if (player && player === this.driver) return 'driver';
    if (player && player === this.gunner) return 'gunner';
    return 'foot';
  }

  input(slot, action) {
    const player = this.players[slot];
    if (!player || !action || this.game.over) return;
    if (slot === 1) player.lastInput = performance.now();
    if (action.type === 'release-point') {
      player.finger = null;
      return;
    }
    if (action.type === 'stop') {
      player.finger = null;
      player.pad = null;
      player.walker.jetBtn = false;
      return;
    }
    if (action.type === 'seat') {
      if (player === this.driver || player === this.gunner) this.leaveSeat(player);
      else if (Math.hypot(player.x - this.jeep.x, player.y - this.jeep.y) < this.enterReach * 1.6) this.enter(player);
      else if (!this.gunner) { player.finger = null; player.pad = null; player.walker.goIn = true; }
    } else if (action.type === 'jet') {
      player.walker.jetBtn = action.held === true;
    } else if (action.type === 'axes' && [action.x, action.y].every((v) => Number.isFinite(v) && Math.abs(v) <= 1)) {
      player.pad = action.x || action.y ? { x: action.x, y: action.y } : null;
    } else if (action.type === 'point' && [action.x, action.y].every((v) => Number.isFinite(v) && v >= 0 && v <= 1)) {
      const { world } = this.game;
      const p = { x: action.x * world.W, y: action.y * world.H };
      if (player === this.gunner) {
        if (!action.tap) return;
        const ground = world.toBoard(p.x, p.y);
        let best = Infinity;
        this.target = null;
        for (const zombie of this.game.zombies) {
          const centre = world.toScreen(zombie.x, zombie.y, 25);
          const distance = Math.min(Math.hypot(centre.x - p.x, centre.y - p.y),
            Math.hypot(zombie.x - ground.x, zombie.y - ground.y));
          if (distance < Math.max(34, zombie.r * 1.4) && distance < best) {
            best = distance;
            this.target = zombie;
          }
        }
      } else {
        player.finger = p;
      }
    }
  }

  onFoot() {
    return this.players.filter((player) => player && player !== this.driver && player !== this.gunner);
  }

  subjects() {
    return [this.jeep, ...this.onFoot()];
  }

  canMove(actor, x, y) {
    const reach = this.game.world.reach;
    const maxX = 2 * reach.halfBottom - 2 * this.jeepRadius - 20;
    const maxY = reach.up + reach.down - 2 * this.jeepRadius - 20;
    return this.subjects().every((other) => other === actor
      || (Math.abs(x - other.x) <= maxX && Math.abs(y - other.y) <= maxY));
  }

  update(s, now) {
    const j = this.jeep;
    const guest = this.players[1];
    if (guest && now - (guest.lastInput || now) > 1800) {
      guest.finger = null;
      guest.pad = null;
      guest.walker.jetBtn = false;
    }
    j.finger = this.driver?.finger;
    this.game.driveJeep(j, s, now, this.driver?.pad || null);
    for (const player of this.onFoot()) {
      player.weapon = j.weapon;
      this.game.walk(player, s, now, this);
    }
    const target = this.target && this.game.zombies.includes(this.target) ? this.target : null;
    this.game.aimTurret(j, now, s, undefined, this.gunner ? target : undefined);
    j.model.shield.setEnabled(this.game.hasBoost(j, 'shield', now));
    j.model.blade.setEnabled(this.game.hasBoost(j, 'dozer', now));
  }

  touchZombie(zombie, now) {
    for (const player of this.onFoot()) {
      if (now < player.safeUntil || (player.walker.h > this.jetSafe && this.jetOver.includes(zombie.kind))) continue;
      if (Math.hypot(player.x - zombie.x, player.y - zombie.y) >= (this.walkerRadius + zombie.r) * 0.85) continue;
      this.placeBesideJeep(player);
      player.safeUntil = now + 1800;
      this.game.popText(player.x, player.y - 35, 'Back by the jeep!', player.color, 24);
    }
  }
}
