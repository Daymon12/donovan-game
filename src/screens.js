// The screens (like pages of a website): Title (pick a game), Settings,
// and the games: Space Rocks (game.js) and Zombie Jeep (zombie.js).
// Menus are plain HTML on top of the 3D view; only one screen shows at a time.
import Game from './game.js';
import ZombieGame from './zombie.js';
import { button, el } from './hud.js';
import { VERSION } from './version.js';
import { checkForUpdate } from './update.js';
import * as settings from './settings.js';
import Mountain from './mountain.js';
import BirdGame from './bird.js';
import { hangarScreen, builderScreen, playerCount } from './shipbuilder.js';
import * as travel from './travel.js';

let leave = () => {}; // cleans up the current screen

function open(world, ui, screen) {
  leave();
  ui.innerHTML = '';
  leave = screen(world, ui) || (() => {});
}

// ---------- Title ----------

// (When the app starts mid trip - it was closed out in space - it opens
// back up in space, with the way home still remembered.)
let started = false;
export function showTitle(world, ui) {
  const trip = !started && travel.load();
  started = true;
  if (trip) open(world, ui, (w, u) => spaceScreen(w, u, trip));
  else open(world, ui, titleScreen);
}

function titleScreen(world, ui) {
  const { W, H } = world;

  const title = el('div', 'title');
  title.textContent = "Donovan's Games";
  title.style.top = `${H * 0.2}px`;
  ui.append(title);

  // Pick a game: one small tile per game.
  const tilesY = H * 0.5;
  const pick = el('div', 'small');
  pick.textContent = 'Pick a game';
  Object.assign(pick.style, { left: `${W / 2}px`, top: `${tilesY - 140}px`, transform: 'translateX(-50%)', fontSize: '28px', color: '#c9cdf0' });
  ui.append(pick);
  const games = [
    ['🚀', 'Space Rocks', '#5b6ee1', hangar],
    ['🧟', 'Zombie Jeep', '#3f8f3a', zombieScreen],
    ['⛰️', 'Mountain', '#b8743f', mountainScreen],
    ['🐦', 'Bird Words', '#d35d8e', birdScreen],
  ];
  const step = Math.min(270, (W - 40) / games.length);
  games.forEach(([icon, name, color, screen], i) => {
    const x = W / 2 + (i - (games.length - 1) / 2) * step;
    tile(ui, x, tilesY, icon, name, color, () => open(world, ui, screen), step - 24);
  });

  // Grown-up corner: version number, update. (Settings are in the Hangar.)

  const version = el('div', 'small');
  version.textContent = `v${VERSION}`;
  Object.assign(version.style, { left: `${W / 2}px`, top: `${H - 36}px`, transform: 'translateX(-50%)' });
  ui.append(version);

  const status = el('div', 'small');
  Object.assign(status.style, { right: '24px', top: `${H - 140}px` });
  ui.append(status);

  let busy = false;
  button(ui, W - 104, H - 52, '↻ Update', async () => {
    if (busy) return;
    busy = true;
    status.textContent = 'Checking...';
    const result = await checkForUpdate();
    status.textContent = result.message;
    if (!result.reloading) busy = false;
  }, { width: 160, height: 56, fontSize: 24, color: '#3a4070' });
}

// ---------- Settings ----------

function settingsScreen(world, ui) {
  const { W, H } = world;

  const title = el('div', 'title');
  title.textContent = 'Settings';
  title.style.top = `${H * 0.12}px`;
  title.style.fontSize = '72px';
  ui.append(title);

  stepper(ui, W, 'controls', H * 0.27);
  stepper(ui, W, 'bulletSpeed', H * 0.42);
  stepper(ui, W, 'bulletSize', H * 0.57);

  // Preview: a sample bullet flying up at the chosen speed and size.
  const previewTop = H * 0.67;
  const previewBottom = H * 0.86;
  const label = el('div', 'small');
  label.textContent = 'Preview';
  Object.assign(label.style, { left: `${W / 2}px`, top: `${previewTop - 40}px`, transform: 'translateX(-50%)' });
  const bullet = el('div', 'preview-bullet');
  ui.append(label, bullet);

  let y = previewBottom;
  const stop = world.onFrame((now, dt) => {
    y -= settings.get('bulletSpeed').value * dt / 1000;
    if (y < previewTop) y = previewBottom;
    const s = settings.get('bulletSize').value;
    bullet.style.transform = `translate(${W / 2}px, ${y}px) translate(-50%, -50%) scale(${s})`;
  });

  button(ui, W / 2, H * 0.93, '◀ Back', () => open(world, ui, hangar),
    { width: 220, height: 80, fontSize: 34 });

  return stop;
}

