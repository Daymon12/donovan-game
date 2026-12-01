import { button, el } from './hud.js';
import { makeHen } from './zombie.js';
import { PLANETS, unlockChickenPlanet } from './travel.js';
import { hex } from './world.js';

const FLIGHT_COLORS = ['#f6f2ea', '#c97b3d', '#fff4dc', '#e8a33a', '#63554f'];

function glass(scene) {
  const mat = new BABYLON.StandardMaterial('space-glass', scene);
  mat.diffuseColor = hex('#8be5ff');
  mat.emissiveColor = hex('#164454');
  mat.alpha = 0.2;
  return mat;
}

function astronaut(scene, parent, canopy, color) {
  const hen = makeHen(scene);
  hen.parent = parent;
  const feathers = hen.getChildMeshes().find((m) => m.name === 'henBody').material;
  feathers.diffuseColor = hex(color);
  const helmet = BABYLON.MeshBuilder.CreateSphere('chicken-helmet', { diameter: 19, segments: 14 }, scene);
  helmet.parent = hen;
  helmet.position.set(0, 24, 6);
  helmet.material = canopy;
  return hen;
}

function speak(text) {
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
  const line = new SpeechSynthesisUtterance(text);
  line.lang = 'en-US';
  line.pitch = 1.45;
  speechSynthesis.speak(line);
}

export default class ChickenFlight {
  constructor(space, count, now) {
    this.space = space;
    this.world = space.world;
    this.ship = space.game.ships[0];
    const { scene } = space;
    this.root = new BABYLON.TransformNode('chicken-flight', scene);
    this.root.parent = space.root;
    this.guide = new BABYLON.TransformNode('chicken-spacecraft', scene);
    this.guide.parent = this.root;
    this.hull = this.world.spawn('ship', 150);
    this.hull.parent = this.guide;
    const canopy = glass(scene);
    this.pilot = astronaut(scene, this.guide, canopy, '#fff4dc');
    this.pilot.position.set(0, 13, 8);
    this.pilot.scaling.setAll(1.48);
    const cockpit = BABYLON.MeshBuilder.CreateSphere('chicken-cockpit', { diameter: 59, segments: 16 }, scene);
    cockpit.parent = this.guide;
    cockpit.position.set(0, 31, 7);
    cockpit.scaling.y = 0.96;
    cockpit.material = canopy;
    this.flock = FLIGHT_COLORS.slice(0, count).map((color) => astronaut(scene, this.root, canopy, color));
    this.origin = { x: this.ship.x, y: this.ship.y };
    const destination = PLANETS.chicken;
    this.meet = {
      x: this.origin.x + Math.sign(space.start.x + destination.dx - this.origin.x) * 185,
      y: this.origin.y + 20,
    };
    this.x = this.meet.x + 180;
    this.y = this.meet.y - 50;
    this.started = now;
    this.phase = 'boarding';
    this.caption = el('div', 'chicken-dialogue');
    this.caption.setAttribute('aria-live', 'polite');
    space.game.ui.append(this.caption);
    for (const ship of space.game.ships) ship.controlsOff = true;
    this.say('Thank you!');
  }

  say(text) {
    this.caption.textContent = text;
    speak(text);
  }

  update(now, s) {
    const elapsed = now - this.started;
    if (this.phase === 'boarding') {
      const ease = Math.min(1, elapsed / 600);
      this.x = this.meet.x + 180 * (1 - ease) ** 2;
      this.y = this.meet.y - 50 * (1 - ease) ** 2;
      this.guide.rotation.y = -0.45;
      const lastBoarder = 900 + (this.flock.length - 1) * 135 + 1050;
      this.flock.forEach((hen, i) => {
        const t = Math.max(0, Math.min(1, (elapsed - 900 - i * 135) / 1050));
        const x = this.origin.x + (i - (this.flock.length - 1) / 2) * 23;
        const y = this.origin.y + 38 + (i % 2) * 20;
        hen.setEnabled(t < 1);
        hen.position.copyFrom(this.world.at(x + (this.x - x) * t, y + (this.y + 31 - y) * t + Math.sin(t * Math.PI) * 35, 14 + 55 * Math.sin(t * Math.PI)));
        hen.rotation.y = Math.atan2(this.x - x, y - this.y);
        hen.rotation.z = Math.sin(t * 40 + i) * 0.2;
        hen.scaling.setAll(0.95 * Math.min(1, (1 - t) * 4));
      });
      if (elapsed >= lastBoarder) this.startGuide(now);
    } else if (this.phase === 'guide') {
      this.guideToPlanet(now, s);
    } else if (this.phase === 'landing') {
      const t = Math.min(1, elapsed / 1150);
      const e = t * t;
      this.x = this.landingFrom.x + (this.planet.x - this.landingFrom.x) * e;
      this.y = this.landingFrom.y + (this.planet.y - this.landingFrom.y) * e;
      this.guide.scaling.setAll(1 - e * 0.88);
      if (t === 1) {
        this.guide.setEnabled(false);
        this.phase = 'landed';
        this.world.burst(this.planet.x, this.planet.y, { count: 14, color: '#ffe29c', ms: 550, h: 35 });
      }
    }
    this.guide.position.copyFrom(this.world.at(this.x, this.y, 16));
    const p = this.world.toScreen(this.x, this.y - 108);
    this.caption.style.left = `${Math.max(95, Math.min(this.world.W - 95, p.x))}px`;
    this.caption.style.top = `${Math.max(52, Math.min(this.world.H - 100, p.y))}px`;
    this.caption.hidden = this.phase !== 'boarding' && (this.phase !== 'guide' || elapsed > 3400);
  }