// One row: label, [-] current choice [+]
function stepper(ui, W, key, y) {
  const label = el('div', 'label');
  label.textContent = settings.OPTIONS[key].label;
  Object.assign(label.style, { left: `${W / 2}px`, top: `${y - 60}px` });

  const value = el('div', 'value');
  value.textContent = settings.get(key).name;
  Object.assign(value.style, { left: `${W / 2}px`, top: `${y + 10}px` });
  ui.append(label, value);

  const change = (d) => { value.textContent = settings.step(key, d).name; };
  button(ui, W / 2 - 220, y + 10, '−', () => change(-1), { width: 100, height: 90, fontSize: 60, color: '#3a4070' });
  button(ui, W / 2 + 220, y + 10, '+', () => change(+1), { width: 100, height: 90, fontSize: 60, color: '#3a4070' });
}

// A small game tile: big picture, name underneath.
function tile(ui, x, y, icon, name, color, onPress, width = 240) {
  const w = Math.min(240, width);
  const t = button(ui, x, y, '', onPress, { width: w, height: 190, color });
  t.classList.add('tile');
  const pic = el('div', 'tile-icon');
  pic.textContent = icon;
  const label = el('div', 'tile-name');
  label.textContent = name;
  t.append(pic, label);
}

// ---------- Games ----------

function birdScreen(world, ui) {
  const game = new BirdGame(world, ui, {
    onBack: () => open(world, ui, titleScreen),
    onRestart: () => open(world, ui, birdScreen),
  });
  return () => game.destroy();
}

// resume: where to carry on from (that planet's top level, see travel.js).
// dropOff: you came by rocket from space, so it lands and drops you off.
function mountainScreen(world, ui, { resume = null, dropOff = false } = {}) {
  const game = new Mountain(world, ui, {
    resume,
    dropOff,
    onBack: () => open(world, ui, titleScreen),
    onRestart: () => open(world, ui, mountainScreen),
    onSpace: (state) => flyToSpace(world, ui, 'mountain', state),
  });
  return () => game.destroy();
}

function zombieScreen(world, ui, { resume = null, dropOff = false } = {}) {
  const game = new ZombieGame(world, ui, {
    resume,
    dropOff,
    onBack: () => open(world, ui, titleScreen),
    onRestart: () => open(world, ui, zombieScreen),
    onSpace: (state) => flyToSpace(world, ui, 'zombie', state),
  });
  return () => game.destroy();
}

// ---------- Space: Space Rocks is the galaxy, the games are planets (travel.js) ----------

const PLANET_SCREENS = { zombie: zombieScreen, mountain: mountainScreen };

// Got in a game's spaceship: remember how far you'd got there (that's its
// planet's level now), then lift off into space.
function flyToSpace(world, ui, from, state) {
  travel.saveLevel(from, state);
  const trip = { from };
  travel.save(trip);
  open(world, ui, (w, u) => spaceScreen(w, u, trip));
}

// Landed on a game's planet: a rocket drops you off there, at its level.
function landOn(world, ui, key) {
  travel.clear();
  open(world, ui, (w, u) => PLANET_SCREENS[key](w, u, { resume: travel.level(key), dropOff: true }));
}

// Space Rocks, just flying about, lifting off from the planet you came from.
// Fly to any planet to land there (or tap Home to go straight back).
function spaceScreen(world, ui, trip) {
  const land = (key) => landOn(world, ui, key);
  const s = travel.level(trip.from) || {};
  const game = new Game(world, ui, {
    players: Math.min(2, Math.max(1, s.players || s.weapons?.length || 1)),
    free: { home: trip.from, onLand: land },
    onBack: () => land(trip.from),
    onRestart: () => land(trip.from),
  });
  return () => game.destroy();
}

// Space Rocks starts in the Hangar: build your ship, then Play.
function hangar(world, ui) {
  return hangarScreen(world, ui, {
    onBack: () => open(world, ui, titleScreen),
    onPlay: () => open(world, ui, gameScreen),
    onPlayers: () => open(world, ui, hangar),
    onSettings: () => open(world, ui, settingsScreen),
    onBuild: (player) => open(world, ui, (w, u) => builderScreen(w, u, player, {
      onDone: () => open(world, ui, hangar),
    })),
  });
}

function gameScreen(world, ui) {
  const game = new Game(world, ui, {
    players: playerCount(),
    onBack: () => open(world, ui, hangar),
    onRestart: () => open(world, ui, gameScreen),
    onPlanet: (key) => landOn(world, ui, key),
  });
  return () => game.destroy();
}