  startGuide(now) {
    if (!this.space.free?.replayChickenFlight) unlockChickenPlanet();
    this.space.free?.onChickenHandoff?.();
    this.planet = this.space.showChickenPlanet();
    this.space.target = this.planet;
    this.phase = 'guide';
    this.started = now;
    for (const ship of this.space.game.ships) ship.controlsOff = false;
    this.say('Follow us!');
    const { W, H } = this.world;
    this.destination = button(this.space.game.ui, W / 2, H * 0.73, '🐔 Chicken Planet',
      () => this.space.beginLanding(this.planet), { width: 235, height: 56, fontSize: 24, color: '#795323' });
    this.destination.style.display = 'none';
  }

  guideToPlanet(now, s) {
    const dx = this.planet.x - this.x;
    const dy = this.planet.y - this.y;
    const distance = Math.hypot(dx, dy);
    if (distance < this.planet.r * 0.65) {
      this.land(now);
      return;
    }
    this.guide.rotation.y = Math.atan2(dx, -dy);
    const followers = this.space.game.ships.filter((sh) => sh.alive);
    const following = followers.some((sh) => Math.hypot(sh.x - this.x, sh.y - this.y) < 350 &&
      ((sh.vx || 0) * dx + (sh.vy || 0) * dy) / distance > 12);
    const moving = following || now - this.started < 1150;
    this.destination.style.display = moving ? 'none' : '';
    if (!moving) return;
    const lead = Math.min(distance, 145 * s);
    this.x += dx / distance * lead;
    this.y += dy / distance * lead;
  }

  land(now) {
    if (this.destination && this.space.landing) this.destination.style.display = 'none';
    if (this.phase !== 'guide') return;
    this.phase = 'landing';
    this.started = now;
    this.landingFrom = { x: this.x, y: this.y };
    this.destination.style.display = this.space.landing ? 'none' : '';
  }

  destroy() {
    this.caption.remove();
    this.destination?.remove();
    this.root.dispose(false, true);
  }
}

// This is the arrival handoff. The planet's playable level can start here.
export function chickenPlanetScreen(world, ui, onBack) {
  const { scene, W, H } = world;
  const root = new BABYLON.TransformNode('chicken-planet-arrival', scene);
  const previous = scene.clearColor.clone();
  scene.clearColor = BABYLON.Color4.FromHexString('#bada90ff');
  const field = BABYLON.MeshBuilder.CreateGround('chicken-meadow', { width: W * 2, height: H * 2 }, scene);
  field.parent = root;
  field.position.y = -2;
  const grass = new BABYLON.StandardMaterial('chicken-meadow', scene);
  grass.diffuseColor = hex('#9cba61');
  field.material = grass;
  const pad = BABYLON.MeshBuilder.CreateCylinder('chicken-landing-pad', { diameter: Math.min(W, H) * 0.56, height: 9, tessellation: 28 }, scene);
  pad.parent = root;
  pad.material = new BABYLON.StandardMaterial('chicken-pad', scene);
  pad.material.diffuseColor = hex('#dcbb70');
  const ship = world.spawn('ship', 140);
  ship.parent = root;
  ship.position.set(0, 25, 44);
  const canopy = glass(scene);
  FLIGHT_COLORS.forEach((color, i) => {
    const hen = astronaut(scene, root, canopy, color);
    hen.position.set((i - 2) * 50, 8, -72 + (i % 2) * 20);
    hen.rotation.y = Math.PI - (i - 2) * 0.25;
    hen.scaling.setAll(1.4);
  });
  const title = el('div', 'title');
  title.textContent = '🐔 Chicken Planet';
  title.style.top = `${H * 0.19}px`;
  title.style.fontSize = `${Math.min(76, W / 12)}px`;
  ui.append(title);
  button(ui, W / 2, H * 0.79, '🚀 Back to Space', onBack, { width: 225, height: 62, fontSize: 25 });
  return () => {
    scene.clearColor = previous;
    root.dispose(false, true);
  };
}
