// Zombie Jeep: you drive a jeep, seen from above (the camera leans back a
// little, so you see the sides of things), on a grassy field.
//
//   - Hold your finger on the screen: the closest jeep drives toward your finger.
//   - Or (on a computer) a Wii Remote held sideways: the D-pad drives it.
//   - Let go: the jeep stops.
//   - Zombies dig their way out of the ground (a hole opens, then a zombie
//     climbs out) and chase the closest jeep. Don't let one touch you!
//   - Waves: every 30 seconds a new wave starts, and each is harder:
//     zombies come quicker, more of them are fast ones (who run faster
//     every wave), and the slow ones take more hits to knock out.
//   - At the end of each wave a big boss zombie digs out. The next wave
//     only starts once it's knocked out (it takes lots of hits).
//   - Potion bottles pop up now and then. Drive over one for a power-up:
//     blue = speed, yellow = rapid fire, purple = shield, olive = land mines
//     (the jeep drops 10, one a second, behind it; they only blow up zombies),
//     orange = bulldozer
//     (a blade on the front: drive into zombies to flatten them - not the boss!),
//     brown = drum monkey (a little monkey sits down and bangs its drum; every
//     zombie goes after it instead of you, then - BOOM - it blows up: zombies
//     and big zombies nearby are knocked out, and the boss loses half its health).
//   - Turret trailers come out of the weapon box (some buys get a trailer
//     instead of a weapon). They have health bars too, and zombies near one
//     go after it. Drive over one and it hitches on behind the jeep; its own gun shoots
//     zombies by itself (with the same weapon as the jeep, once the jeep has
//     bought one from the weapon box). Tap the trailer to unhitch it: it stays put and keeps
//     shooting. Drive over it again to hitch it back on.
//   - Wave 10: a road 🛣️ opens out of field B (on the right), and a horde of
//     zombies comes after you. Drive out along the road and you're on the
//     Log Road (logroad.js): a 3D race to the Mountain.
//   - Jeep parts 🚙: bought with stars in your space station (My Jeep, see
//     jeepshop.js). Only 2 fit at once; the jeeps start each game with them:
//       🛡️ Armor  - 3 armor plates (the fenders and bumpers go grey): a zombie that gets you breaks a plate
//                   instead (and gets knocked back).
//       🔧 Big jeep - a bit bigger, and it tows TWO turret trailers
//                   (one behind the other).
//       ⚡ Turbo   - a faster engine.
//       🧲 Magnet - potions nearby float over to the jeep.
//     (There was a garage pad 🔧 on the map selling these too; it's switched
//     off now - GARAGE_ON.)
//   - Get out 🚶: tap your jeep (or Get out) and you hop out. The zombies
//     chase you; your gun swings round and shoots them like the turret.
//     Hold Jetpack (or the right mouse button, or Wii button 2) to fly over
//     the small zombies - not the big ones or the boss, they grab you. Walk
//     back into the jeep (or tap it, or Get in) to drive again. On a
//     computer the right mouse button jumps you out of the jeep. On foot,
//     walk into a turret trailer to grab it and drag it along; tap it to let go.
//   - Jeep health ❤️: 10 bars. Each zombie hit takes one, driving or parked.
//     Zombies walk round a parked jeep, but if it's in their way they smash
//     it. No bars left: the jeep's wrecked and that player is out.
//   - A gun on a post in each jeep's truck bed (a chicken mans it 🐔) swings
//     all the way round by itself and shoots the closest zombie (if it's near
//     enough). Get out and walk off (about 15 feet) and the chicken hops out
//     and follows you - and the gun stops till you're back in and it's hopped
//     back on.
//   - Points: every zombie knocked out earns points (shown top left).
//   - From wave 5 a weapon box sits somewhere on the map (a label points to
//     it). Drive over it with enough points to buy a new weapon for that
//     jeep: machine gun, shotgun, rockets or laser. Then the box moves.
//   - The map: three fields. A (bottom left, where you start), B (bottom
//     right) and C (wide, along the top). Paths through the trees open at
//     wave 2 (A to B), wave 5 (B to C) and wave 7 (A to C). The view follows
//     the jeeps (the middle of both, with two players), and the two jeeps
//     can't get further apart than the screen.
//   - A second player can tap "+ Jeep 2" to join with an orange jeep.
//     If a zombie gets one jeep, the other keeps going, and a red rescue
//     potion pops up: grab it (or beat the boss) and the caught jeep comes
//     back. Game over when both are out.
//   - Wave 9: a spaceship 🚀 lands somewhere on the map (a label points to
//     it). Drive into it and you fly off into space (Space Rocks, just
//     flying about, to any planet). Land on Zombie Planet and the rocket
//     drops you off back here, on the furthest wave you got to, with those
//     points and weapons, then flies away (see travel.js). From wave 9 a
//     ship lands again at the start of every wave.
//
// The jeeps and zombies are built from 3D blocks right here in code.
import { button, el } from './hud.js';
import { hex, glowMaterial, setVisibility, paint as paintModel } from './world.js';
import * as sound from './sound.js';
import * as wii from './wiimote.js';
import * as stars from './stars.js';
import { attached } from './jeepshop.js';
import LocalJeepPlayers from './local-jeep.js';

const JEEP_TOP_SPEED = 300;    // pixels per second
const JEEP_TURN = 5;           // how fast it turns (radians per second)
const JEEP_BRAKE = 1400;       // how quickly it stops when you let go
const JEEP_RADIUS = 34;        // for bumping into zombies
// How big things look here (the models are shared with the Log Road and
// the Mountain, which keep their own sizes). With the tilted camera the
// zombies stand up tall, so they're a bit smaller and the jeep a bit bigger.
const JEEP_SCALE = 1.2;
const ZOMBIE_SCALE = 0.72;
// Getting out 🚶: tap your jeep (or Get out) and you hop out beside it. It
// stays parked (its gun keeps shooting), and the zombies come after YOU.
// Hold Jetpack to fly up out of their reach (and go quicker) until the fuel
// runs out; it fills up again on the ground. Walk back into the jeep (or tap
// it, or Get in) to drive again.
const PLAYER_COLORS = ['#2ec4ff', '#ff7a45']; // the drivers' jackets (player 1, player 2)
const WALK_SPEED = 165;        // on foot (fast zombies catch up from wave 3!)
const JET_SPEED = 250;         // flying with the jetpack
const WALKER_RADIUS = 16;      // for bumping into zombies
const WALKER_SCALE = 1.3;      // the person model (made in jeep sizes) is this much bigger here
const JET_UP = 240;            // how fast the jetpack lifts you (pixels per second)...
const JET_FALL = 520;          // ...and how fast you drop when you let go
const JET_TOP = 110;           // no higher than this
const JET_SAFE = 30;           // up higher than this, zombies can't reach you
const JET_FUEL_SECS = 2.2;     // a full jetpack lasts this long
const JET_REFILL = 0.45;       // fuel back per second, on the ground
const GET_IN_REACH = 70;       // walk this close to your jeep and you get in
const JET_OVER = ['slow', 'fast']; // the zombies you can fly over (big ones and the boss reach up and grab you)
const WALKER_BARREL = 26;      // the person's gun: bullets come out this far in front
const DRAG_REACH = 46;         // on foot, walk this close to a turret trailer and you grab its tow bar
const DRAG_HAND = 14;          // (you hold it this far behind you)
// The chicken gunner 🐔: get out and go further than HEN_LEAVE from the
// jeep and it hops out and follows you about (and the jeep's gun stops,
// with nobody on it). Get back in and it runs back and hops on the gun again.
const HEN_LEAVE = 180;         // about 15 feet (the person's about 5 and a half feet tall)
const HEN_FOLLOW = 50;         // it keeps this far behind you...
const HEN_SPEED = 230;         // ...running this fast to keep up
const HEN_HOP_MS = 450;        // hopping out of (or into) the jeep takes this long
const WALKER_GUN_ARC = 0.95;   // ...and they can only swing their arm this far (radians, about 55 degrees)
                               //    either side of the way they're facing - not all the way round like a turret
// Jeep health ❤️: 10 bars. Every zombie hit takes one (driving or parked);
// none left and the jeep's wrecked - that player is out. Drive into a small
// zombie and you run it over (no bulldozer needed) - for a bar.
const JEEP_HEALTH = 10;
const HP_SHOW_MS = 1500;       // the health bar (faint, under the jeep) lights up this long after a hit
const TRAILER_HEALTH = 10;     // turret trailers have health bars too...
const TRAILER_AGGRO = 240;     // ...and zombies this close to one go after it (rather than you)
const TRAILER_REACH = 40;      //    (this close to its middle - plus their size - they're hitting it)
const JEEP_HIT_SAFE_MS = 700;  // after a hit, the jeep can't be hit again for this long...
const JEEP_HIT_KNOCK = 70;     // ...and the zombie that hit it gets knocked back this far
// Ramming 🐂: big zombies and the boss are too big to run over, but keep
// driving into one and it gets hurt (and so does the jeep).
const RAM_SPEED = 60;          // the jeep has to be going at least this fast...
const RAM_EVERY_MS = 400;      // ...and every this long pushing into it...
const RAM_DAMAGE = 2;          // ...knocks this many hits off it
const RAM_SHOVE = 70;          // a big zombie gets shoved along this fast (pixels per second; the boss doesn't budge)
const RAM_HURT_MS = 1000;      // the jeep loses a bar every this long while it's touching one
// Zombies don't go after a parked jeep: they walk round it. But if it's in
// their way (blocking a path through the trees, say), they smash it.
const PARKED_HALF = 50;        // a parked jeep, for zombies walking round it: a line this far
const PARKED_RADIUS = 34;      // ...each way from its middle (front to back), and this wide each side of that
                               // (a bit longer than the jeep, so one parked across a path through the trees blocks it)
const SMASH_STUCK_MS = 800;    // held up by it (getting nowhere) this long: they start smashing...
const SMASH_EVERY_MS = 900;    // ...a bar every this often
const TAP_MS = 260;            // a press shorter than this is a tap (not driving)
const JOIN_SAFE_MS = 2000;
const REAR_AXLE = 22;          // back wheels: this far behind the jeep's middle...
const WHEEL_GAP = 19;          // ...and this far either side (for tyre tracks)     // a jeep that just joined can't be caught for this long
const ZOMBIE_RADIUS = 24;
const FIRST_ZOMBIE_MS = 1200;  // first zombie arrives after this long

// Waves: every WAVE_MS a new, harder wave starts.
const WAVE_MS = 30000;
const SPAWN_EVERY_MS = 2000;   // time between zombies in wave 1...
const SPAWN_QUICKER = 0.85;    // ...each wave they come this much quicker...
const SPAWN_FASTEST_MS = 500;  // ...but never quicker than this

// Two kinds of zombie:
//   slow  - shuffles along at the same speed every wave, but takes one more
//           hit to knock out each wave (wave 1: 1 hit, wave 2: 2 hits, ...).
//   fast  - thin, orange shirt, darker skin. Always 1 hit, but runs faster
//           every wave. More of them show up in later waves.
const SLOW_SPEED = [40, 60];   // pixels per second
const SLOW_TURN = 1.6;         // how fast it turns to follow a jeep (radians/second)
const SLOW_MAX_HITS = 8;
const FAST_SPEED = 110;        // in wave 1...
const FAST_SPEED_PER_WAVE = 22; // ...plus this much each wave...
const FAST_SPEED_MAX = 240;    // ...up to this (the jeep's top speed is 300)
const FAST_TURN = 2.4;
const FAST_CHANCE = 0.15;      // share of fast zombies in wave 1...
const FAST_CHANCE_PER_WAVE = 0.1; // ...plus this each wave...
const FAST_CHANCE_MAX = 0.6;   // ...up to this

// Big zombies: halfway through every wave (from wave 2), three of them dig
// out together. Each is about half the boss's size and has half its hits.
// Too big for the bulldozer.
const BIG_FROM_WAVE = 2;
const BIG_COUNT = 3;
const BIG_SIZE = 1.25;         // its hole and how much room it takes (normal zombie = 1, boss = 2.2)
const BIG_SPEED = 45;
const BIG_TURN = 1.3;

// The boss: when a wave's 30 seconds are up, a big zombie (about as big as
// the jeep) digs out. Other zombies keep coming, and the next wave only
// starts once the boss is knocked out.
const BOSS_SIZE = 2.2;         // times bigger than a normal zombie
const BOSS_SPEED = 32;         // slow, heavy steps
const BOSS_TURN = 1.0;
const BOSS_HITS = 20;          // hits to knock it out in wave 1...
const BOSS_HITS_PER_WAVE = 8;  // ...plus this many more each wave

// Potion bottles pop up now and then; drive over one for a power-up.
const POTION_EVERY_MS = [7000, 11000]; // a new bottle every 7 to 11 seconds
const POTION_LASTS_MS = 10000;  // a bottle disappears if nobody grabs it
const BOOST_MS = 18000;         // how long a power-up lasts
const POTIONS = {
  speed:  { color: '#3aa0ff', label: 'Speed!' },     // jeep drives much faster
  rapid:  { color: '#ffd84d', label: 'Rapid fire!' }, // gun shoots much faster
  shield: { color: '#b46bff', label: 'Shield!' },    // zombies can't get you
  dozer:  { color: '#ff8c1a', label: 'Bulldozer!' }, // blade on the front flattens zombies (not the boss)
  mines:  { color: '#8fa63a', label: 'Land mines!' }, // drops a mine behind the jeep every few seconds
  monkey: { color: '#a0602a', label: 'Drum monkey!' }, // a monkey the zombies chase instead of you, then BOOM
};
// Drum monkey: sits where the jeep dropped it, drumming, for MONKEY_MS; then it explodes.
const MONKEY_MS = 7000;
const MONKEY_BEAT_MS = 300;    // time between drum beats (quicker near the end)
const MONKEY_BLAST = 300;      // knocks out zombies and big zombies this close...
const MONKEY_BOSS_REACH = 520; // ...and the boss loses half its health if it's this close (it's slow, so it gets a longer reach)
// Turret trailers: bought from the weapon box. They stay for good.
const BOX_TRAILER_CHANCE = 0.35; // turret trailers come out of the weapon box: this share of buys (the rest: a new weapon)
const TRAILER_MAX = 3;         // ...while there are fewer than this many trailers on the map
const HITCH_BACK = 54;         // the tow ball: this far behind the jeep's middle
const TOW_LENGTH = 62;         // from the tow ball to the middle of the trailer
const TRAILER_GRAB = 30;       // drive this close (plus the jeep's size) to hitch on
const TRAILER_TAP = 70;        // a tap this close to a hitched trailer unhitches it
const TRAILER_REHITCH_MS = 1500; // just unhitched: can't hitch back on for this long
const TRAILER_BACK = 36;       // a big jeep's second trailer hooks on this far behind the first one's middle
// The garage 🔧: jeep upgrades. (Switched off: parts are bought in the
// space station now. The upgrades below are what those parts do.)
const GARAGE_ON = false;
const GARAGE_WAVE = 3;         // it turns up at this wave
const GARAGE_PRICE = 250;      // points for one upgrade
const GARAGE_REACH = 70;       // drive this close (plus the jeep's size) to the garage pad
const GARAGE_MOVE_MS = 1500;   // after a buy it vanishes, then pops up somewhere else
const ARMOR_PLATES = 3;        // 🛡️ hits the armor takes before a zombie can catch the jeep
const ARMOR_SAFE_MS = 1200;    // ...and after a plate breaks, the jeep can't be hit for this long
const ARMOR_KNOCK = 90;        // the zombie that broke it gets knocked back this far
const BIG_JEEP = 1.18;         // 🔧 how much bigger a big jeep looks
const BIG_TRAILERS = 2;        //    trailers a big jeep can tow (a normal jeep: 1)
const TURBO = 1.25;            // ⚡ top speed x1.25
const MAGNET_REACH = 300;      // 🧲 potions this close float over to the jeep...
const MAGNET_PULL = 260;       //    ...this fast
const UPGRADES = {
  armor: { label: '🛡️ Armor!', color: '#b8c4d6', has: (j) => j.armor > 0 },
  big: { label: '🔧 Big jeep! Tows 2 trailers', color: '#ff9f1a', has: (j) => j.big },
  turbo: { label: '⚡ Turbo engine!', color: '#ffe14d', has: (j) => j.turbo },
};
const TRAILER_GUN = { name: 'Trailer gun', ms: 320, shots: 1, spread: 0.08, damage: 1, speed: 800, size: 5, color: '#9dff6a' };
// Rescue potion: only shows up while a jeep is caught. Grab it and that jeep comes back.
const RESCUE = { color: '#ff4d6d', label: 'Rescue!' };
const RESCUE_AFTER_MS = 4000;   // pops up this long after a jeep is caught (or after the last one vanished)
const RESCUE_LASTS_MS = 15000;
// Land mines (from the mines potion): MINES_PER_POTION drop behind the
// jeep, one every MINE_EVERY_MS. A zombie that steps on one sets it off; jeeps can't.
const MINE_EVERY_MS = 1000;
const MINES_PER_POTION = 10;
const MINE_BLAST = { blast: 115, damage: 5 }; // hurts every zombie this close
const MINE_LASTS_MS = 45000;   // an unused mine fades away after this long
const SPEED_BOOST = 1.6;        // top speed x1.6 with the speed potion
const RAPID_FACTOR = 0.35;      // rapid-fire potion: time between shots x0.35
const HOLE_MS = 900;           // a hole takes this long to open...
const CLIMB_MS = 900;          // ...then the zombie takes this long to climb out
const HOLE_STAYS_MS = 1500;    // the empty hole stays this long before filling in...
const HOLE_FADE_MS = 10000;    // ...then its ring of dug-up dirt fades away over this long
const HOLE_MIN_DISTANCE = 230; // holes never open closer than this to a jeep
const TURRET_RANGE = 380;      // the gun only shoots zombies this close (pixels)
const TURRET_TURN = 7;         // how fast the gun swings round (radians per second)

// Weapons. Every jeep starts with the gun; the weapon box sells the others.
//   ms = time between shots, shots = bullets per shot (spread out over `spread`
//   radians), damage = hits taken off a zombie, life = how long a bullet flies
//   (ms, else until off screen), blast = rockets hurt everything this close,
//   pierce = laser bolts go through zombies.
const WEAPONS = {
  gun:     { name: 'Gun',          ms: 650,  shots: 1, spread: 0,    damage: 1, speed: 700,  size: 6,  color: '#ffd84d' },
  machine: { name: 'Machine gun!', ms: 150,  shots: 1, spread: 0.12, damage: 1, speed: 900,  size: 5,  color: '#fff17a' },
  shotgun: { name: 'Shotgun!',     ms: 800,  shots: 6, spread: 0.6,  damage: 1, speed: 750,  size: 5,  color: '#ffb347', life: 500 },
  rocket:  { name: 'Rockets!',     ms: 1100, shots: 1, spread: 0,    damage: 4, speed: 520,  size: 11, color: '#ff6a3d', blast: 120 },
  laser:   { name: 'Laser!',       ms: 380,  shots: 1, spread: 0,    damage: 2, speed: 1400, size: 5,  color: '#5ef0ff', pierce: true },
};

// Points for knocking zombies out, and the weapon box.
const POINTS = { slow: 10, fast: 15, big: 40, boss: 100 };
const BOX_WAVE = 5;            // the box first shows up at this wave
const BOX_PRICE = 300;         // points for one go
const BOX_MOVE_MS = 1500;      // after a buy it vanishes, then pops up somewhere else

// The road 🛣️ to the Mountain: opens at this wave, with a horde behind you.
const ROAD_WAVE = 10;
const ROAD_HORDE = 14;         // fast zombies that come after you when it opens...
const ROAD_HORDE_MS = 280;     // ...one this often

// The spaceship 🚀: lands at this wave. Drive into it to fly off to space.
const SHIP_WAVE = 9;
const SHIP_SIZE = 130;         // (the Space Rocks ship, a bit bigger than the jeep)
const SHIP_REACH = 70;         // drive this close (plus the jeep's size) to get in
const SHIP_AWAY = 60;          // back from space: drive this far off before it'll take you again

// The map, in screens: A bottom left (start), B bottom right, C wide along the top.
const FIELDS = [
  { x: 0, y: 0, w: 1, h: 1 },  // A
  { x: 1, y: 0, w: 1, h: 1 },  // B
  { x: 0, y: -1, w: 2, h: 1 }, // C
];
// Paths through the trees: on field a's `side`, `at` this far along it (0 to 1), into field b.
const OPENINGS = [
  { wave: 2, a: 0, b: 1, side: 'right', at: 0.5 },  // 1: A to B
  { wave: 5, a: 1, b: 2, side: 'top', at: 0.57 },   // 2: B to C
  { wave: 7, a: 0, b: 2, side: 'top', at: 0.48 },   // 3: A to C
];
const GAP_HALF = 130;          // a path is twice this wide
const PATH_DEPTH = 170;        // and reaches this far either side of the tree line
const CAMERA_FOLLOW = 6;       // how quickly the view catches up with the jeeps
// The camera leans back this far from straight down (radians; 0.5 = about
// 29 degrees), so you see the sides of the jeep and the zombies, and the
// field stretches away a little at the top of the screen.
const CAMERA_TILT = 0.5;
const CAMERA_FOV = 0.6;        // how wide the camera sees (smaller = less stretched)

// Background music: loops all game, but goes quiet while the wave track
// plays (so you can hear it), then comes back up.
const MUSIC_FILE = 'assets/audio/music.mp3';
const MUSIC_VOLUME = 0.45;
const MUSIC_QUIET = 0.08;

export default class ZombieGame {
  // resume: back from space - carry on from where you got in the spaceship
  // ({ wave, points, weapons, ship: { x, y } }, see toTrip()).
  // onSpace(state): got in the spaceship (screens.js flies you off to space).
  // dropOff: you came by rocket from space - it lands and drops you off.
  // onRoad(state): drove out along the road at wave 10 (screens.js: the Log Road).
  constructor(world, ui, { onBack, onRestart, onSpace = null, onRoad = null, resume = null, dropOff = false, localCoop = false }) {
    this.world = world;
    this.ui = ui;
    this.onRestart = onRestart;
    this.onSpace = onSpace;
    this.onRoad = onRoad;
    const { W, H } = world;
    this.root = new BABYLON.TransformNode('zombie-game', world.scene);
    this.mats = makeMaterials(world.scene);
    world.setTilt(CAMERA_TILT, CAMERA_FOV);
    makeForest(this);

    // Softer daylight than space (bright colours wash out otherwise).
    this.sun = world.scene.getLightByName('sun');
    this.sky = world.scene.getLightByName('sky');
    this.oldLight = [this.sun.intensity, this.sky.intensity];
    this.sun.intensity = 0.75;
    this.sky.intensity = 0.55;

    this.areas = [];     // fields built so far
    this.fields = [];    // ...by number (0 = A, 1 = B, 2 = C)
    this.paths = [];     // open paths between fields
    this.buildArea(0);
    this.box = null;     // the weapon box (from wave 5)
    this.points = 0;

    // Jeep 1 starts in the middle, pointing up. Jeep 2 joins with the button.
    this.jeeps = [this.makeJeep(W / 2, H / 2, 'green')];
    this.fitParts(this.jeeps[0]);
    this.shots = [];

    this.zombies = [];   // zombies out of the ground, chasing
    this.diggers = [];   // zombies still climbing out of their holes
    this.holes = [];     // empty holes waiting to fill in
    this.potions = [];   // bottles waiting to be picked up
    this.mines = [];     // land mines on the ground
    this.monkeys = [];   // drum monkeys (zombies chase these instead of the jeeps)
    this.trailers = [];  // turret trailers (hitched to a jeep, or standing on their own)
    this.garage = null;  // the garage pad 🔧 (upgrades a jeep to a big jeep)
    this.started = performance.now();
    this.wave = 1;
    this.waveStarted = this.started;
    this.nextZombieAt = this.started + FIRST_ZOMBIE_MS;
    this.nextPotionAt = this.started + between(...POTION_EVERY_MS);
    this.over = false;
    this.ship = null;    // the spaceship (from wave 9)
    if (resume) this.resumeFrom(resume);

    // At the top: which wave it is, and seconds left in this wave.
    this.clock = el('div', 'zombie-clock');
    this.clock.style.left = `${W / 2}px`;
    ui.append(this.clock);
    this.pointsEl = el('div', 'points');
    ui.append(this.pointsEl);
    this.drawPoints();
    this.showWaveBanner();

    // The wave track plays now, at the start, and again after each boss
    // (just before the next wave). No new zombies come out while it plays;
    // zombies already out keep chasing.
    this.phase = 'fight';
    this.music = sound.play('wave');
    this.quietUntil = this.started + sound.duration('wave') * 1000;
    this.song = sound.music(MUSIC_FILE, MUSIC_QUIET); // starts quiet: the wave track is playing
    this.songQuiet = true;

    // Boss health bar (hidden until a boss comes out).
    this.bossBar = el('div', 'boss-bar');
    this.bossBar.style.left = `${W / 2}px`;
    this.bossBar.append(el('div'));
    this.bossBar.style.display = 'none';
    ui.append(this.bossBar);

    if (localCoop) {
      this.coop = new LocalJeepPlayers(this, {
        makePerson, colors: PLAYER_COLORS, walkScale: WALKER_SCALE, jeepRadius: JEEP_RADIUS,
        walkerRadius: WALKER_RADIUS, enterReach: GET_IN_REACH, jetSafe: JET_SAFE, jetOver: JET_OVER,
      });
      this.stopTouch = () => {};
    } else {
      button(ui, 70, 40, '◀ Back', onBack, { width: 110, height: 52, fontSize: 22 });
      this.makeFootButtons(this.jeeps[0], 0);
      this.joinButton = button(ui, W - 90, 40, '+ Jeep 2', () => this.joinSecondJeep(),
        { width: 150, height: 52, fontSize: 24, color: '#d9822b' });
      this.setUpTouch();
    }

    // Wii Remotes (computer only): remote 1 drives the green jeep, remote 2 the orange one.
    if (wii.supported && !localCoop) {
      this.wiiButton = button(ui, W - 105, 104, '', async () => {
        if (!(await wii.connect()) && !this.destroyed) this.wiiHelp();
      }, { width: 180, height: 52, fontSize: 22, color: '#3b8fd9' });
      const label = (rs) => { this.wiiButton.textContent = rs.length ? `🎮 Wii × ${rs.length}` : '🎮 Wii Remote'; };
      label(wii.list());
      this.stopWii = wii.onChange(label);
    }

    if (resume) this.resumeJeeps(resume);
    if (dropOff) this.dropOff();

    this.stopFrames = world.onFrame((now, dt) => this.update(now, dt));
    window.game = this; // for testing from the browser console
  }

  // ---------- The spaceship 🚀 (and coming back from space) ----------

  // Back from space: the same wave (from its start), points and the paths
  // that were open. (Called before the jeeps are made.)
  resumeFrom(R) {
    this.wave = Math.max(1, R.wave || 1);
    this.points = R.points || 0;
    for (const o of OPENINGS) if (o.wave <= this.wave) this.openPath(o, { quiet: true });
  }

  // ...then the jeeps, with their weapons, parked just by the spaceship.
  resumeJeeps(R) {
    const now = performance.now();
    const weapons = R.weapons || [];
    if (weapons.length > 1) this.joinSecondJeep();
    this.jeeps.forEach((j, i) => {
      if (WEAPONS[weapons[i]]) j.weapon = weapons[i];
    });
    if (this.wave >= BOX_WAVE) this.placeBox(now);
    if (this.wave >= SHIP_WAVE) {
      this.placeShip(R.ship);
      this.ship.armed = false; // (it won't take you straight back off)
      this.jeeps.forEach((j, i) => {
        const spot = { x: this.ship.x + i * 80, y: this.ship.y + 150 };
        // Just below the ship (or beside it, if the trees are in the way).
        for (const [dx, dy] of [[0, 150], [150, 0], [-150, 0], [0, -150]]) {
          if (this.walkable(this.ship.x + dx + i * 80, this.ship.y + dy, JEEP_RADIUS + 10)) {
            spot.x = this.ship.x + dx + i * 80;
            spot.y = this.ship.y + dy;
            break;
          }
        }
        Object.assign(j, { x: spot.x, y: spot.y, heading: Math.PI, safeUntil: now + JOIN_SAFE_MS });
        j.model.position.copyFrom(this.world.at(j.x, j.y, 0));
        j.model.rotation.y = j.heading;
      });
    }
    if (this.wave >= ROAD_WAVE) this.openRoad(now);
    // The view jumps straight to the jeeps (no sliding across the map).
    this.followCamera(1);
    this.drawPoints();
  }

  // The rocket drops you off: down it comes from the sky, out drives the
  // jeep, and off it flies again. (From wave 9, a ship lands again when the
  // next wave starts.)
  dropOff() {
    if (!this.ship) {
      const j = this.jeeps[0];
      this.placeShip({ x: j.x, y: j.y - 150 });
    }
    const sh = this.ship;
    sh.armed = false;
    sh.label.style.display = 'none';
    this.arriving = true;
    for (const j of this.jeeps) j.model.setEnabled(false);
    // (Where each jeep ends up: it drives there out of the ship.)
    const ends = this.jeeps.map((j) => ({ x: j.x, y: j.y }));
    const size = sh.model.scaling.clone();
    sh.model.position.copyFrom(this.world.at(sh.x, sh.y - 260, 330));
    sh.model.scaling.copyFrom(size.scale(2.6));
    this.world.animate(1500, (t) => {
      const e = 1 - (1 - t) * (1 - t); // fast, then slowing down to land
      sh.model.scaling.copyFrom(size.scale(2.6 - 1.6 * e));
      sh.model.position.copyFrom(this.world.at(sh.x, sh.y - 260 * (1 - e), 30 + 300 * (1 - e)));
      if (Math.random() < 0.5) this.world.burst(sh.x, sh.y - 260 * (1 - e) + 50, { count: 2, color: Math.random() < 0.5 ? '#ffb347' : '#fff2c4', size: [6, 14], dist: [10, 40], ms: 450, h: 20 });
    }, () => {
      if (this.destroyed) return;
      this.world.shake(200, 5);
      this.driveOut(sh, ends);
    });
  }

  // Landed: the back of the ship opens and out drives the jeep (the second
  // one just after), down a little ramp of dust, to where it starts.
  driveOut(sh, ends) {
    const DRIVE_MS = 1100;
    this.jeeps.forEach((j, i) => {
      const end = ends[i];
      const heading = Math.atan2(end.x - sh.x, -(end.y - sh.y)); // (0 = up the screen)
      j.heading = heading;
      j.x = sh.x;
      j.y = sh.y;
      j.model.position.copyFrom(this.world.at(sh.x, sh.y, 0));
      j.model.rotation.y = heading;
      setTimeout(() => {
        if (this.destroyed) return;
        j.model.setEnabled(true);
        this.world.animate(DRIVE_MS, (t) => {
          const e = 1 - (1 - t) * (1 - t); // fast out of the ship, then slowing down
          j.x = sh.x + (end.x - sh.x) * e;
          j.y = sh.y + (end.y - sh.y) * e;
          j.model.position.copyFrom(this.world.at(j.x, j.y, 0));
          if (Math.random() < 0.4) this.world.burst(j.x - Math.sin(heading) * 40, j.y + Math.cos(heading) * 40, { count: 2, color: '#c8a27a', size: [5, 10], dist: [10, 30], ms: 400, h: 4 });
        });
      }, i * 450);
    });
    setTimeout(() => {
      if (this.destroyed) return;
      this.arriving = false;
      sh.label.style.display = '';
      const now = performance.now();
      // A short head start: no zombies for a moment, and the jeeps blink (safe).
      this.nextZombieAt = Math.max(this.nextZombieAt, now + FIRST_ZOMBIE_MS);
      for (const j of this.jeeps) j.safeUntil = now + JOIN_SAFE_MS;
      this.popText(this.jeeps[0].x, this.jeeps[0].y - 70, '🧟 Zombie Planet!', '#7dffb0', 44);
      this.shipFliesAway();
    }, DRIVE_MS + (this.jeeps.length - 1) * 450 + 100);
  }

  // The rocket lifts off again and goes.
  shipFliesAway() {
    const sh = this.ship;
    this.ship = null;
    sh.label.remove();
    sh.ring.dispose();
    const size = sh.model.scaling.clone();
    this.world.animate(1400, (t) => {
      sh.model.scaling.copyFrom(size.scale(1 + 1.6 * t * t));
      sh.model.position.copyFrom(this.world.at(sh.x, sh.y - 260 * t * t, 30 + 300 * t));
    }, () => sh.model.dispose());
  }

  // Where the game is up to, to carry on after a trip to space.
  toTrip() {
    return {
      wave: this.wave,
      points: this.points,
      weapons: this.jeeps.map((j) => j.weapon),
      ship: this.ship && { x: this.ship.x, y: this.ship.y },
    };
  }

  // The Space Rocks ship lands somewhere on the map, with a glowing ring
  // round it and a label that points to it (like the weapon box).
  placeShip(at = null) {
    let x;
    let y;
    if (at && this.walkable(at.x, at.y, 60)) {
      ({ x, y } = at);
    } else {
      for (let tries = 0; tries < 40; tries++) {
        const a = pick(this.areas);
        x = a.x + between(180, a.w - 180);
        y = a.y + between(200, a.h - 180);
        if (this.liveJeeps().every((j) => Math.hypot(j.x - x, j.y - y) > 350)
          && (!this.box || Math.hypot(this.box.x - x, this.box.y - y) > 250)) break;
      }
    }
    const model = this.world.spawn('ship', SHIP_SIZE);
    model.parent = this.root;
    model.rotation.y = Math.PI; // (nose up the screen, like in Space Rocks)
    const ring = BABYLON.MeshBuilder.CreateTorus('ship-ring', { diameter: SHIP_SIZE * 1.35, thickness: 5, tessellation: 48 }, this.world.scene);
    ring.material = glowMaterial(this.world.scene, '#7fe3ff');
    ring.parent = this.root;
    ring.position.copyFrom(this.world.at(x, y, 2));
    const label = el('div', 'box-label ship-label');
    label.textContent = '🚀 Space!';
    this.ui.append(label);
    this.ship = { x, y, model, ring, label, armed: true };
    if (!at) {
      this.world.burst(x, y, { count: 18, color: '#7fe3ff', size: [6, 14], dist: [50, 140], ms: 600, h: 30 });
      this.popText(x, y - 90, '🚀 A spaceship!', '#7fe3ff', 46);
    }
  }

  // Bob the ship, keep its label pointing at it, and take off when a jeep drives in.
  updateShip(now) {
    const sh = this.ship;
    if (!sh) return;
    sh.model.position.copyFrom(this.world.at(sh.x, sh.y, 30 + Math.sin(now / 400) * 6));
    sh.model.rotation.z = Math.sin(now / 700) * 0.08;
    sh.ring.scaling.setAll(1 + 0.05 * Math.sin(now / 250));
    const { W, H } = this.world;
    const at = this.world.toScreen(sh.x, sh.y);
    const sx = at.x;
    const sy = at.y - 95;
    const lx = Math.max(110, Math.min(W - 110, sx));
    const ly = Math.max(120, Math.min(H - 40, sy));
    sh.label.style.left = `${lx}px`;
    sh.label.style.top = `${ly}px`;
    sh.label.classList.toggle('far', lx !== sx || ly !== sy);
    const reach = JEEP_RADIUS + SHIP_REACH;
    if (!sh.armed) {
      if (this.liveJeeps().every((j) => Math.hypot(j.x - sh.x, j.y - sh.y) > reach + SHIP_AWAY)) sh.armed = true;
      return;
    }
    const j = this.liveJeeps().find((jj) => Math.hypot(jj.x - sh.x, jj.y - sh.y) < reach);
    if (j && this.onSpace) this.blastOff(j, now);
  }

  // In you get: the jeep hops in, the ship lifts off, and away to space!
  blastOff(j, now) {
    if (this.leaving) return;
    this.leaving = true;
    const sh = this.ship;
    const trip = this.toTrip();
    for (const jj of this.jeeps) {
      jj.model.setEnabled(false);
      if (jj.walker) jj.walker.model.setEnabled(false);
      if (jj.hen.model) jj.hen.model.setEnabled(false);
    }
    this.world.burst(j.x, j.y, { count: 12, color: '#7fe3ff', size: [6, 12], dist: [30, 80], ms: 400 });
    this.popText(sh.x, sh.y - 90, '🚀 3, 2, 1... Blast off!', '#ffd84d', 46);
    sh.label.remove();
    const size = sh.model.scaling.clone();
    this.world.animate(1400, (t) => {
      // Up it goes: bigger (closer to the camera), with a trail of smoke.
      sh.model.scaling.copyFrom(size.scale(1 + 1.6 * t * t));
      sh.model.position.copyFrom(this.world.at(sh.x, sh.y - 260 * t * t, 30 + 300 * t));
      if (Math.random() < 0.5) this.world.burst(sh.x, sh.y - 260 * t * t + 50, { count: 2, color: Math.random() < 0.5 ? '#ffb347' : '#fff2c4', size: [6, 14], dist: [10, 40], ms: 450, h: 20 });
    }, () => {
      if (!this.destroyed) this.onSpace(trip);
    });
    void now;
  }

  destroy() {
    this.destroyed = true;
    this.stopFrames();
    this.stopTouch();
    if (this.stopWii) this.stopWii();
    this.music.stop();
    this.song.stop();
    clearTimeout(this.timer);
    [this.sun.intensity, this.sky.intensity] = this.oldLight;
    this.root.dispose(false, false);
    if (!this.roadScenery) this.disposeFieldMaterials();
    this.world.originX = 0;
    this.world.cameraX = 0;
    this.world.cameraY = 0;
    this.world.setTilt(0);
    this.ui.innerHTML = '';
  }

  disposeFieldMaterials() {
    for (const m of Object.values(this.mats)) m.dispose();
    for (const a of this.areas) {
      a.dirtMat.dispose(false, true);
      a.grassMat.dispose(false, true);
      a.shadeMat.dispose(false, true);
      a.tracks.material.dispose(true, true);
    }
    this.grassTexture.dispose();
    this.sandTexture.dispose();
    for (const m of this.treeMats) m.dispose();
  }

  // ---------- Jeeps ----------

  makeJeep(x, y, paint) {
    const j = {
      x, y,
      heading: 0,          // which way it points (0 = up the screen)
      speed: 0,
      finger: null,        // where its driver's finger is on the screen (null = not touching)
      pointerId: null,     // which finger is driving it
      turretAim: 0,        // which way its gun points on screen
      lastShot: 0,
      weapon: 'gun',       // see WEAPONS
      out: false,          // caught by a zombie
      safeUntil: 0,
      boost: { speed: 0, rapid: 0, shield: 0, dozer: 0, mines: 0 }, // when each power-up runs out
      model: scaled(makeJeep(this, paint, { gunner: true }), JEEP_SCALE),
      hen: { state: 'gun', x: 0, y: 0, heading: 0, step: 0, model: null }, // the chicken gunner (see updateHen)
      paint, color: PLAYER_COLORS[paint === 'orange' ? 1 : 0],
      park: null,          // on foot: where the jeep's parked ({ x, y }); x, y is then the person
      walker: null,        // the person (made the first time they get out)
    };
    j.model.setDriver(j.color);
    j.hp = JEEP_HEALTH;
    j.hitSafeUntil = 0;
    this.makeHealthBar(j);
    return j;
  }

  // ---------- Jeep health ❤️ ----------

  // Health bars (a jeep's, or a turret trailer's): just under it, faint,
  // lighting up for a moment when it gets hit.
  makeHealthBar(thing, bars = JEEP_HEALTH) {
    const bar = el('div', 'jeep-hp');
    for (let i = 0; i < bars; i++) bar.append(el('div'));
    bar.style.display = 'none';
    this.ui.append(bar);
    thing.hpBar = bar;
    thing.hpFlash = 0;
  }

  drawHealthBar(thing, x, y, now, hidden = false) {
    const bar = thing.hpBar;
    if (hidden) {
      bar.style.display = 'none';
      return;
    }
    const at = this.world.toScreen(x, y + 52);
    bar.style.display = '';
    bar.style.left = `${at.x}px`;
    bar.style.top = `${at.y}px`;
    bar.classList.toggle('hit', now < thing.hpFlash);
    if (bar.hp !== thing.hp) {
      bar.hp = thing.hp;
      bar.classList.toggle('low', thing.hp <= 3);
      [...bar.children].forEach((c, i) => c.classList.toggle('gone', i >= thing.hp));
    }
  }

  // A zombie hit jeep j (driving it into one, or smashing it while it's
  // parked in the way): one bar gone. None left: wrecked!
  hurtJeep(j, z, now, { knock = true } = {}) {
    j.hp -= 1;
    j.hpFlash = now + HP_SHOW_MS;
    j.hitSafeUntil = now + JEEP_HIT_SAFE_MS;
    const o = j.park || j;
    if (knock) {
      const dx = z.x - o.x;
      const dy = z.y - o.y;
      const d = Math.hypot(dx, dy) || 1;
      this.moveBy(z, z.r, dx / d * JEEP_HIT_KNOCK, dy / d * JEEP_HIT_KNOCK);
    }
    this.world.burst((o.x + z.x) / 2, (o.y + z.y) / 2, { count: 10, color: '#d6c3a0', size: [5, 10], dist: [25, 70], ms: 350, h: 25 });
    this.world.shake(140, 5);
    wii.rumble(wii.list()[this.jeeps.indexOf(j)], 120);
    if (j.hp > 0) return;
    // Wrecked.
    this.world.burst(o.x, o.y, { count: 22, color: '#ff8a1f', size: [8, 18], dist: [40, 150], ms: 650, h: 30 });
    this.popText(o.x, o.y - 70, '💥 Jeep wrecked!', '#ff8a1f', 40);
    this.playerOut(j, z, now);
  }

  // ---------- The chicken gunner 🐔 ----------

  // Every frame: the chicken on jeep j's gun - sitting on it, hopping out,
  // following you about on foot, running back, hopping back on.
  updateHen(j, s, now) {
    const H = j.hen;
    const seat = j.model.hen;
    const o = j.park || j;
    if (!H.model) {
      H.model = scaled(makeHen(this.world.scene), JEEP_SCALE * 0.85);
      H.model.parent = this.root;
      H.model.setEnabled(false);
    }
    const far = j.park && Math.hypot(j.x - j.park.x, j.y - j.park.y) > HEN_LEAVE;
    const hop = (from, to, t) => {
      const p = BABYLON.Vector3.Lerp(from, to, Math.min(1, t));
      p.y += Math.sin(Math.PI * Math.min(1, t)) * 40;
      H.model.position.copyFrom(p);
    };
    if (H.state === 'gun') {
      if (!far) return;
      // Off it hops, down beside the jeep on your side.
      const d = Math.hypot(j.x - o.x, j.y - o.y) || 1;
      H.x = o.x + (j.x - o.x) / d * 55;
      H.y = o.y + (j.y - o.y) / d * 55;
      Object.assign(H, { state: 'out', t0: now, from: j.model.henWorld(), heading: Math.atan2(j.x - o.x, -(j.y - o.y)) });
      seat.setEnabled(false);
      H.model.setEnabled(true);
      H.model.rotation.y = H.heading;
      this.popText(H.x, H.y - 50, '🐔 Bawk!', '#ffffff', 28);
    }
    if (H.state === 'out') {
      const t = (now - H.t0) / HEN_HOP_MS;
      hop(H.from, this.world.at(H.x, H.y, 0), t);
      if (t >= 1) H.state = 'follow';
      return;
    }
    if (H.state === 'in') {
      const t = (now - H.t0) / HEN_HOP_MS;
      hop(H.from, j.model.henWorld(), t);
      if (t < 1) return;
      H.state = 'gun';
      H.model.setEnabled(false);
      seat.setEnabled(true);
      return;
    }
    // On the ground: after you (a little way behind), or back to the jeep
    // once you're in it again.
    if (H.state === 'follow' && !j.park) H.state = 'back';
    if (H.state === 'back' && far) H.state = 'follow';
    let tx;
    let ty;
    if (H.state === 'follow') {
      const wh = j.walker.heading;
      tx = j.x - Math.sin(wh) * HEN_FOLLOW;
      ty = j.y + Math.cos(wh) * HEN_FOLLOW;
    } else {
      tx = o.x;
      ty = o.y;
    }
    const dx = tx - H.x;
    const dy = ty - H.y;
    const dist = Math.hypot(dx, dy);
    if (H.state === 'back' && dist < 50) {
      Object.assign(H, { state: 'in', t0: now, from: H.model.position.clone() });
      return;
    }
    const moving = dist > 10;
    if (moving) {
      const sp = Math.min(HEN_SPEED, dist * 4);
      H.heading = Math.atan2(dx, -dy);
      this.moveBy(H, 10, dx / dist * sp * s, dy / dist * sp * s);
      H.step += s * 18;
    }
    H.model.position.copyFrom(this.world.at(H.x, H.y, moving ? Math.abs(Math.sin(H.step)) * 6 : 0));
    H.model.rotation.y = H.heading;
  }

  // The chicken's straight back on the gun (a new jeep, or one that's just been put back).
  henBackOnGun(j) {
    j.hen.state = 'gun';
    if (j.hen.model) j.hen.model.setEnabled(false);
    j.model.hen.setEnabled(true);
  }

  // ---------- On foot 🚶 ----------

  // Out of the jeep: you hop out beside it (the driver's side if there's room).
  getOut(j) {
    if (j.park || j.out || this.over) return;
    const f = { x: Math.sin(j.heading), y: -Math.cos(j.heading) }; // forward
    const r = { x: -f.y, y: f.x };                                   // to its right
    const spots = [[r, -62], [r, 62], [f, -90], [f, 90]].map(([v, k]) => ({ x: j.x + v.x * k, y: j.y + v.y * k }));
    const spot = spots.find((p) => this.walkable(p.x, p.y, WALKER_RADIUS)) || spots[0];
    if (!j.walker) {
      const model = scaled(makePerson(this.world.scene, j.color), WALKER_SCALE);
      model.parent = this.root;
      j.walker = { model, heading: 0, h: 0, vh: 0, fuel: 1, jet: false, step: 0 };
    }
    const w = j.walker;
    Object.assign(w, { heading: j.heading, h: 0, vh: 0, jet: false, goIn: false, armed: false });
    w.model.setEnabled(true);
    j.park = { x: j.x, y: j.y };
    j.x = spot.x;
    j.y = spot.y;
    j.speed = 0;
    j.lastWheels = null;
    j.model.setDriver(null);
    this.placeWalker(j, 0);
    this.world.burst(j.x, j.y, { count: 6, color: '#ffffff', size: [4, 8], dist: [15, 40], ms: 300, h: 10 });
    this.popText(j.x, j.y - 60, '🚶 Out you get!', j.color, 32);
  }

  // Back in the jeep.
  getIn(j) {
    if (!j.park || j.out) return;
    for (const t of this.trailers) if (t.jeep === j && t.byHand) this.unhitch(t, performance.now()); // (let go of a trailer you're dragging)
    j.x = j.park.x;
    j.y = j.park.y;
    j.park = null;
    j.walker.model.setEnabled(false);
    j.walker.jet = false;
    j.model.setDriver(j.color);
    this.popText(j.x, j.y - 60, '🚙 In!', j.color, 32);
  }

  // The Get out / Get in button (and tapping the jeep, and Wii button 1).
  toggleJeep(j) {
    if (j.park) {
      j.walker.goIn = true; // (walks over to it, and gets in)
      if (Math.hypot(j.x - j.park.x, j.y - j.park.y) < GET_IN_REACH * 1.6) this.getIn(j);
    } else {
      this.getOut(j);
    }
  }

  // Every frame on foot: walk (or fly) toward the finger, the D-pad, or the jeep.
  walk(j, s, now, coop = null) {
    const w = j.walker;
    const remote = wii.list()[this.jeeps.indexOf(j)];
    w.jet = !!w.jetBtn || !!w.mouseJet || w.twoFinger != null || !!(remote && remote.held.two); // (Wii button 2, or the right mouse button: the jetpack)
    const pad = coop ? j.pad : remote && wii.dpad(remote);
    let dx = 0;
    let dy = 0;
    if (pad) {
      dx = pad.x * 100;
      dy = pad.y * 100;
      w.goIn = false;
    } else if (j.finger) {
      const f = this.world.toBoard(j.finger.x, j.finger.y);
      dx = f.x - j.x;
      dy = f.y - j.y;
      w.goIn = false;
    } else if (w.goIn) {
      dx = j.park.x - j.x;
      dy = j.park.y - j.y;
    }
    // The jetpack: up while it's held (and there's fuel), down when it's not.
    if (w.jet && w.fuel > 0) {
      w.vh = JET_UP;
      w.fuel = Math.max(0, w.fuel - s / JET_FUEL_SECS);
    } else {
      w.vh = -JET_FALL;
    }
    w.h = Math.max(0, Math.min(JET_TOP, w.h + w.vh * s));
    if (w.h === 0) w.fuel = Math.min(1, w.fuel + JET_REFILL * s);
    const dist = Math.hypot(dx, dy);
    const moving = dist > 6;
    if (moving) {
      const speed = Math.min((w.h > 0 ? JET_SPEED : WALK_SPEED) * (this.hasBoost(j, 'speed', now) ? SPEED_BOOST : 1), dist * 5);
      w.heading = Math.atan2(dx, -dy);
      const other = this.liveJeeps().find((o) => o !== j);
      const R = this.world.reach;
      const reachX = 2 * R.halfBottom - 2 * JEEP_RADIUS - 20;
      const reachY = R.up + R.down - 2 * JEEP_RADIUS - 20;
      this.moveBy(j, WALKER_RADIUS, dx / dist * speed * s, dy / dist * speed * s,
        (x, y) => this.walkable(x, y, WALKER_RADIUS)
          && (coop ? coop.canMove(j, x, y)
            : !other || (Math.abs(x - other.x) <= reachX && Math.abs(y - other.y) <= reachY)));
      w.step += s * (w.h > 0 ? 4 : 12);
    }
    w.moving = moving;
    // Their gun shoots the closest zombie in front of them by itself (with the
    // jeep's weapon) - they swing their arm to aim, but only so far round.
    if (!w.gunner) w.gunner = { turretAim: w.heading, lastShot: 0, model: { turret: w.model.turret }, barrel: WALKER_BARREL, arc: WALKER_GUN_ARC };
    Object.assign(w.gunner, { x: j.x, y: j.y, heading: w.heading, boost: j.boost });
    this.aimTurret(w.gunner, now, s, WEAPONS[j.weapon]);
    // Back to the jeep: walk into it (once you've been away from it), or tap it.
    const d = Math.hypot(j.x - j.park.x, j.y - j.park.y);
    if (d > GET_IN_REACH + 30) w.armed = true;
    if (w.h < 10 && ((w.armed && d < GET_IN_REACH * 0.8) || (w.goIn && d < GET_IN_REACH))) {
      if (!coop || !coop.gunner) {
        if (coop) coop.enter(j);
        else this.getIn(j);
        return;
      }
    }
    this.placeWalker(j, now);
  }

  // Put the person's model where they are: legs and arms swinging as they
  // walk, legs dangling and the flame on while they fly.
  placeWalker(j, now) {
    const w = j.walker;
    const m = w.model;
    m.position.copyFrom(this.world.at(j.x, j.y, w.h));
    m.rotation.y = w.heading;
    const swing = w.moving && w.h === 0 ? Math.sin(w.step) * 0.7 : 0;
    m.legs[0].rotation.x = swing + (w.h > 0 ? 0.25 : 0);
    m.legs[1].rotation.x = -swing + (w.h > 0 ? 0.1 : 0);
    m.arms[0].rotation.x = -swing;
    // The right arm holds the gun out, pointing where it's aiming.
    const aim = m.turret.rotation.y;
    m.arms[1].rotation.set(-Math.PI / 2 + 0.1, aim, 0);
    m.turret.position.set(9 + Math.sin(aim) * 17, 42, Math.cos(aim) * 17);
    const flying = w.h > 0 && w.vh > 0;
    m.flame.setEnabled(flying);
    if (flying) m.flame.scaling.y = 0.8 + Math.random() * 0.5;
    if (flying && Math.random() < 0.4) this.world.burst(j.x, j.y, { count: 1, color: Math.random() < 0.5 ? '#ffb347' : '#fff2c4', size: [4, 8], dist: [5, 20], ms: 300, h: Math.max(0, w.h - 10) });
    setVisibility(m, now < j.safeUntil && Math.floor(now / 125) % 2 ? 0.35 : 1);
  }

  // The Get out / Get in button and the Jetpack button (hold it), at the
  // bottom of the screen: player 1 on the left, player 2 on the right.
  makeFootButtons(j, i) {
    const { W, H } = this.world;
    const x = i ? W - 105 : 105;
    const color = i ? '#d9822b' : '#3b8fd9';
    j.doorBtn = button(this.ui, x, H - 52, '🚶 Get out', () => this.toggleJeep(j), { width: 180, height: 64, fontSize: 26, color });
    const jet = el('div', 'btn tap jet-btn');
    jet.textContent = '🚀 Jetpack';
    Object.assign(jet.style, { left: `${x}px`, top: `${H - 132}px`, width: '180px', height: '64px', fontSize: '26px', display: 'none' });
    const hold = (on) => (e) => {
      e.stopPropagation();
      if (j.walker) j.walker.jetBtn = on;
    };
    jet.addEventListener('pointerdown', hold(true));
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) jet.addEventListener(ev, hold(false));
    this.ui.append(jet);
    j.jetBtn = jet;
  }

  // Every frame: the buttons say what they'd do (and the jetpack shows its fuel).
  drawFootButtons(j) {
    if (!j.doorBtn) return;
    const label = j.park ? '🚙 Get in' : '🚶 Get out';
    if (j.doorBtn.textContent !== label) j.doorBtn.textContent = label;
    const door = j.out ? 'none' : '';
    if (j.doorBtn.style.display !== door) j.doorBtn.style.display = door;
    const show = j.park && !j.out ? '' : 'none';
    if (j.jetBtn.style.display !== show) j.jetBtn.style.display = show;
    if (j.park) {
      const fuel = Math.round(j.walker.fuel * 20) * 5;
      if (j.jetBtn.fuel !== fuel) {
        j.jetBtn.fuel = fuel;
        j.jetBtn.style.background = `linear-gradient(to right, #ff8a1f ${fuel}%, #6a5a4a ${fuel}%)`;
      }
    }
  }

  // No Wii Remote got picked: say what to try (shown for a few seconds).
  wiiHelp() {
    if (this.wiiNote) this.wiiNote.remove();
    const n = el('div');
    n.innerHTML = 'No Wii Remote found.<br>Open the game in <b>Chrome</b> or <b>Edge</b>,<br>close Dolphin, then press 🎮 again.';
    Object.assign(n.style, {
      position: 'absolute', right: '16px', top: '140px', padding: '12px 16px', maxWidth: '320px',
      background: 'rgba(0,0,0,0.75)', color: '#fff', borderRadius: '14px', fontSize: '20px', lineHeight: '1.35',
      pointerEvents: 'none', zIndex: 5,
    });
    this.ui.append(n);
    this.wiiNote = n;
    setTimeout(() => n.remove(), 6000);
  }

  hasBoost(j, kind, now) {
    return now < j.boost[kind];
  }

  // Player 2 joins: an orange jeep appears, away from the zombies,
  // and can't be caught for a moment while they get ready.
  joinSecondJeep() {
    if (this.jeeps.length > 1 || this.over) return;
    const safest = this.safeSpot();
    const jeep = this.makeJeep(safest.x, safest.y, 'orange');
    jeep.safeUntil = performance.now() + JOIN_SAFE_MS;
    this.fitParts(jeep);
    this.jeeps.push(jeep);
    this.makeFootButtons(jeep, 1);
    this.joinButton.remove();
    this.world.burst(jeep.x, jeep.y, { count: 10, color: '#ffb347', size: [6, 12], dist: [40, 90], ms: 450 });
  }

  // Co-op (screens.js): a friend from the other device lands here and drives
  // the orange jeep, or flies off again (the jeep goes with them).
  friendJoins() {
    this.joinSecondJeep();
  }

  friendLeaves() {
    const j = this.jeeps[1];
    if (!j) return;
    j.out = true;
    this.stopSteering(j);
    j.model.setEnabled(false);
    if (j.walker) j.walker.model.setEnabled(false);
    if (j.hen.model) j.hen.model.setEnabled(false);
    for (const t of this.trailers) if (t.jeep === j) this.unhitch(t, performance.now());
    j.doorBtn?.remove();
    j.jetBtn?.remove();
    this.jeeps.splice(1, 1);
  }

  // The spot on the screen furthest from any zombie (for a jeep to appear).
  safeSpot() {
    const { W, H } = this.world;
    const spots = [[W / 2, H * 0.8], [W / 2, H * 0.2], [W * 0.25, H / 2], [W * 0.75, H / 2]]
      .map(([x, y]) => this.world.toBoard(x, y))
      .map((p) => [p.x, p.y])
      .filter(([x, y]) => this.walkable(x, y, JEEP_RADIUS + 10)); // (not in the trees)
    // (Not on top of a jeep that's already there.)
    const free = spots.filter(([x, y]) => this.liveJeeps().every((j) => Math.hypot(j.x - x, j.y - y) > 200));
    const choices = free.length ? free : spots;
    if (!choices.length) return this.spotInView(JEEP_RADIUS + 20);
    const safest = choices.reduce((best, spot) =>
      (this.closestZombieDistance(spot) > this.closestZombieDistance(best) ? spot : best));
    return { x: safest[0], y: safest[1] };
  }

  closestZombieDistance([x, y]) {
    let best = Infinity;
    for (const z of [...this.zombies, ...this.diggers]) best = Math.min(best, Math.hypot(z.x - x, z.y - y));
    return best;
  }

  liveJeeps() {
    return this.jeeps.filter((j) => !j.out);
  }

  // The closest jeep that's still going (or null).
  closestJeep(x, y, targets = this.liveJeeps()) {
    let best = null;
    let bestD = Infinity;
    for (const j of targets) {
      const d = Math.hypot(j.x - x, j.y - y);
      if (d < bestD) { bestD = d; best = j; }
    }
    return best;
  }

  // ---------- Touch: hold to drive, let go to stop ----------

  stopSteering(j) {
    j.pointerId = null;
    j.finger = null;
  }

  // Each new finger takes the closest jeep that nobody is driving yet.
  setUpTouch() {
    const { W, H } = this.world;
    const stage = document.getElementById('stage');
    const toScreen = (e) => {
      const r = stage.getBoundingClientRect();
      // Where on the SCREEN. The view moves, so each frame the jeep heads for
      // whatever bit of the field is under the finger right then.
      return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
    };
    const presses = {}; // (to tell a quick tap from holding to drive)
    // On a computer: hold the right mouse button for the jetpack (of whoever's
    // on foot - the one that mouse is walking, if it's walking one).
    // In the jeep, the right button jumps you out (hold it again for the jetpack).
    let rightWas = false;
    let rightJumped = false; // (this press jumped someone out: no jetpack till it's let go)
    const mouseJet = (e) => {
      if (e.pointerType !== 'mouse') return;
      const right = !!(e.buttons & 2);
      if (right && !rightWas && !this.over) {
        const mine = this.jeeps.find((jj) => !jj.out && jj.pointerId === e.pointerId);
        const anyOnFoot = this.jeeps.some((jj) => jj.park && !jj.out);
        const driver = mine && !mine.park ? mine : !anyOnFoot && this.liveJeeps().find((jj) => !jj.park);
        if (driver) {
          this.getOut(driver);
          rightJumped = true;
        }
      }
      if (!right) rightJumped = false;
      rightWas = right;
      for (const jj of this.jeeps) if (jj.walker) jj.walker.mouseJet = false;
      if (!right || rightJumped) return;
      const onFoot = (jj) => jj.park && !jj.out;
      const j = this.jeeps.find((jj) => onFoot(jj) && jj.pointerId === e.pointerId) || this.jeeps.find(onFoot);
      if (j) j.walker.mouseJet = true;
    };
    const noMenu = (e) => e.preventDefault();
    const down = (e) => {
      mouseJet(e);
      if (e.button === 2) return; // (the right button is just for jumping out and the jetpack)
      const p = toScreen(e);
      const q = this.world.toBoard(p.x, p.y); // that spot on the field
      presses[e.pointerId] = { t: performance.now(), p, q };
      // A tap on a hitched (or dragged) trailer lets it go (that finger doesn't drive).
      if (!this.over && this.tapTrailer(q.x, q.y)) {
        delete presses[e.pointerId];
        return;
      }
      // (A friend from the other device: their touches only drive their jeep, yours only yours.)
      const slot = window.coopSlot?.(e);
      const theirs = (j) => slot == null || j === this.jeeps[slot];
      const free = this.liveJeeps().filter((j) => j.pointerId === null && theirs(j));
      // A second finger while one is walking you about: the jetpack, while it's down.
      // (With two jeeps, it drives the other jeep instead, if that one's free.)
      const walking = this.jeeps.find((j) => theirs(j) && j.park && !j.out && j.walker && j.pointerId !== null && j.walker.twoFinger == null);
      if (walking && e.pointerType !== 'mouse' && !free.length) {
        delete presses[e.pointerId];
        walking.walker.twoFinger = e.pointerId;
        return;
      }
      if (!free.length) return;
      free.sort((a, b) => Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(b.x - q.x, b.y - q.y));
      free[0].pointerId = e.pointerId;
      free[0].finger = p;
    };
    const move = (e) => {
      mouseJet(e);
      const j = this.jeeps.find((jj) => jj.pointerId === e.pointerId);
      if (j) j.finger = toScreen(e);
    };
    const up = (e) => {
      mouseJet(e);
      for (const jj of this.jeeps) if (jj.walker?.twoFinger === e.pointerId) jj.walker.twoFinger = null;
      if (e.button === 2 && !presses[e.pointerId]) return;
      const j = this.jeeps.find((jj) => jj.pointerId === e.pointerId);
      if (j) this.stopSteering(j);
      // A quick tap on a jeep: get out of it (or, on foot, go and get back in).
      const press = presses[e.pointerId];
      delete presses[e.pointerId];
      if (!press || this.over || performance.now() - press.t > TAP_MS) return;
      const p = toScreen(e);
      if (Math.hypot(p.x - press.p.x, p.y - press.p.y) > 30) return;
      const { q } = press;
      const tapped = this.liveJeeps().find((jj) => {
        const o = jj.park || jj;
        return Math.hypot(o.x - q.x, o.y - q.y) < (jj.park ? GET_IN_REACH : JEEP_RADIUS * JEEP_SCALE + 15);
      });
      if (tapped) this.toggleJeep(tapped);
    };
    stage.addEventListener('pointerdown', down);
    stage.addEventListener('contextmenu', noMenu);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    this.stopTouch = () => {
      stage.removeEventListener('pointerdown', down);
      stage.removeEventListener('contextmenu', noMenu);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }

  // ---------- Every frame ----------

  update(now, dt) {
    if (this.roadExit) {
      this.driveOutToRoad(dt / 1000);
      return;
    }
    if (this.over || this.leaving || this.arriving) return;
    this.lastDt = dt;
    const s = dt / 1000;
    for (const a of this.areas) a.tracks.update(now);
    // Music down while the wave track plays, back up after.
    const quiet = now < this.quietUntil;
    if (quiet !== this.songQuiet) {
      this.songQuiet = quiet;
      this.song.volume(quiet ? MUSIC_QUIET : MUSIC_VOLUME, quiet ? 0.4 : 1.5);
    }
    // How a wave goes:
    //   'fight' - 30 seconds of zombies.
    //   'boss'  - time's up: a big boss zombie digs out. Zombies keep coming.
    //             The wave doesn't end until the boss is knocked out.
    //   'break' - boss down: the wave track plays (no new zombies), then
    //             the next wave starts.
    const msLeft = WAVE_MS - (now - this.waveStarted);
    if (this.phase === 'fight' && !this.bigsSent && this.wave >= BIG_FROM_WAVE && msLeft <= WAVE_MS / 2) {
      this.bigsSent = true; // halfway through the wave: three big zombies
      for (let i = 0; i < BIG_COUNT; i++) this.spawnZombie(now, 'big');
    }
    if (this.phase === 'fight' && msLeft <= 0) {
      this.phase = 'boss';
      this.spawnZombie(now, 'boss');
    } else if (this.phase === 'break' && now >= this.breakEnds) {
      this.phase = 'fight';
      this.wave += 1;
      this.waveStarted = now;
      this.bigsSent = false;
      this.showWaveBanner();
      this.openPaths();
      if (this.wave === BOX_WAVE) this.placeBox(now);
      if (this.wave >= SHIP_WAVE && !this.ship) this.placeShip(); // (it lands again every wave from 9)
      if (this.wave >= ROAD_WAVE) this.openRoad(now);
    }

    // A second Wii Remote pressing any button brings in Jeep 2.
    const remotes = wii.list();
    if (!this.coop && remotes[1] && this.jeeps.length < 2 && wii.anyButton(remotes[1])) this.joinSecondJeep();

    if (this.coop) this.coop.update(s, now);
    else for (const j of this.jeeps) {
      this.drawFootButtons(j);
      if (j.out) continue;
      // Wii Remote button 1: get out / get in.
      const remote = wii.list()[this.jeeps.indexOf(j)];
      const one = !!(remote && remote.held.one);
      if (one && !j.oneHeld) this.toggleJeep(j);
      j.oneHeld = one;
      if (j.park) this.walk(j, s, now);
      else this.driveJeep(j, s, now);
      this.updateHen(j, s, now);
      if (j.hen.state === 'gun') this.aimTurret(j, now, s); // (no chicken on the gun: it doesn't shoot)
      // Blink while safe after joining.
      setVisibility(j.model, !j.park && now < j.safeUntil && Math.floor(now / 125) % 2 ? 0.35 : 1);
      j.model.shield.setEnabled(this.hasBoost(j, 'shield', now));
      j.model.blade.setEnabled(this.hasBoost(j, 'dozer', now));
    }
    this.followCamera(s);
    for (const j of this.jeeps) this.drawHealthBar(j, (j.park || j).x, (j.park || j).y, now, j.out);
    this.moveShots(s, now);
    this.updatePotions(now);
    this.updateBox(now);
    this.updateMines(now);
    this.updateMonkeys(now);
    this.updateTrailers(now, s);
    this.updateGarage(now);
    this.updateRoad(now);
    this.updateShip(now);

    // New zombies (quicker each wave), but none while the wave track plays.
    if (now >= this.nextZombieAt && now >= this.quietUntil) {
      this.spawnZombie(now);
      const every = Math.max(SPAWN_FASTEST_MS, SPAWN_EVERY_MS * Math.pow(SPAWN_QUICKER, this.wave - 1));
      this.nextZombieAt = now + every;
    }
    this.updateDiggers(now);

    // Move zombies: each one turns toward the closest jeep and shuffles after it
    // (or the closest drum monkey, while one is out: they can't resist it).
    for (const z of this.zombies) {
      // (A turret trailer close by - closer than you - they go after that.)
      const you = this.closestJeep(z.x, z.y, this.coop?.subjects());
      const tr = this.closestTrailer(z.x, z.y, you ? Math.min(TRAILER_AGGRO, Math.hypot(you.x - z.x, you.y - z.y)) : TRAILER_AGGRO);
      const j = this.closestMonkey(z.x, z.y) || tr || you;
      z.atTrailer = tr && Math.hypot(tr.x - z.x, tr.y - z.y) < TRAILER_REACH + z.r ? tr : null;
      if (z.atTrailer) this.hitTrailer(z.atTrailer, z, now);
      if (j) {
        const want = Math.atan2(j.x - z.x, -(j.y - z.y)); // direction to the jeep
        let diff = want - z.heading;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff)); // shortest way round
        z.heading += Math.max(-z.turn * s, Math.min(z.turn * s, diff));
      }
      // Fast zombies keep getting faster as the waves go up.
      if (z.kind === 'fast') z.speed = fastSpeed(this.wave);
      // Stop flashing after being hit.
      if (z.flashUntil && now > z.flashUntil) {
        z.flashUntil = 0;
        setVisibility(z.model, 1);
      }
      // (Zombies come through the paths too, not through the trees - and round parked jeeps.)
      // One that's hitting a trailer stands there and smashes it.
      if (!z.atTrailer) this.walkZombie(z, s, now);
    }
    this.spreadZombies();
    for (const z of this.zombies) {
      z.step += s * (2 + z.speed / 12); // quicker zombies take quicker steps
      z.model.rotation.y = z.heading;
      placeZombie(this, z);
      // Bulldozer: any zombie the jeep runs into is flattened (big ones and the boss are too big).
      const dozer = z.kind !== 'boss' && z.kind !== 'big' && this.liveJeeps().find((j) => !j.park && this.hasBoost(j, 'dozer', now)
        && Math.hypot(z.x - j.x, z.y - j.y) < (JEEP_RADIUS + z.r) * 1.05);
      if (dozer) {
        this.world.burst(z.x, z.y, { count: 8, color: '#ffb347', size: [6, 12], dist: [30, 80], ms: 350 });
        this.world.shake(120, 4);
        this.hurtZombie(z, z.hits, 0, 0, now);
        continue;
      }
      this.coop?.touchZombie(z, now);
      for (const j of this.liveJeeps()) {
        if (now < j.safeUntil || this.hasBoost(j, 'shield', now)) continue;
        if (j.park && j.walker.h > JET_SAFE && JET_OVER.includes(z.kind)) continue; // (flying over it on the jetpack)
        const small = JET_OVER.includes(z.kind);
        // (A big one the jeep's pushing against counts as touching from a little further off.)
        const reach = ((j.park ? WALKER_RADIUS : JEEP_RADIUS) + z.r) * (j.park || small ? 0.85 : 0.95);
        const near = Math.hypot(z.x - j.x, z.y - j.y) < reach;
        if (!j.park && !small && near && now < j.hitSafeUntil) { this.ram(j, z, now); continue; } // (still pushing into it)
        if (!j.park && now < j.hitSafeUntil && !small) continue; // (the jeep was just hit - but it still runs over small ones)
        if (near) {
          this.crash(j, z, now);
          if (this.over) return;
          if (z.knockedOut) break; // (run over)
        }
      }
    }

    let text = `Wave ${this.wave} · ${Math.max(0, Math.ceil(msLeft / 1000))}`;
    if (this.phase === 'boss') text = `Wave ${this.wave} · BOSS!`;
    if (this.phase === 'break') text = `Wave ${this.wave} ✓`;
    if (this.clock.textContent !== text) this.clock.textContent = text;
    this.drawBossBar();
  }

  // The boss's health bar under the wave counter (only while a boss is out).
  drawBossBar() {
    const boss = this.zombies.find((z) => z.kind === 'boss');
    this.bossBar.style.display = boss ? '' : 'none';
    if (boss) this.bossBar.firstChild.style.width = `${Math.round(100 * boss.hits / boss.maxHits)}%`;
  }

  // The boss is down: cheer, play the wave track, then the next wave.
  bossDefeated(boss, now) {
    this.world.burst(boss.x, boss.y, { count: 24, color: '#7bd44a', size: [10, 24], dist: [60, 200], ms: 800 });
    this.world.burst(boss.x, boss.y, { count: 12, color: '#ffd84d', size: [8, 16], dist: [40, 140], ms: 650 });
    this.world.shake(400, 14);
    this.popText(boss.x, boss.y - 40, 'Boss down!', '#ffd84d');
    // A jeep that got caught comes back: its partner made it through the wave.
    this.bringBackJeeps(now);
    this.phase = 'break';
    const trackMs = sound.duration('wave') * 1000;
    this.breakEnds = now + trackMs;
    this.quietUntil = now + trackMs;
    this.music.stop();
    this.music = sound.play('wave');
  }

  // Every caught jeep comes back (somewhere safe on screen, blinking for a moment).
  bringBackJeeps(now) {
    for (const j of this.jeeps) {
      if (!j.out) continue;
      const spot = this.safeSpot();
      this.stopSteering(j);
      if (j.park) { // (caught on foot: back in the jeep)
        j.park = null;
        j.walker.model.setEnabled(false);
        j.model.setDriver(j.color);
      }
      j.hp = JEEP_HEALTH; // (a good-as-new jeep)
      this.henBackOnGun(j);
      Object.assign(j, {
        x: spot.x, y: spot.y, out: false, speed: 0,
        lastWheels: null, safeUntil: now + JOIN_SAFE_MS, boost: { speed: 0, rapid: 0, shield: 0, dozer: 0, mines: 0 },
      });
      j.model.setEnabled(true);
      j.model.position.copyFrom(this.world.at(j.x, j.y, 0));
      this.world.burst(j.x, j.y, { count: 12, color: '#ffd84d', size: [6, 12], dist: [40, 100], ms: 500 });
      this.popText(j.x, j.y - 50, 'Back!', '#ffd84d');
    }
  }

  // Big "Wave 2!" across the middle when a new wave starts.
  showWaveBanner() {
    const { W, H } = this.world;
    const banner = el('div', 'wave-banner');
    banner.textContent = `Wave ${this.wave}!`;
    banner.style.left = `${W / 2}px`;
    banner.style.top = `${H / 2}px`;
    this.ui.append(banner);
    setTimeout(() => banner.remove(), 1800);
  }

  // A little word that floats up from (x, y), e.g. "Speed!".
  popText(x, y, text, color, size = 40) {
    const t = el('div', 'plus');
    t.textContent = text;
    const at = this.world.toScreen(x, y);
    Object.assign(t.style, { left: `${at.x}px`, top: `${at.y}px`, color, fontSize: `${size}px` });
    t.style.setProperty('--rise', '-70px');
    this.ui.append(t);
    setTimeout(() => t.remove(), 900);
  }

  driveJeep(j, s, now, controls) {
    const { W, H } = this.world;
    // Its Wii Remote (jeep 1 = remote 1, jeep 2 = remote 2), held sideways:
    // the jeep turns to face the way the D-pad points and drives; let go and it stops.
    const remote = wii.list()[this.jeeps.indexOf(j)];
    const pad = controls === undefined ? remote && wii.dpad(remote) : controls;
    if (pad) {
      const want = Math.atan2(pad.x, -pad.y);
      let diff = want - j.heading;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff)); // shortest way round
      j.heading += Math.max(-JEEP_TURN * s, Math.min(JEEP_TURN * s, diff));
      const top = JEEP_TOP_SPEED * (this.hasBoost(j, 'speed', now) ? SPEED_BOOST : 1) * (j.turbo ? TURBO : 1);
      j.speed += Math.max(-JEEP_BRAKE * s, Math.min(900 * s, top - j.speed));
    } else if (j.finger) {
      const f = this.world.toBoard(j.finger.x, j.finger.y); // (finger is on the screen; the view moves)
      const dx = f.x - j.x;
      const dy = f.y - j.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 6) {
        // Turn toward the finger (heading 0 = up the screen, turning clockwise).
        const want = Math.atan2(dx, -dy);
        let diff = want - j.heading;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff)); // shortest way round
        j.heading += Math.max(-JEEP_TURN * s, Math.min(JEEP_TURN * s, diff));
        // Speed up, but slow down when nearly at the finger.
        const top = JEEP_TOP_SPEED * (this.hasBoost(j, 'speed', now) ? SPEED_BOOST : 1) * (j.turbo ? TURBO : 1);
        const wantSpeed = Math.min(top, dist * 4);
        j.speed += Math.max(-JEEP_BRAKE * s, Math.min(900 * s, wantSpeed - j.speed));
      } else {
        j.speed = Math.max(0, j.speed - JEEP_BRAKE * s);
      }
    } else {
      // Finger lifted: stop.
      j.speed = Math.max(0, j.speed - JEEP_BRAKE * s);
    }

    // Stay out of the trees, and both jeeps have to fit on the screen:
    // a jeep can't get further from the other one than that (it's held back).
    const other = this.liveJeeps().find((o) => o !== j);
    const R = this.world.reach; // (tilted, the bottom of the screen is a bit narrower)
    const reachX = 2 * R.halfBottom - 2 * JEEP_RADIUS - 20;
    const reachY = R.up + R.down - 2 * JEEP_RADIUS - 20;
    // Big zombies and the boss are solid: the jeep pushes against them (ramming), not through them.
    const solid = this.zombies.filter((z) => !JET_OVER.includes(z.kind) && Math.hypot(z.x - j.x, z.y - j.y) < JEEP_RADIUS + z.r + 60);
    const x0 = j.x;
    const y0 = j.y;
    this.moveBy(j, JEEP_RADIUS, Math.sin(j.heading) * j.speed * s, -Math.cos(j.heading) * j.speed * s,
      (x, y) => this.walkable(x, y, JEEP_RADIUS)
        && (this.coop ? this.coop.canMove(j, x, y)
          : !other || (Math.abs(x - other.x) <= reachX && Math.abs(y - other.y) <= reachY))
        && solid.every((z) => {
          const d = Math.hypot(x - z.x, y - z.y);
          return d >= (JEEP_RADIUS + z.r) * 0.8 || d >= Math.hypot(x0 - z.x, y0 - z.y); // (no closer than that - but backing away is fine)
        }));

    j.model.position.copyFrom(this.world.at(j.x, j.y, 0));
    j.model.rotation.y = j.heading;
    this.leaveTracks(j);
    // Wheels spin with speed.
    for (const w of j.model.wheels) w.rotation.x += j.speed * s / 12;
  }

  // Tyre tracks from the two back wheels while the jeep is moving.
  leaveTracks(j) {
    if (Math.abs(j.speed) < 15) {
      j.lastWheels = null;
      return;
    }
    const fx = Math.sin(j.heading);   // forward, in field pixels
    const fy = -Math.cos(j.heading);
    const sx = -fy;                    // sideways
    const sy = fx;
    const wheels = [-1, 1].map((side) => [
      j.x - fx * REAR_AXLE + sx * side * WHEEL_GAP,
      j.y - fy * REAR_AXLE + sy * side * WHEEL_GAP,
    ]);
    if (j.lastWheels) {
      wheels.forEach(([x, y], i) => this.markTracks(j.lastWheels[i][0], j.lastWheels[i][1], x, y));
    }
    j.lastWheels = wheels;
  }

  // ---------- The map: fields and the paths between them ----------

  // Field i (see FIELDS): dirt, grass round the edge and trees all round,
  // at its own spot in the 3D world.
  buildArea(i) {
    const { W, H, scene } = this.world;
    const f = FIELDS[i];
    const area = { i, x: f.x * W, y: f.y * H, w: f.w * W, h: f.h * H, gaps: [], trees: [], tufts: [] };
    area.node = new BABYLON.TransformNode('area' + i, scene);
    area.node.parent = this.root;
    area.node.position.set(area.x + area.w / 2 - W / 2, 0, H / 2 - (area.y + area.h / 2));
    makeGround(this, area);
    makeEdgeShade(this, area);
    area.tracks = makeTracks(this, area);
    makeBorderTrees(this, area);
    this.fields[i] = area;
    this.areas.push(area);
    return area;
  }

  // Waves 2, 5 and 7: a path opens (and the field on the other side is
  // built, if it isn't yet).
  openPaths() {
    for (const o of OPENINGS) if (o.wave === this.wave) this.openPath(o);
  }

  // quiet: no "New path!" (coming back from space with the paths already open).
  openPath(o, { quiet = false } = {}) {
    if (!this.fields[o.b]) this.buildArea(o.b);
    const a = this.fields[o.a];
    const b = this.fields[o.b];
    const vertical = o.side === 'left' || o.side === 'right'; // the tree line runs up and down
    const along = vertical ? a.y + o.at * a.h : a.x + o.at * a.w;
    const wall = { left: a.x, right: a.x + a.w, top: a.y, bottom: a.y + a.h }[o.side];
    const toward = o.side === 'right' || o.side === 'bottom' ? 1 : -1; // from a into b
    this.paths.push({ vertical, along, wall, toward });
    const opposite = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' }[o.side];
    for (const [area, side] of [[a, o.side], [b, opposite]]) {
      const gap = { side, at: along - (vertical ? area.y : area.x) };
      area.gaps.push(gap);
      redrawGrass(this, area);
      this.clearPath(area, gap);
    }
    if (!quiet) setTimeout(() => {
      if (this.destroyed) return;
      const msg = el('div', 'wave-banner');
      msg.textContent = 'New path!';
      msg.style.left = `${this.world.W / 2}px`;
      msg.style.top = `${this.world.H / 2 + 120}px`;
      msg.style.fontSize = '72px';
      this.ui.append(msg);
      setTimeout(() => msg.remove(), 1800);
    }, 900);
  }

  // The trees in the way shrink away in a puff of leaves, one after another.
  clearPath(area, gap) {
    const inWay = area.trees.filter((t) => inGap(area, gap, t.x, t.y, 30));
    inWay.forEach((t, i) => {
      area.trees.splice(area.trees.indexOf(t), 1);
      const size = t.node.scaling.x;
      setTimeout(() => {
        if (this.destroyed) return;
        this.world.burst(area.x + t.x, area.y + t.y, { count: 8, color: pick(TREE_GREENS), size: [8, 16], dist: [30, 80], ms: 500, h: 40 });
        this.world.animate(500, (p) => t.node.scaling.setAll(size * (1 - p)), () => t.node.dispose());
      }, 200 + i * 120);
    });
    for (const t of area.tufts.filter((tt) => inGap(area, gap, tt.x, tt.y, 0))) t.mesh.dispose();
    area.tufts = area.tufts.filter((tt) => !inGap(area, gap, tt.x, tt.y, 0));
  }

  // Can something this size (r) be here? Inside a field, or in an open path.
  walkable(x, y, r) {
    for (const a of this.areas) {
      if (x >= a.x + r && x <= a.x + a.w - r && y >= a.y + r && y <= a.y + a.h - r) return true;
    }
    const half = GAP_HALF - r;
    for (const p of this.paths) {
      const [across, along] = p.vertical ? [x, y] : [y, x];
      if (Math.abs(across - p.wall) <= PATH_DEPTH && Math.abs(along - p.along) <= half) return true;
    }
    return false;
  }

  // Move something (a jeep or zombie, r = its size) by (dx, dy), but not
  // into the trees: it slides along them instead.
  moveBy(p, r, dx, dy, ok = (x, y) => this.walkable(x, y, r)) {
    if (!ok(p.x, p.y)) { // somewhere odd already: let it move, so it can get out
      p.x += dx;
      p.y += dy;
      return;
    }
    if (ok(p.x + dx, p.y)) p.x += dx;
    if (ok(p.x, p.y + dy)) p.y += dy;
  }

  // A random spot on the screen, inside a field (at least `margin` from the trees).
  spotInView(margin) {
    const { W, H } = this.world;
    for (let tries = 0; tries < 40; tries++) {
      const { x, y } = this.world.toBoard(between(margin, W - margin), between(margin + 60, H - margin));
      if (this.walkable(x, y, margin)) return { x, y };
    }
    const j = this.liveJeeps()[0];
    const a = (j && this.areas.find((f) => j.x >= f.x && j.x <= f.x + f.w && j.y >= f.y && j.y <= f.y + f.h)) || this.areas[0];
    return { x: a.x + a.w / 2, y: a.y + a.h / 2 };
  }

  // The view follows the jeeps (the middle of them, with two), but never
  // past the edge of the map, and never leaving a jeep off the screen.
  // (The camera is tilted: from the middle of the screen you see R.up of
  // the field toward the top and R.down toward the bottom.)
  followCamera(s) {
    const { W, H } = this.world;
    const R = this.world.reach;
    const live = this.coop?.subjects() || this.liveJeeps();
    if (!live.length) return;
    // Where the middle of the screen may go.
    const minX = Math.min(...this.areas.map((a) => a.x)) + W / 2;
    const maxX = Math.max(...this.areas.map((a) => a.x + a.w)) - W / 2;
    const minY = Math.min(...this.areas.map((a) => a.y)) + R.up * 0.8; // (a little past the top trees is fine: there's forest)
    const maxY = Math.max(...this.areas.map((a) => a.y + a.h)) - R.down;
    const clamp = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v)));
    const midX = live.reduce((sum, j) => sum + j.x, 0) / live.length;
    const midY = live.reduce((sum, j) => sum + j.y, 0) / live.length;
    const k = Math.min(1, s * CAMERA_FOLLOW);
    const oldX = this.world.cameraX + W / 2;
    const oldY = this.world.cameraY + H / 2;
    let px = oldX + (clamp(midX, minX, maxX) - oldX) * k;
    let py = oldY + (clamp(midY, minY, maxY) - oldY) * k;
    for (const j of live) {
      px = clamp(px, j.x + JEEP_RADIUS - R.halfBottom, j.x - JEEP_RADIUS + R.halfBottom);
      py = clamp(py, j.y + JEEP_RADIUS - R.up, j.y - JEEP_RADIUS + R.down);
    }
    px = clamp(px, minX, maxX);
    py = clamp(py, minY, maxY);
    this.world.cameraX = px - W / 2;
    this.world.cameraY = py - H / 2;
    this.world.placeCamera();
  }

  // Is (x, y) on the screen (or within `m` of it)? The tilted view is wider
  // at the top than at the bottom.
  inSight(x, y, m = 0) {
    const { W, H } = this.world;
    const R = this.world.reach;
    const px = this.world.cameraX + W / 2;
    const py = this.world.cameraY + H / 2;
    if (y < py - R.up - m || y > py + R.down + m) return false;
    const t = (y - (py - R.up)) / (R.up + R.down); // 0 at the top edge, 1 at the bottom
    const half = R.halfTop + (R.halfBottom - R.halfTop) * Math.max(0, Math.min(1, t));
    return Math.abs(x - px) <= half + m;
  }

  // Tyre marks go on the field they're in.
  markTracks(x1, y1, x2, y2) {
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const a = this.areas.find((f) => mx >= f.x && mx <= f.x + f.w && my >= f.y && my <= f.y + f.h);
    if (a) a.tracks.mark(x1 - a.x, y1 - a.y, x2 - a.x, y2 - a.y);
  }

  // ---------- Land mines ----------

  // Drop mines behind jeeps that have the potion; blow up any a zombie steps on.
  updateMines(now) {
    for (const j of this.liveJeeps()) {
      if (!j.minesLeft || j.park || now < (j.nextMineAt || 0)) continue;
      j.minesLeft -= 1;
      j.nextMineAt = now + MINE_EVERY_MS;
      const x = j.x - Math.sin(j.heading) * 50; // out the back
      const y = j.y + Math.cos(j.heading) * 50;
      const model = makeMine(this);
      model.position.copyFrom(this.world.at(x, y, -8));
      this.mines.push({ x, y, model, born: now });
      this.world.burst(x, y, { count: 4, color: '#8fa63a', size: [4, 8], dist: [10, 25], ms: 200, h: 0 });
    }
    for (const m of this.mines) {
      const age = now - m.born;
      m.model.light.setEnabled(Math.floor(now / 400) % 2 === 0); // blinking red light
      if (age > MINE_LASTS_MS) {
        m.gone = true;
        continue;
      }
      const z = this.zombies.find((zz) => Math.hypot(zz.x - m.x, zz.y - m.y) < zz.r + 16);
      if (z) {
        m.gone = true;
        this.explode(m.x, m.y, MINE_BLAST, now);
      }
    }
    for (const m of this.mines) if (m.gone) m.model.dispose();
    this.mines = this.mines.filter((m) => !m.gone);
  }

  // ---------- Points and the weapon box ----------

  drawPoints() {
    this.pointsEl.textContent = `⭐ ${this.points}`;
  }

  // The weapon box pops up somewhere on the map (not right by a jeep).
  placeBox(now) {
    let x;
    let y;
    for (let tries = 0; tries < 30; tries++) {
      const a = pick(this.areas);
      x = a.x + between(160, a.w - 160);
      y = a.y + between(160, a.h - 160);
      if (this.liveJeeps().every((j) => Math.hypot(j.x - x, j.y - y) > 300)) break;
    }
    if (!this.box) {
      const label = el('div', 'box-label');
      label.textContent = `🎁 ${BOX_PRICE} ⭐`;
      this.ui.append(label);
      this.box = { model: makeBox(this), label, nagUntil: 0 };
    }
    Object.assign(this.box, { x, y, hiddenUntil: 0, moving: false });
    this.box.model.setEnabled(true);
    this.world.burst(x, y, { count: 12, color: '#ffd84d', size: [6, 12], dist: [40, 100], ms: 500, h: 30 });
  }

  // Bob the box, keep its label pointing at it, and sell weapons.
  updateBox(now) {
    const b = this.box;
    if (!b) return;
    if (b.moving) {
      if (now < b.hiddenUntil) return;
      this.placeBox(now);
    }
    b.model.position.copyFrom(this.world.at(b.x, b.y, 4 + Math.sin(now / 250) * 4));
    b.model.rotation.y = Math.sin(now / 900) * 0.4;
    // The label sits above the box; if the box is off screen, it waits at
    // the edge of the screen on that side, so you know which way to go.
    const { W, H } = this.world;
    const at = this.world.toScreen(b.x, b.y);
    const sx = at.x;
    const sy = at.y - 70;
    const lx = Math.max(90, Math.min(W - 90, sx));
    const ly = Math.max(120, Math.min(H - 40, sy));
    b.label.style.left = `${lx}px`;
    b.label.style.top = `${ly}px`;
    b.label.classList.toggle('far', lx !== sx || ly !== sy);

    const j = this.liveJeeps().find((jj) => Math.hypot(jj.x - b.x, jj.y - b.y) < JEEP_RADIUS + 34);
    if (!j) return;
    if (this.points >= BOX_PRICE) {
      this.points -= BOX_PRICE;
      this.drawPoints();
      if (this.trailers.length < TRAILER_MAX && Math.random() < BOX_TRAILER_CHANCE) {
        // A turret trailer rolls out of the box: drive over it (or grab it on foot).
        this.spawnTrailer(now, b.x, b.y);
        this.world.burst(b.x, b.y, { count: 20, color: '#9dff6a', size: [8, 16], dist: [50, 140], ms: 600, h: 30 });
        this.popText(j.x, j.y - 60, '🔫 Turret trailer!', '#9dff6a', 44);
      } else {
        j.weapon = pick(Object.keys(WEAPONS).filter((k) => k !== 'gun' && k !== j.weapon));
        const w = WEAPONS[j.weapon];
        this.world.burst(b.x, b.y, { count: 20, color: w.color, size: [8, 16], dist: [50, 140], ms: 600, h: 30 });
        this.popText(j.x, j.y - 60, w.name, w.color, 48);
      }
      b.moving = true;
      b.hiddenUntil = now + BOX_MOVE_MS;
      b.model.setEnabled(false);
      b.label.style.display = 'none';
      setTimeout(() => { b.label.style.display = ''; }, BOX_MOVE_MS);
    } else if (now > b.nagUntil) {
      this.popText(b.x, b.y - 50, `Need ${BOX_PRICE} ⭐`, '#ffffff', 30);
      b.nagUntil = now + 1500;
    }
  }

  // ---------- Zombies ----------

  // A new zombie digs its way out somewhere on the field (never right next
  // to a jeep): first a hole opens, then the zombie climbs out of it.
  // It can't move, hurt a jeep or be shot until it's all the way out.
  // kind = 'boss' for the big one at the end of a wave; otherwise picked at random.
  spawnZombie(now, kind = null) {
    const { W, H } = this.world;
    const boss = kind === 'boss';
    const big = kind === 'big';
    let x;
    let y;
    for (let tries = 0; tries < 30; tries++) {
      ({ x, y } = this.spotInView(boss ? 120 : big ? 90 : 60));
      const j = this.closestJeep(x, y);
      if (!j || Math.hypot(x - j.x, y - j.y) > HOLE_MIN_DISTANCE * (boss ? 1.4 : 1)) break;
    }
    const j = this.closestJeep(x, y) || { x: W / 2, y: H / 2 };
    if (!kind) {
      const fastChance = Math.min(FAST_CHANCE_MAX, FAST_CHANCE + FAST_CHANCE_PER_WAVE * (this.wave - 1));
      kind = Math.random() < fastChance ? 'fast' : 'slow';
    }
    const hits = {
      fast: 1,
      big: Math.ceil((BOSS_HITS + BOSS_HITS_PER_WAVE * (this.wave - 1)) / 2), // half the boss
      slow: Math.min(SLOW_MAX_HITS, this.wave),
      boss: BOSS_HITS + BOSS_HITS_PER_WAVE * (this.wave - 1),
    }[kind];
    const z = {
      x,
      y,
      kind,
      r: ZOMBIE_RADIUS * (boss ? BOSS_SIZE : big ? BIG_SIZE : 1),
      heading: Math.atan2(j.x - x, -(j.y - y)), // already looking at the jeep
      speed: { fast: fastSpeed(this.wave), slow: between(...SLOW_SPEED), big: BIG_SPEED, boss: BOSS_SPEED }[kind],
      turn: { fast: FAST_TURN, slow: SLOW_TURN, big: BIG_TURN, boss: BOSS_TURN }[kind],
      hits,                        // hits it takes to knock out
      maxHits: hits,
      step: Math.random() * 10,    // where it is in its shuffle
      born: now,
      size: boss ? BOSS_SIZE : big ? BIG_SIZE : 1, // how big its hole is
      model: scaled(makeZombie(this, kind), ZOMBIE_SCALE),
      hole: makeHole(this, x, y),
    };
    z.model.rotation.y = z.heading;
    z.model.setEnabled(false); // still underground
    this.diggers.push(z);
    return z;
  }

  // Holes opening and zombies climbing out of them.
  updateDiggers(now) {
    for (const z of this.diggers) {
      const age = now - z.born;
      if (age < HOLE_MS) {
        // The hole opens up.
        const t = age / HOLE_MS;
        z.hole.scaling.set(t * z.size * ZOMBIE_SCALE, 1, t * z.size * ZOMBIE_SCALE);
        if (Math.random() < 0.3 * z.size) this.world.burst(z.x, z.y, { count: 1, color: '#8a6a44', size: [4, 8], dist: [20 * z.size, 40 * z.size], ms: 300, h: 0 });
      } else if (age < HOLE_MS + CLIMB_MS) {
        // The zombie rises out of it.
        z.hole.scaling.set(z.size * ZOMBIE_SCALE, 1, z.size * ZOMBIE_SCALE);
        z.model.setEnabled(true);
        const t = (age - HOLE_MS) / CLIMB_MS;
        placeZombie(this, z);
        z.model.position.y = -10 - (1 - t) * 110 * z.size;
        z.model.rotation.z = Math.sin(age / 60) * 0.12 * (1 - t);
      } else {
        // All the way out: it joins the chase.
        z.model.setEnabled(true); // (in case a slow frame skipped the climb)
        placeZombie(this, z);
        z.model.rotation.z = 0;
        z.model.walk();
        z.out = true;
        this.world.burst(z.x, z.y, { count: 6 * z.size, color: '#8a6a44', size: [6, 12], dist: [30 * z.size, 60 * z.size], ms: 350, h: 0 });
        if (z.kind === 'boss') this.world.shake(300, 8);
        this.holes.push({ node: z.hole, pit: z.hole.pit, closeAt: now + HOLE_STAYS_MS });
        delete z.hole;
        this.zombies.push(z);
      }
    }
    this.diggers = this.diggers.filter((z) => !z.out);

    // Empty holes stay a little while, then fill in. Then the pile of dug-up
    // dirt round the edge slowly fades back into the ground.
    for (const h of this.holes) {
      if (now < h.closeAt) continue;
      const t = (now - h.closeAt) / 500;
      if (!h.filled) {
        if (t >= 1) {
          h.pit.dispose();
          h.filled = now;
        } else {
          h.pit.scaling.set(1 - t, 1, 1 - t);
        }
        continue;
      }
      const fade = (now - h.filled) / HOLE_FADE_MS;
      if (fade >= 1) {
        h.node.dispose();
        h.gone = true;
      } else {
        for (const m of h.node.getChildMeshes()) m.visibility = 1 - fade;
      }
    }
    this.holes = this.holes.filter((h) => !h.gone);
  }

  // A zombie's step: straight on, but round any parked jeep (not through
  // it). If one's blocking the way and it can't get round, it smashes it.
  walkZombie(z, s, now) {
    let mx = Math.sin(z.heading) * z.speed * s;
    let my = -Math.cos(z.heading) * z.speed * s;
    const parked = this.jeeps.filter((j) => j.park && !j.out);
    if (!parked.length) {
      this.moveBy(z, z.r, mx, my);
      z.stuck = 0;
      return;
    }
    const step = Math.hypot(mx, my);
    let rounding = false;
    for (const j of parked) {
      const g = this.parkedGap(j, z.x, z.y);
      const R = PARKED_RADIUS + z.r;
      if (g.d > R + 40 || mx * g.nx + my * g.ny >= 0) continue; // (not heading into it)
      // Turn to walk along its side, the way round nearer where it was going
      // (and once it's picked a way, it keeps going that way).
      const tx = -g.ny;
      const ty = g.nx;
      const along = mx * tx + my * ty;
      if (!z.roundWay) z.roundWay = Math.abs(along) > step * 0.2 ? Math.sign(along) : (Math.random() < 0.5 ? 1 : -1);
      const k = z.roundWay;
      rounding = true;
      const blend = Math.min(1, (R + 40 - g.d) / 40);
      mx = mx * (1 - blend) + tx * k * step * blend;
      my = my * (1 - blend) + ty * k * step * blend;
      const m = Math.hypot(mx, my) || 1;
      mx = mx / m * step;
      my = my / m * step;
    }
    if (!rounding) z.roundWay = 0;
    this.moveBy(z, z.r, mx, my, (x, y) => this.walkable(x, y, z.r)
      && parked.every((j) => this.parkedGap(j, x, y).d >= PARKED_RADIUS + z.r - 0.5));
    // Held up right by it, getting nowhere (it's in the way): smash it!
    const near = parked.find((j) => this.parkedGap(j, z.x, z.y).d < PARKED_RADIUS + z.r + 12);
    if (!near) {
      z.holdUp = null;
    } else if (!z.holdUp || Math.hypot(z.x - z.holdUp.x, z.y - z.holdUp.y) > 30) {
      z.holdUp = { x: z.x, y: z.y, since: now }; // (still getting somewhere: start watching again from here)
    }
    if (near && now - z.holdUp.since > SMASH_STUCK_MS && now >= (z.nextSmash || 0)) {
      z.nextSmash = now + SMASH_EVERY_MS;
      this.hurtJeep(near, z, now, { knock: false });
    }
  }

  // How far (x, y) is from parked jeep j's middle line (front to back), and
  // which way is straight out from it (nx, ny).
  parkedGap(j, x, y) {
    const fx = Math.sin(j.heading);
    const fy = -Math.cos(j.heading);
    const along = Math.max(-PARKED_HALF, Math.min(PARKED_HALF, (x - j.park.x) * fx + (y - j.park.y) * fy));
    const dx = x - (j.park.x + fx * along);
    const dy = y - (j.park.y + fy * along);
    const d = Math.hypot(dx, dy) || 0.001;
    return { d, nx: dx / d, ny: dy / d };
  }

  // Zombies push each other apart so they don't all pile into one blob.
  spreadZombies() {
    for (let i = 0; i < this.zombies.length; i++) {
      for (let k = i + 1; k < this.zombies.length; k++) {
        const a = this.zombies[i];
        const b = this.zombies[k];
        const gap = a.r + b.r;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d = Math.hypot(dx, dy);
        if (d >= gap || d === 0) continue;
        const push = (gap - d) / 2;
        this.moveBy(a, a.r, (dx / d) * push, (dy / d) * push);
        this.moveBy(b, b.r, -(dx / d) * push, -(dy / d) * push);
      }
    }
  }

  // ---------- The gun turrets ----------

  // Swing a jeep's gun toward the closest zombie in range, and fire when lined up.
  // (Trailers use this too, with their own gun: w.)
  // j.arc (the person's gun): it only swings this far either side of the
  // way j faces, and only shoots zombies in front of it, inside that.
  aimTurret(j, now, s, w = WEAPONS[j.weapon], manual) {
    const o = j.park || j; // (on foot: the parked jeep's gun keeps shooting)
    const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // (-PI..PI)
    let target = null;
    let best = TURRET_RANGE;
    const candidates = manual === undefined ? this.zombies : manual ? [manual] : [];
    for (const z of candidates) {
      const d = Math.hypot(z.x - o.x, z.y - o.y);
      if (j.arc && Math.abs(turn(Math.atan2(z.x - o.x, -(z.y - o.y)) - j.heading)) > j.arc) continue;
      if (d < best) { best = d; target = z; }
    }
    if (target) {
      const want = Math.atan2(target.x - o.x, -(target.y - o.y));
      let diff = want - j.turretAim;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      j.turretAim += Math.max(-TURRET_TURN * s, Math.min(TURRET_TURN * s, diff));
      const fireEvery = w.ms * (this.hasBoost(j, 'rapid', now) ? RAPID_FACTOR : 1);
      if (Math.abs(diff) < 0.12 && now - j.lastShot > fireEvery) {
        this.fire(j, now, w);
        j.lastShot = now;
      }
    }
    if (j.arc) {
      // Nothing to shoot: the arm comes back to point ahead. And never past the arc.
      let rel = turn(j.turretAim - j.heading);
      if (!target) rel -= Math.max(-TURRET_TURN * s, Math.min(TURRET_TURN * s, rel)) * 0.5;
      j.turretAim = j.heading + Math.max(-j.arc, Math.min(j.arc, rel));
    }
    // The gun sits on the jeep, so its turn is measured from the jeep's heading.
    j.model.turret.rotation.y = j.turretAim - j.heading;
  }

  fire(j, now, w = WEAPONS[j.weapon]) {
    const o = j.park || j;
    const barrel = j.barrel || 44;
    const bx = o.x + Math.sin(j.turretAim) * barrel; // the end of the barrel
    const by = o.y - Math.cos(j.turretAim) * barrel;
    for (let i = 0; i < w.shots; i++) {
      const off = w.shots > 1 ? (i / (w.shots - 1) - 0.5) * w.spread : (Math.random() - 0.5) * w.spread;
      const a = j.turretAim + off;
      const dx = Math.sin(a);
      const dy = -Math.cos(a);
      const mesh = BABYLON.MeshBuilder.CreateSphere('shot', { diameter: w.size * 2, segments: 6 }, this.world.scene);
      mesh.material = glowMaterial(this.world.scene, w.color);
      mesh.parent = this.root;
      if (w.pierce) { // laser bolts are long and thin
        mesh.scaling.z = 4;
        mesh.rotation.y = a;
      }
      mesh.position.copyFrom(this.world.at(bx, by, 50));
      this.shots.push({ x: bx, y: by, vx: dx * w.speed, vy: dy * w.speed, mesh, w, born: now, hit: new Set() });
    }
    this.world.burst(bx, by, { count: 4, color: w.color, size: [5, 9], dist: [10, 25], ms: 120, h: 50 });
  }

  // Bullets fly straight. Each hit takes `damage` off a zombie's hits; at 0 it's knocked out.
  moveShots(s, now) {
    for (const shot of this.shots) {
      const { w } = shot;
      shot.x += shot.vx * s;
      shot.y += shot.vy * s;
      shot.mesh.position.copyFrom(this.world.at(shot.x, shot.y, 50));
      const hit = this.zombies.find((z) => !shot.hit.has(z) && Math.hypot(z.x - shot.x, z.y - shot.y) < z.r + w.size);
      if (hit) {
        if (w.blast) {
          shot.gone = true;
          this.explode(shot.x, shot.y, w, now);
        } else {
          this.hurtZombie(hit, w.damage, shot.vx, shot.vy, now);
          if (w.pierce) shot.hit.add(hit);
          else shot.gone = true;
        }
      } else if ((w.life && now - shot.born > w.life)
        || !this.inSight(shot.x, shot.y, 50)) {
        shot.gone = true;
      }
    }
    for (const shot of this.shots) if (shot.gone) shot.mesh.dispose();
    this.shots = this.shots.filter((shot) => !shot.gone);
  }

  // A rocket goes off: it hurts every zombie near the bang.
  explode(x, y, w, now) {
    this.world.burst(x, y, { count: 18, color: '#ff8a3d', size: [10, 22], dist: [40, w.blast], ms: 450, h: 30 });
    this.world.burst(x, y, { count: 8, color: '#ffe066', size: [8, 14], dist: [20, w.blast * 0.6], ms: 350, h: 30 });
    this.world.shake(180, 6);
    for (const z of [...this.zombies]) {
      if (Math.hypot(z.x - x, z.y - y) < w.blast + z.r) this.hurtZombie(z, w.damage, z.x - x, z.y - y, now);
    }
  }

  // Take `damage` hits off zombie z (pushed back along (vx, vy) if it's still up).
  hurtZombie(z, damage, vx, vy, now) {
    if (z.knockedOut) return;
    z.hits -= damage;
    if (z.hits <= 0) {
      z.knockedOut = true;
      this.knockOut(z);
      this.points += POINTS[z.kind];
      stars.add(POINTS[z.kind]); // (the shared ⭐ pile, for the ship builder)
      this.drawPoints();
      this.popText(z.x, z.y - 30, `+${POINTS[z.kind]}`, '#ffd84d', 28);
      if (z.kind === 'boss') this.bossDefeated(z, now);
      return;
    }
    // Still standing: flash, get knocked back a little (the boss doesn't budge).
    z.flashUntil = now + 90;
    setVisibility(z.model, 0.4);
    if (z.kind !== 'boss') {
      const len = Math.hypot(vx, vy) || 1;
      this.moveBy(z, z.r, (vx / len) * 14, (vy / len) * 14);
    }
    this.world.burst(z.x, z.y, { count: 3, color: '#7bd44a', size: [4, 8], dist: [15, 35], ms: 200 });
  }

  knockOut(z) {
    this.world.burst(z.x, z.y, { count: 10, color: '#7bd44a', size: [6, 14], dist: [30, 80], ms: 450 });
    z.model.dispose();
    this.zombies = this.zombies.filter((other) => other !== z);
  }

  // ---------- Potions ----------

  // Bottles pop up now and then (away from the jeeps), bob and sparkle,
  // and vanish after a while. Drive over one to grab its power-up.
  updatePotions(now) {
    const { W, H } = this.world;
    if (now >= this.nextPotionAt) {
      this.nextPotionAt = now + between(...POTION_EVERY_MS);
      this.spawnPotion(pick(Object.keys(POTIONS)), now);
    }
    // While a jeep is caught, a rescue potion pops up (a new one if it vanishes).
    const someoneCaught = this.jeeps.some((j) => j.out);
    const rescueOut = this.potions.some((p) => p.kind === 'rescue');
    if (!someoneCaught) {
      this.nextRescueAt = 0;
      for (const p of this.potions) if (p.kind === 'rescue') p.gone = true; // nobody needs it now
    } else if (!rescueOut) {
      if (!this.nextRescueAt) this.nextRescueAt = now + RESCUE_AFTER_MS;
      else if (now >= this.nextRescueAt) {
        this.nextRescueAt = 0;
        this.spawnPotion('rescue', now);
      }
    }

    for (const p of this.potions) {
      const age = now - p.born;
      // 🧲 A jeep with the magnet pulls nearby potions over to it.
      const mag = this.liveJeeps().find((j) => j.magnet && Math.hypot(j.x - p.x, j.y - p.y) < MAGNET_REACH);
      if (mag) {
        const d = Math.hypot(mag.x - p.x, mag.y - p.y) || 1;
        const step = Math.min(d, MAGNET_PULL * (this.lastDt || 16) / 1000);
        p.x += (mag.x - p.x) / d * step;
        p.y += (mag.y - p.y) / d * step;
      }
      // Bob up and down and slowly turn, so it catches the eye.
      p.model.position.copyFrom(this.world.at(p.x, p.y, 20 + Math.sin(age / 200) * 8));
      p.model.rotation.y = age / 500;
      // Blink in its last 2 seconds, then vanish.
      const blinking = age > p.lasts - 2000;
      setVisibility(p.model, blinking && Math.floor(age / 150) % 2 ? 0.25 : 1);
      if (age > p.lasts) p.gone = true;

      const j = this.liveJeeps().find((jj) => Math.hypot(jj.x - p.x, jj.y - p.y) < JEEP_RADIUS + 26);
      if (j && !p.gone) {
        p.gone = true;
        if (p.kind === 'rescue') this.bringBackJeeps(now);
        else if (p.kind === 'mines') {
          j.minesLeft = (j.minesLeft || 0) + MINES_PER_POTION;
          j.nextMineAt = now + 400; // first one straight away
        } else if (p.kind === 'monkey') this.dropMonkey(j, now);
        else j.boost[p.kind] = now + BOOST_MS;
        const { color, label } = p.kind === 'rescue' ? RESCUE : POTIONS[p.kind];
        this.world.burst(p.x, p.y, { count: 14, color, size: [6, 12], dist: [40, 100], ms: 500, h: 30 });
        this.popText(p.x, p.y - 30, label, color);
      }
    }
    for (const p of this.potions) if (p.gone) p.model.dispose();
    this.potions = this.potions.filter((p) => !p.gone);
  }

  // A bottle pops up on the screen, away from the jeeps.
  spawnPotion(kind, now) {
    const { H } = this.world;
    const color = kind === 'rescue' ? RESCUE.color : POTIONS[kind].color;
    let x;
    let y;
    for (let tries = 0; tries < 20; tries++) {
      ({ x, y } = this.spotInView(80));
      const j = this.closestJeep(x, y);
      if (!j || Math.hypot(x - j.x, y - j.y) > 200) break;
    }
    const model = makePotion(this, color);
    if (kind === 'rescue') model.scaling.scaleInPlace(1.35); // a bit bigger, easy to spot
    const lasts = kind === 'rescue' ? RESCUE_LASTS_MS : POTION_LASTS_MS;
    this.potions.push({ kind, x, y, born: now, model, lasts });
    this.world.burst(x, y, { count: 8, color, size: [5, 10], dist: [30, 60], ms: 400, h: 20 });
  }

  // ---------- Drum monkey ----------

  // The closest drum monkey to (x, y), or null when there isn't one.
  closestMonkey(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const m of this.monkeys) {
      const d = Math.hypot(m.x - x, m.y - y);
      if (d < bestD) { bestD = d; best = m; }
    }
    return best;
  }

  // The jeep grabbed a drum monkey potion: the monkey sits down just behind it.
  dropMonkey(j, now) {
    const back = this.trailers.some((t) => t.jeep === j) ? 200 : 90; // (behind the trailer, if it's towing one)
    let x = j.x - Math.sin(j.heading) * back;
    let y = j.y + Math.cos(j.heading) * back;
    if (!this.walkable(x, y, 30)) ({ x, y } = j);
    const model = makeMonkey(this);
    model.position.copyFrom(this.world.at(x, y, 0));
    this.monkeys.push({ x, y, born: now, model, nextBeat: now + 250, beat: 0, hitAt: 0, hit: '' });
    this.world.burst(x, y, { count: 10, color: '#e0b07a', size: [5, 10], dist: [20, 60], ms: 400, h: 20 });
  }

  // Drumming and clapping (boom, bap, boom, clap...), quicker near the end,
  // then BOOM.
  updateMonkeys(now) {
    for (const m of this.monkeys) {
      const age = now - m.born;
      const left = MONKEY_MS - age;
      if (left <= 0) {
        m.gone = true;
        this.monkeyBlast(m, now);
        continue;
      }
      if (now >= m.nextBeat) {
        const beat = ['left', 'right', 'left', 'clap'][m.beat % 4];
        if (beat === 'clap') sound.clap();
        else sound.drum(beat === 'right', 0.4);
        m.hit = beat;
        m.hitAt = now;
        m.beat += 1;
        m.nextBeat = now + MONKEY_BEAT_MS * (left < 2500 ? 0.55 : 1);
      }
      // Arms: out to the sides at rest; snap in to hit the drum (one arm) or
      // to clap (both together), then swing back out.
      const k = Math.max(0, 1 - (now - m.hitAt) / 200);
      const { arms, drumTop, fuse } = m.model;
      const hitAngle = m.hit === 'clap' ? 1.5 : 1.15;
      for (const a of arms) {
        const on = m.hit === 'clap' || m.hit === a.side;
        a.node.rotation.y = a.dir * (0.25 + (on ? (hitAngle - 0.25) * k : 0));
      }
      // The drum skin jumps a little when it's hit.
      drumTop.scaling.y = 1 + (m.hit !== 'clap' ? 2 * k : 0);
      // Bobbing along to the beat: sways side to side and squashes (we look
      // down on it, so a bounce up and down wouldn't show).
      const body = m.model.body;
      body.rotation.z = Math.sin(age / 160) * 0.18;
      const swell = left < 1000 ? 1 + (1 - left / 1000) * 0.35 : 1; // puffs up just before it goes
      body.scaling.set(swell * (1 + 0.06 * k), swell, swell * (1 - 0.06 * k));
      // The fuse on its hat fizzes, faster and faster.
      fuse.setEnabled(Math.floor(age / (left < 2500 ? 80 : 200)) % 2 === 0);
    }
    for (const m of this.monkeys) if (m.gone) m.model.dispose();
    this.monkeys = this.monkeys.filter((m) => !m.gone);
  }

  // BOOM: every zombie and big zombie close by is knocked out; the boss
  // loses half of its full health.
  monkeyBlast(m, now) {
    const { x, y } = m;
    sound.boom();
    this.world.shake(500, 16);
    this.world.burst(x, y, { count: 30, color: '#ff8a3d', size: [12, 28], dist: [60, MONKEY_BLAST], ms: 650, h: 30 });
    this.world.burst(x, y, { count: 16, color: '#ffe066', size: [10, 20], dist: [30, MONKEY_BLAST * 0.6], ms: 500, h: 30 });
    this.world.burst(x, y, { count: 10, color: '#7a4a22', size: [8, 14], dist: [30, 120], ms: 600, h: 30 });
    // A ring of fire spreading out to the edge of the blast.
    const ring = BABYLON.MeshBuilder.CreateTorus('monkeyBlast', { diameter: 2, thickness: 0.12, tessellation: 40 }, this.world.scene);
    ring.material = glowMaterial(this.world.scene, '#ffb347');
    ring.parent = this.root;
    ring.position.copyFrom(this.world.at(x, y, 5));
    this.world.animate(450, (t) => {
      ring.scaling.setAll(MONKEY_BLAST * (0.2 + 0.8 * t));
      ring.visibility = 1 - t;
    }, () => ring.dispose());
    this.popText(x, y - 40, 'BOOM!', '#ffb347', 56);
    for (const z of [...this.zombies]) {
      const reach = z.kind === 'boss' ? MONKEY_BOSS_REACH : MONKEY_BLAST;
      if (Math.hypot(z.x - x, z.y - y) >= reach + z.r) continue;
      const damage = z.kind === 'boss' ? Math.ceil(z.maxHits / 2) : z.hits;
      this.hurtZombie(z, damage, z.x - x, z.y - y, now);
    }
  }

  // ---------- Turret trailers ----------

  // A trailer turns up on the screen (away from the jeeps), waiting to be hitched.
  // A turret trailer rolls out at (x, y) (bought from the weapon box: it's
  // yours, so its gun's already going).
  spawnTrailer(now, x, y) {
    const t = {
      x, y,
      heading: Math.random() * Math.PI * 2,
      turretAim: 0,
      lastShot: 0,
      boost: {},           // (aimTurret looks for rapid fire here: trailers never have it)
      jeep: null,          // the jeep pulling it (null = standing on its own)
      everHitched: true,   // (its gun shoots)
      noHitchUntil: 0,
      born: now,
      hp: TRAILER_HEALTH,
      model: makeTrailer(this),
    };
    this.makeHealthBar(t, TRAILER_HEALTH);
    t.turretAim = t.heading;
    this.trailers.push(t);
    this.world.burst(x, y, { count: 12, color: '#9dff6a', size: [6, 12], dist: [40, 90], ms: 450, h: 20 });
  }

  // The tow ball on the back of jeep j.
  hitchPoint(j) {
    const back = HITCH_BACK * JEEP_SCALE * (j.big ? BIG_JEEP : 1);
    const o = j.park || j; // (the jeep, even when you're out of it)
    return { x: o.x - Math.sin(j.heading) * back, y: o.y + Math.cos(j.heading) * back };
  }

  // Where trailer t's tow bar hooks on: the jeep's tow ball (the first
  // trailer), or the back of the trailer in front (a big jeep's second one).
  towAnchor(t) {
    if (t.byHand) { // (dragged by someone on foot: they hold the tow bar)
      const j = t.jeep;
      return { x: j.x - Math.sin(j.walker.heading) * DRAG_HAND, y: j.y + Math.cos(j.walker.heading) * DRAG_HAND };
    }
    if (!t.slot) return this.hitchPoint(t.jeep);
    const front = this.trailers.find((o) => o.jeep === t.jeep && !o.byHand && o.slot === t.slot - 1);
    if (!front) return this.hitchPoint(t.jeep);
    return { x: front.x - Math.sin(front.heading) * TRAILER_BACK, y: front.y + Math.cos(front.heading) * TRAILER_BACK };
  }

  // How many trailers jeep j can tow.
  towRoom(j) {
    return (j.big ? BIG_TRAILERS : 1) - this.trailers.filter((o) => o.jeep === j && !o.byHand).length;
  }

  updateTrailers(now, s) {
    // (Front trailers first, so a second trailer follows where the first one is now.)
    const order = [...this.trailers].sort((a, b) => (a.slot || 0) - (b.slot || 0));
    for (const t of order) {
      if (t.jeep) {
        // Hitched: the tow bar keeps it TOW_LENGTH behind the tow ball, so it
        // swings round behind the jeep when it turns (like a real trailer).
        const h = this.towAnchor(t);
        let dx = t.x - h.x;
        let dy = t.y - h.y;
        let d = Math.hypot(dx, dy);
        if (d < 1) { dx = -Math.sin(t.jeep.heading); dy = Math.cos(t.jeep.heading); d = 1; }
        t.x = h.x + (dx / d) * TOW_LENGTH;
        t.y = h.y + (dy / d) * TOW_LENGTH;
        t.heading = Math.atan2(h.x - t.x, -(h.y - t.y)); // the tow bar points at the tow ball
      } else {
        // Standing on its own: drive over it to hitch it on.
        const free = (jj) => !jj.park && this.towRoom(jj) > 0; // (one trailer per jeep; two for a big jeep; not on foot)
        const j = now >= t.noHitchUntil && this.liveJeeps().find((jj) => free(jj)
          && Math.hypot(jj.x - t.x, jj.y - t.y) < JEEP_RADIUS + TRAILER_GRAB);
        if (j) this.hitch(t, j, now);
        // On foot: walk into it and you grab it (one at a time) and drag it along.
        const dragger = !j && now >= t.noHitchUntil && this.liveJeeps().find((jj) => jj.park && jj.walker.h < 10
          && !this.trailers.some((o) => o.jeep === jj && o.byHand)
          && Math.hypot(jj.x - t.x, jj.y - t.y) < DRAG_REACH);
        if (dragger) this.grabTrailer(t, dragger);
      }
      // Its gun shoots zombies by itself (not before it's been hitched: until then it's a pickup).
      if (t.everHitched) this.aimTurret(t, now, s, this.trailerGun(t));
      t.model.position.copyFrom(this.world.at(t.x, t.y, 0));
      t.model.rotation.y = t.heading;
    }
    for (const t of this.trailers) this.drawHealthBar(t, t.x, t.y, now);
    for (const t of this.trailers) if (t.gone) {
      t.model.dispose();
      t.hpBar.remove();
    }
    this.trailers = this.trailers.filter((t) => !t.gone);
  }

  // Hitch trailer t onto jeep j.
  // A trailer's gun is the same weapon as its jeep's (a machine gun jeep
  // tows a machine gun trailer). Unhitched, it keeps the weapon of the last
  // jeep that towed it. (A jeep with just the starting gun: the trailer
  // keeps its own quick green gun.)
  trailerGun(t) {
    const j = t.jeep || t.lastJeep;
    return j && j.weapon !== 'gun' ? WEAPONS[j.weapon] : TRAILER_GUN;
  }

  hitch(t, j, now) {
    const first = !t.everHitched;
    t.slot = this.trailers.filter((o) => o.jeep === j && !o.byHand).length; // (0 = first, 1 = behind that one)
    t.jeep = j;
    t.lastJeep = j;
    t.everHitched = true;
    setVisibility(t.model, 1);
    // If it's not already behind the jeep (you drove over it from the
    // front or the side), it swings round to the back.
    const h = this.towAnchor(t);
    const bx = -Math.sin(j.heading);
    const by = Math.cos(j.heading);
    const dx = t.x - h.x;
    const dy = t.y - h.y;
    const d = Math.hypot(dx, dy) || 1;
    if ((dx * bx + dy * by) / d < 0.3) {
      t.x = h.x + bx * TOW_LENGTH;
      t.y = h.y + by * TOW_LENGTH;
    }
    this.world.burst(t.x, t.y, { count: 10, color: '#9dff6a', size: [5, 10], dist: [30, 70], ms: 400, h: 20 });
    this.popText(t.x, t.y - 40, first ? 'Turret trailer!' : 'Hitched!', '#9dff6a', first ? 40 : 32);
  }

  // The closest turret trailer within `reach` of (x, y) (or null).
  closestTrailer(x, y, reach) {
    let best = null;
    let bestD = reach;
    for (const t of this.trailers) {
      if (t.gone) continue;
      const d = Math.hypot(t.x - x, t.y - y);
      if (d < bestD) { bestD = d; best = t; }
    }
    return best;
  }

  // Zombie z is hitting turret trailer t: a bar every SMASH_EVERY_MS. None left: wrecked!
  hitTrailer(t, z, now) {
    if (now < (z.nextSmash || 0)) return;
    z.nextSmash = now + SMASH_EVERY_MS;
    t.hp -= 1;
    t.hpFlash = now + HP_SHOW_MS;
    this.world.burst((t.x + z.x) / 2, (t.y + z.y) / 2, { count: 8, color: '#d6c3a0', size: [5, 10], dist: [20, 60], ms: 300, h: 25 });
    if (t.hp > 0) return;
    if (t.jeep) this.unhitch(t, now);
    t.gone = true;
    this.world.burst(t.x, t.y, { count: 20, color: '#ff8a1f', size: [8, 16], dist: [40, 130], ms: 600, h: 25 });
    this.world.shake(200, 6);
    this.popText(t.x, t.y - 50, '💥 Turret wrecked!', '#ff8a1f', 36);
  }

  // Someone on foot (jeep j's driver) grabs trailer t by its tow bar.
  grabTrailer(t, j) {
    const first = !t.everHitched;
    t.jeep = j;
    t.byHand = true;
    t.slot = 0;
    t.lastJeep = j;
    t.everHitched = true;
    setVisibility(t.model, 1);
    this.world.burst(t.x, t.y, { count: 8, color: '#9dff6a', size: [5, 10], dist: [25, 60], ms: 350, h: 20 });
    this.popText(t.x, t.y - 40, first ? 'Turret trailer!' : 'Grabbed!', '#9dff6a', first ? 40 : 32);
  }

  // Let trailer t go: it stays right there, still shooting.
  unhitch(t, now) {
    // (A trailer behind it hooks straight onto the jeep, or the one in front.)
    if (!t.byHand) for (const o of this.trailers) if (o.jeep && o.jeep === t.jeep && !o.byHand && o.slot > t.slot) o.slot -= 1;
    const hand = t.byHand;
    t.jeep = null;
    t.byHand = false;
    t.slot = 0;
    t.noHitchUntil = now + TRAILER_REHITCH_MS;
    this.world.burst(t.x, t.y, { count: 6, color: '#ffd84d', size: [4, 8], dist: [20, 50], ms: 300, h: 20 });
    this.popText(t.x, t.y - 40, hand ? 'Let go!' : 'Unhitched!', '#ffd84d', 30);
  }

  // A tap at (x, y) on the field: if it's on a hitched trailer, unhitch it.
  tapTrailer(x, y) {
    let best = null;
    let bestD = TRAILER_TAP;
    for (const t of this.trailers) {
      const d = Math.hypot(t.x - x, t.y - y);
      if (t.jeep && d < bestD) { bestD = d; best = t; }
    }
    if (!best) return false;
    this.unhitch(best, performance.now());
    return true;
  }

  // ---------- The road 🛣️ to the Mountain (wave 10) ----------

  // The trees on the right of field B part, a road leads out, and a horde of
  // fast zombies comes after you: time to go!
  openRoad(now) {
    if (this.road || !this.onRoad) return;
    // (Any path that should be open by now and isn't, opens first - the road goes out of field B.)
    for (const o of OPENINGS) if (o.wave <= this.wave && !this.fields[o.b]) this.openPath(o, { quiet: true });
    const B = this.fields[1];
    if (!B) return;
    const wall = B.x + B.w;
    const along = B.y + B.h * 0.5;
    this.paths.push({ vertical: true, along, wall, toward: 1 });
    const gap = { side: 'right', at: along - B.y };
    B.gaps.push(gap);
    redrawGrass(this, B);
    this.clearPath(B, gap);
    const label = el('div', 'box-label road-label');
    label.textContent = '🛣️ To the Mountain ➜';
    this.ui.append(label);
    this.road = { x: wall, y: along, label };
    const { scene } = this.world;
    const road = BABYLON.MeshBuilder.CreateGround('road-exit', { width: 1180, height: 2 * GAP_HALF }, scene);
    road.parent = B.node;
    road.position.copyFrom(this.world.at(wall + 550, along, -0.6).subtract(B.node.position));
    road.material = this.mats.dirt;
    this.hordeLeft = ROAD_HORDE;
    this.nextHordeAt = now + 1500;
    setTimeout(() => {
      if (this.destroyed) return;
      const { W, H } = this.world;
      const msg = el('div', 'wave-banner');
      msg.textContent = '🧟 RUN! Take the road ➜';
      Object.assign(msg.style, { left: `${W / 2}px`, top: `${H / 2 + 110}px`, fontSize: '64px' });
      this.ui.append(msg);
      setTimeout(() => msg.remove(), 2600);
    }, 900);
  }

  // The horde comes out (a few at a time), the label points the way, and a
  // jeep driving out along the road is off to the Log Road.
  updateRoad(now) {
    const R = this.road;
    if (!R) return;
    if (this.hordeLeft > 0 && now >= this.nextHordeAt) {
      this.hordeLeft -= 1;
      this.nextHordeAt = now + ROAD_HORDE_MS;
      this.spawnZombie(now, 'fast');
    }
    const { W, H } = this.world;
    const at = this.world.toScreen(R.x, R.y);
    const sx = at.x - 40;
    const sy = at.y - 90;
    const lx = Math.max(160, Math.min(W - 160, sx));
    const ly = Math.max(170, Math.min(H - 40, sy));
    R.label.style.left = `${lx}px`;
    R.label.style.top = `${ly}px`;
    R.label.classList.toggle('far', lx !== sx || ly !== sy);
    const j = this.liveJeeps().find((jj) => !jj.park && jj.x > R.x - 45 && Math.abs(jj.y - R.y) < GAP_HALF);
    if (!j || this.leaving) return;
    this.leaving = true;
    R.label.remove();
    const trailers = this.trailers.filter((t) => t.jeep === j && !t.byHand);
    this.roadExit = { j, trailers, speed: Math.max(220, j.speed) };
  }

  driveOutToRoad(s) {
    const exit = this.roadExit;
    const { j } = exit;
    const { camera } = this.world;
    const R = this.road;
    const x = j.x;
    const y = j.y;
    exit.speed = Math.min(480, exit.speed + 360 * s);
    j.x += exit.speed * s;
    j.y += (R.y - j.y) * Math.min(1, 6 * s);
    j.heading += Math.atan2(Math.sin(Math.PI / 2 - j.heading), Math.cos(Math.PI / 2 - j.heading)) * Math.min(1, 9 * s);
    j.model.position.copyFrom(this.world.at(j.x, j.y));
    j.model.rotation.y = j.heading;
    for (const t of exit.trailers) {
      t.model.position.x += j.x - x;
      t.model.position.z -= j.y - y;
    }
    this.world.cameraX += j.x - x;
    this.world.cameraY += j.y - y;
    this.world.placeCamera();
    if (j.x < R.x + 85) return;

    const origin = this.world.at(R.x, R.y);
    const fields = new BABYLON.TransformNode('zombie-road-fields', this.world.scene);
    for (const area of this.areas) area.node.parent = fields;
    this.forestGround.parent = fields;
    fields.position.copyFrom(origin.scale(-1));
    this.roadScenery = fields;
    this.roadExit = null;
    this.onRoad(this.toTrip(), { trailers: exit.trailers.length, entry: {
      position: j.model.position.subtract(origin), camera: camera.position.subtract(origin),
      look: camera.getTarget().subtract(origin), fov: camera.fov, heading: j.heading,
      speed: exit.speed, scale: j.model.scaling.x, paint: j.paint, driver: j.color,
      light: { sun: this.sun.intensity, sky: this.sky.intensity },
      fields, release: () => { fields.dispose(); this.disposeFieldMaterials(); },
    } });
  }

  // ---------- The garage 🔧: jeep upgrades ----------

  // A jeep's upgrades it hasn't got yet.
  missingUpgrades(j) {
    return Object.keys(UPGRADES).filter((k) => !UPGRADES[k].has(j));
  }

  // The pad turns up at wave 3 (and stays while a jeep still has something
  // to buy). Drive on with enough points: an upgrade!
  updateGarage(now) {
    if (!GARAGE_ON) return;
    const needed = this.liveJeeps().some((j) => this.missingUpgrades(j).length);
    if (!this.garage) {
      if (this.wave >= GARAGE_WAVE && needed) this.placeGarage();
      return;
    }
    const g = this.garage;
    if (g.moving) {
      if (now < g.hiddenUntil) return;
      this.placeGarage();
    }
    g.model.ring.scaling.setAll(1 + 0.05 * Math.sin(now / 220));
    g.model.wrench.rotation.y = now / 600;
    // The label sits above the pad (or waits at the edge of the screen, pointing).
    const { W, H } = this.world;
    const at = this.world.toScreen(g.x, g.y);
    const sx = at.x;
    const sy = at.y - 80;
    const lx = Math.max(130, Math.min(W - 130, sx));
    const ly = Math.max(170, Math.min(H - 40, sy));
    g.label.style.left = `${lx}px`;
    g.label.style.top = `${ly}px`;
    g.label.classList.toggle('far', lx !== sx || ly !== sy);
    const j = this.liveJeeps().find((jj) => Math.hypot(jj.x - g.x, jj.y - g.y) < JEEP_RADIUS + GARAGE_REACH);
    if (!j) return;
    const choices = this.missingUpgrades(j);
    if (!choices.length) {
      if (now > g.nagUntil) {
        this.popText(g.x, g.y - 60, 'All upgraded! ⭐', '#ffffff', 30);
        g.nagUntil = now + 1500;
      }
      return;
    }
    if (this.points < GARAGE_PRICE) {
      if (now > g.nagUntil) {
        this.popText(g.x, g.y - 60, `Need ${GARAGE_PRICE} ⭐`, '#ffffff', 30);
        g.nagUntil = now + 1500;
      }
      return;
    }
    this.points -= GARAGE_PRICE;
    this.drawPoints();
    const kind = pick(choices);
    if (kind === 'armor') this.setArmor(j, ARMOR_PLATES);
    if (kind === 'big') this.makeBig(j, true);
    if (kind === 'turbo') j.turbo = true;
    const u = UPGRADES[kind];
    this.world.burst(j.x, j.y, { count: 20, color: u.color, size: [6, 14], dist: [40, 120], ms: 550, h: 20 });
    this.world.shake(150, 4);
    this.popText(j.x, j.y - 70, u.label, u.color, 42);
    // Off it goes, then pops up somewhere else (like the weapon box).
    g.moving = true;
    g.hiddenUntil = now + GARAGE_MOVE_MS;
    g.model.setEnabled(false);
    g.label.style.display = 'none';
  }

  placeGarage() {
    let x;
    let y;
    for (let tries = 0; tries < 30; tries++) {
      const a = pick(this.areas);
      x = a.x + between(170, a.w - 170);
      y = a.y + between(190, a.h - 170);
      const clear = (o) => !o || Math.hypot(o.x - x, o.y - y) > 260;
      if (this.liveJeeps().every((j) => Math.hypot(j.x - x, j.y - y) > 300) && clear(this.box) && clear(this.ship)) break;
    }
    if (!this.garage) {
      const label = el('div', 'box-label garage-label');
      label.textContent = `🔧 ${GARAGE_PRICE} ⭐`;
      this.ui.append(label);
      this.garage = { model: makeGarage(this), label, nagUntil: 0 };
      this.popText(x, y - 70, '🔧 Garage!', '#ff9f1a', 40);
    }
    const g = this.garage;
    Object.assign(g, { x, y, moving: false, hiddenUntil: 0 });
    g.model.setEnabled(true);
    g.model.position.copyFrom(this.world.at(x, y, 0));
    g.label.style.display = '';
    this.world.burst(x, y, { count: 14, color: '#ff9f1a', size: [6, 12], dist: [40, 110], ms: 500, h: 20 });
  }

  // The parts on the jeep in the space station (My Jeep): fit them to jeep j.
  fitParts(j) {
    const on = attached();
    if (on.includes('armor')) this.setArmor(j, ARMOR_PLATES);
    if (on.includes('big')) this.makeBig(j);
    if (on.includes('turbo')) j.turbo = true;
    if (on.includes('magnet')) j.magnet = true;
  }

  // 🔧 Jeep j becomes a big jeep: a bit bigger, and room for two trailers.
  makeBig(j) {
    j.big = true;
    j.model.scaling.setAll(BIG_JEEP * JEEP_SCALE);
  }

  // 🛡️ Armor: n plates (shown on the jeep's sides and front).
  setArmor(j, n) {
    j.armor = n;
    j.model.setArmor(n);
    j.hpFlash = performance.now() + HP_SHOW_MS; // (show the health bar)
  }

  // A zombie got a jeep with armor: a plate breaks off instead, the zombie
  // is knocked back, and the jeep can't be hit for a moment.
  armorHit(j, z, now) {
    this.setArmor(j, j.armor - 1);
    j.safeUntil = now + ARMOR_SAFE_MS;
    const dx = z.x - j.x;
    const dy = z.y - j.y;
    const d = Math.hypot(dx, dy) || 1;
    this.moveBy(z, z.r, dx / d * ARMOR_KNOCK, dy / d * ARMOR_KNOCK);
    this.world.burst((j.x + z.x) / 2, (j.y + z.y) / 2, { count: 12, color: '#b8c4d6', size: [6, 12], dist: [30, 90], ms: 450 });
    this.world.shake(180, 6);
    this.popText(j.x, j.y - 60, j.armor ? `🛡️ Armor! ${j.armor} left` : '🛡️ Armor gone!', '#d8e0ec', 34);
  }

  // ---------- Getting caught ----------

  // A zombie got jeep j. It's out; when no jeeps are left, the game is over.
  crash(j, zombie, now) {
    if (!j.park) { // in the jeep: the armor takes it first, then the jeep's health
      // Small zombies get run over (no bulldozer needed) - but it costs a bar.
      // Big ones and the boss just get knocked back.
      const runOver = JET_OVER.includes(zombie.kind);
      if (runOver) {
        this.world.burst(zombie.x, zombie.y, { count: 8, color: '#ffb347', size: [6, 12], dist: [30, 80], ms: 350 });
        this.hurtZombie(zombie, zombie.hits, 0, 0, now);
      }
      if (!runOver) this.ram(j, zombie, now);
      if (now < j.hitSafeUntil) return; // (just hit: this one's free)
      if (j.armor > 0 && runOver) this.armorHit(j, zombie, now);
      else if (j.armor > 0) { this.setArmor(j, j.armor - 1); this.popText(j.x, j.y - 60, j.armor ? `🛡️ Armor! ${j.armor} left` : '🛡️ Armor gone!', '#d8e0ec', 34); }
      else this.hurtJeep(j, zombie, now, { knock: false });
      j.hitSafeUntil = now + (runOver ? JEEP_HIT_SAFE_MS : RAM_HURT_MS); // (a few small ones in one go cost just the one bar)
      return;
    }
    this.playerOut(j, zombie, now);
  }

  // Jeep j is driving into a big zombie or the boss: keep pushing and it
  // gets hurt (a little at a time), and shoved along in front of the jeep.
  ram(j, z, now) {
    if (j.speed < RAM_SPEED) return;
    if (z.kind !== 'boss' && this.lastDt) {
      const k = RAM_SHOVE * this.lastDt / 1000;
      this.moveBy(z, z.r, Math.sin(j.heading) * k, -Math.cos(j.heading) * k);
    }
    if (now < (z.nextRam || 0)) return;
    z.nextRam = now + RAM_EVERY_MS;
    this.world.burst((j.x + z.x) / 2, (j.y + z.y) / 2, { count: 5, color: '#ffb347', size: [5, 10], dist: [20, 50], ms: 250, h: 20 });
    this.hurtZombie(z, RAM_DAMAGE, z.x - j.x, z.y - j.y, now);
  }

  // Player j is out (caught on foot, or the jeep's wrecked). When nobody's
  // left, the game is over.
  playerOut(j, zombie, now) {
    if (j.out) return;
    j.out = true;
    this.stopSteering(j);
    wii.rumble(wii.list()[this.jeeps.indexOf(j)], 400); // buzz the remote that was driving it
    this.world.burst((j.x + zombie.x) / 2, (j.y + zombie.y) / 2, { count: 14, color: '#7bd44a', size: [8, 18], dist: [50, 140], ms: 650 });
    this.world.burst(j.x, j.y, { count: 8, color: '#ffd84d', size: [8, 14], dist: [30, 100], ms: 500 });
    this.world.shake(350, 12);
    j.model.setEnabled(false);
    if (j.walker) j.walker.model.setEnabled(false);
    if (j.hen.model) j.hen.model.setEnabled(false);
    for (const t of this.trailers) if (t.jeep === j) this.unhitch(t, now); // its trailer stays and keeps shooting
    if (this.liveJeeps().length > 0) return; // the other jeep keeps going

    this.over = true;
    this.joinButton?.remove();
    this.timer = setTimeout(() => this.showGameOver(), 700);
  }

  showGameOver() {
    if (this.destroyed) return;
    const { W, H } = this.world;
    const box = el('div', 'winner');
    box.style.top = `${H / 2 - 70}px`;
    const title = el('div', 'winner-title');
    title.textContent = this.jeeps.length > 1 ? 'Zombies got you!' : 'Zombie got you!';
    title.style.color = '#ff4d3c';
    const sub = el('div', 'winner-sub');
    sub.textContent = `You made it to wave ${this.wave} · ⭐ ${this.points}`;
    box.append(title, sub);
    this.ui.append(box);
    button(this.ui, W / 2, H / 2 + 100, 'Play again', () => this.onRestart(),
      { width: 320, height: 90, fontSize: 44, color: '#2ecc71' });
  }
}

// ---------- The 3D pieces ----------

function makeMaterials(scene) {
  const m = (name, color, emissive = false) => {
    const mat = new BABYLON.StandardMaterial(name, scene);
    mat.diffuseColor = hex(color);
    mat.specularColor = new BABYLON.Color3(0.1, 0.1, 0.1);
    if (emissive) mat.emissiveColor = hex(color);
    return mat;
  };
  return {
    grass: m('grass', '#4f8f3a'),
    dirt: m('dirt', '#9c7a50'),
    dugDirt: m('dugDirt', '#6e4f30'),
    tuft: m('tuft', '#3f7a2e'),
    darkTuft: m('darkTuft', '#2a5a22'),
    glass: m('glass', '#9fd4ff'),
    seat: m('seat', '#5a3b22'),
    gun: m('gun', '#6b6f78'),
    gunDark: m('gunDark', '#3a3d44'),
    shield: (() => {
      const s = m('shield', '#b46bff');
      s.emissiveColor = hex('#b46bff').scale(0.25);
      s.alpha = 0.35;
      return s;
    })(),
    hole: m('hole', '#2a1a0e'),
    wood: m('wood', '#9a6a35'),
    woodDark: m('woodDark', '#5e3d1d'),
    gold: m('gold', '#ffcc33', true),
    dozer: m('dozer', '#ffb81c'),
    mine: m('mine', '#4a4f3a'),
    mineLight: m('mineLight', '#ff3020', true),
    fur: m('fur', '#7a4a22'),
    furLight: m('furLight', '#e0b07a'),
    eye: m('eye', '#1a1a1a'),
    drumRed: m('drumRed', '#d23b2b'),
    drumTop: m('drumTop', '#f5efe0'),
    trailerBed: m('trailerBed', '#4d7a3a'),
    armor: m('armor', '#9aa6b8'),
  };
}

// A grass texture drawn in code: soft lighter/darker patches, then thousands
// of little blades in different greens. It tiles seamlessly (anything drawn
// near an edge is drawn again on the opposite side).
const GRASS_TILE = 230; // one copy of the texture covers this many pixels of field

function makeGrassTexture(scene) {
  const S = 512;
  const tex = new BABYLON.DynamicTexture('grass', { width: S, height: S }, scene, true);
  const ctx = tex.getContext();
  const wrapped = (x, y, draw) => {
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) draw(x + dx, y + dy);
  };
  ctx.fillStyle = '#4c8a38';
  ctx.fillRect(0, 0, S, S);

  // Soft patches of lighter and darker grass.
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    const r = between(40, 110);
    const light = Math.random() < 0.5;
    wrapped(x, y, (px, py) => {
      const g = ctx.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, light ? 'rgba(120, 170, 80, 0.35)' : 'rgba(40, 90, 35, 0.35)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
    });
  }

  // Blades of grass.
  const blades = ['#3b7429', '#427e2f', '#4f9038', '#5a9c40', '#66a84a', '#78b252', '#86a948', '#35682a'];
  ctx.lineCap = 'round';
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    const len = between(3, 9);
    const a = between(-Math.PI, Math.PI);
    ctx.strokeStyle = pick(blades);
    ctx.lineWidth = between(1, 2.2);
    wrapped(x, y, (px, py) => {
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len);
      ctx.stroke();
    });
  }

  // A few tiny light flecks (little flowers / sunlit tips).
  for (let i = 0; i < 160; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    ctx.fillStyle = pick(['rgba(230, 240, 170, 0.7)', 'rgba(200, 230, 140, 0.6)', 'rgba(255, 255, 255, 0.45)']);
    wrapped(x, y, (px, py) => ctx.fillRect(px, py, 2, 2));
  }

  tex.update();
  tex.wrapU = BABYLON.Texture.WRAP_ADDRESSMODE;
  tex.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
  return tex;
}

// The field: plain dirt in the middle, textured grass near the trees.
// Layers from the bottom up: dirt -> grass (fades out toward the middle,
// with a ragged edge) -> dark shade under the trees -> tyre tracks -> holes.
function makeGround(game, area) {
  const { scene } = game.world;
  const { w, h } = area;
  // The sand and grass pictures are drawn once; each field gets its own
  // copy so it can repeat them the right number of times across its size.
  if (!game.sandTexture) {
    game.sandTexture = makeSandTexture(scene);
    game.grassTexture = makeGrassTexture(scene);
  }
  const sand = copyTexture(scene, game.sandTexture);
  sand.wrapU = sand.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
  sand.uScale = (w + 60) / SAND_TILE;
  sand.vScale = (h + 60) / SAND_TILE;
  const dirtMat = new BABYLON.StandardMaterial('dirt', scene);
  dirtMat.diffuseTexture = sand;
  dirtMat.specularColor = new BABYLON.Color3(0.1, 0.1, 0.1);
  area.dirtMat = dirtMat;
  // (A little bigger than the field, so neighbouring fields overlap: no seam.)
  const dirt = BABYLON.MeshBuilder.CreateGround('dirtField', { width: w + 60, height: h + 60 }, scene);
  dirt.material = dirtMat;
  dirt.position.y = -12 - area.i * 0.2; // (neighbours overlap a little: keep them from flickering)
  dirt.parent = area.node;

  // Grass layer: the grass texture repeats across it, and a second
  // "where is there grass" picture makes it fade out toward the middle.
  const grass = copyTexture(scene, game.grassTexture);
  grass.wrapU = grass.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
  grass.uScale = w / GRASS_TILE;
  grass.vScale = h / GRASS_TILE;
  const mat = new BABYLON.StandardMaterial('grassLayer', scene);
  mat.diffuseTexture = grass;
  mat.opacityTexture = makeGrassMask(scene, w, h, area.gaps);
  mat.specularColor = BABYLON.Color3.Black();
  const layer = BABYLON.MeshBuilder.CreateGround('grassLayer', { width: w, height: h }, scene);
  layer.material = mat;
  layer.position.y = -11;
  layer.alphaIndex = 1;
  layer.parent = area.node;
  area.grassMat = mat;
}

// A copy of a drawn texture (Babylon's own clone() leaves the copy blank).
function copyTexture(scene, tex) {
  const { width, height } = tex.getSize();
  const copy = new BABYLON.DynamicTexture(tex.name, { width, height }, scene, true);
  copy.getContext().drawImage(tex.getContext().canvas, 0, 0);
  copy.update();
  return copy;
}

// A path just opened in this field: redraw its grass and shade with a dirt
// track through the gap.
// Make a model this much bigger (or smaller), and hand it back.
function scaled(node, k) {
  node.scaling.setAll(k);
  return node;
}

// Dark forest all round the map (the tilted camera sees a little past the
// edge of the fields at the top of the screen).
function makeForest(game) {
  const { W, H, scene } = game.world;
  const ground = BABYLON.MeshBuilder.CreateGround('forest', { width: W * 6, height: H * 6 }, scene);
  game.forestGround = ground;
  ground.parent = game.root;
  ground.position.copyFrom(game.world.at(W, 0, -40)); // (the middle of the whole map, under the fields' dirt)
  const m = new BABYLON.StandardMaterial('forest', scene);
  m.diffuseColor = hex('#1d3a1c');
  m.specularColor = BABYLON.Color3.Black();
  ground.material = m;
  game.mats.forest = m;
}

function redrawGrass(game, area) {
  const { scene } = game.world;
  const oldMask = area.grassMat.opacityTexture;
  area.grassMat.opacityTexture = makeGrassMask(scene, area.w, area.h, area.gaps);
  oldMask.dispose();
  const oldShade = area.shadeMat.diffuseTexture;
  area.shadeMat.diffuseTexture = makeShadeTexture(scene, area.w, area.h, area.gaps);
  oldShade.dispose();
}

// Is the spot (x, y) in a field (measured from its top-left) by this path
// through its trees? `extra` widens the check a little.
function inGap(area, gap, x, y, extra) {
  const along = gap.side === 'left' || gap.side === 'right' ? y : x;
  if (Math.abs(along - gap.at) > GAP_HALF + extra) return false;
  if (gap.side === 'left') return x < 150;
  if (gap.side === 'right') return x > area.w - 150;
  if (gap.side === 'top') return y < 150;
  return y > area.h - 150;
}

// Rub out the grass (or shade) where paths go through the trees, with soft
// edges. S = picture size, w/h = field size, bx/by = how deep to rub out.
function cutPaths(ctx, S, w, h, gaps, bx, by) {
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  for (const g of gaps) {
    const vertical = g.side === 'left' || g.side === 'right';
    const len = vertical ? h : w;
    const a = S * (g.at - GAP_HALF * 0.85) / len;
    const b = S * (g.at + GAP_HALF * 0.85) / len;
    const grad = vertical ? ctx.createLinearGradient(0, a, 0, b) : ctx.createLinearGradient(a, 0, b, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.25, 'rgba(0,0,0,1)');
    grad.addColorStop(0.75, 'rgba(0,0,0,1)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    if (g.side === 'left') ctx.fillRect(0, a, bx, b - a);
    if (g.side === 'right') ctx.fillRect(S - bx, a, bx, b - a);
    if (g.side === 'top') ctx.fillRect(a, 0, b - a, by);
    if (g.side === 'bottom') ctx.fillRect(a, S - by, b - a, by);
  }
  ctx.restore();
}

// White where there's grass (the edges), see-through in the middle, with a
// ragged, natural-looking border between grass and dirt.
const GRASS_BAND = 120; // how far in from each edge the grass reaches (pixels)

function makeGrassMask(scene, W, H, gaps) {
  const S = 256;
  const bx = S * GRASS_BAND / W; // the strip's width in picture pixels, across...
  const by = S * GRASS_BAND / H; // ...and down
  const tex = new BABYLON.DynamicTexture('grassMask', { width: S, height: S }, scene, false);
  const ctx = tex.getContext();
  const sides = [
    [0, 0, 0, by], [0, S, 0, S - by],
    [0, 0, bx, 0], [S, 0, S - bx, 0],
  ];
  for (const [x0, y0, x1, y1] of sides) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.95)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
  }
  // Clumps of grass poking out into the dirt, so the border isn't a straight line.
  for (let i = 0; i < 70; i++) {
    const t = Math.random() * S;
    const side = Math.floor(Math.random() * 4);
    const d = between(0.45, 1) * (side < 2 ? bx : by);
    const x = side === 0 ? d : side === 1 ? S - d : t;
    const y = side === 2 ? d : side === 3 ? S - d : t;
    const r = between(4, 10);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  cutPaths(ctx, S, W, H, gaps, bx * 1.05, by * 1.05);
  tex.hasAlpha = true;
  tex.update();
  return tex;
}

// Sand texture (tan yellow): lots of tiny granules and a few small
// pebbles, kept subtle. Tiles seamlessly like the grass.
const SAND_TILE = 340;

function makeSandTexture(scene) {
  const S = 512;
  const tex = new BABYLON.DynamicTexture('sand', { width: S, height: S }, scene, true);
  const ctx = tex.getContext();
  const wrapped = (x, y, draw) => {
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) draw(x + dx, y + dy);
  };
  ctx.fillStyle = '#d6b97c';
  ctx.fillRect(0, 0, S, S);
  // Very soft lighter / darker patches.
  for (let i = 0; i < 18; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    const r = between(50, 120);
    const light = Math.random() < 0.5;
    wrapped(x, y, (px, py) => {
      const g = ctx.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, light ? 'rgba(240, 222, 170, 0.1)' : 'rgba(170, 135, 80, 0.08)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
    });
  }
  // Sand granules.
  const grains = ['rgba(240,222,172,0.6)', 'rgba(176,142,88,0.5)', 'rgba(222,196,140,0.5)', 'rgba(150,118,72,0.4)', 'rgba(252,240,205,0.5)'];
  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    const size = Math.random() < 0.85 ? 1 : 2;
    ctx.fillStyle = pick(grains);
    wrapped(x, y, (px, py) => ctx.fillRect(px, py, size, size));
  }
  // A few small pebbles with a light top and a dark edge.
  for (let i = 0; i < 40; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    const r = between(1.5, 3.5);
    wrapped(x, y, (px, py) => {
      ctx.fillStyle = 'rgba(140, 108, 66, 0.5)';
      ctx.beginPath(); ctx.arc(px + 0.6, py + 0.6, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(232, 214, 170, 0.75)';
      ctx.beginPath(); ctx.arc(px, py, r * 0.8, 0, Math.PI * 2); ctx.fill();
    });
  }
  tex.update();
  tex.wrapU = BABYLON.Texture.WRAP_ADDRESSMODE;
  tex.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
  return tex;
}

// Tyre tracks: the jeeps' back wheels leave dark marks in the dirt that
// slowly fade away. They're drawn on one see-through picture laid over
// the field (much cheaper than lots of little 3D pieces).
const TRACK_SCALE = 0.5;     // picture pixels per field pixel
const TRACK_FADE_EVERY = 100; // ms between fading steps
const TRACK_FADE = 0.05;     // how much the marks fade each step (all gone in ~6 seconds)

function makeTracks(game, area) {
  const { scene } = game.world;
  const { w: W, h: H } = area;
  const tw = Math.round(W * TRACK_SCALE);
  const th = Math.round(H * TRACK_SCALE);
  const tex = new BABYLON.DynamicTexture('tracks', { width: tw, height: th }, scene, false);
  tex.hasAlpha = true;
  const ctx = tex.getContext();
  ctx.clearRect(0, 0, tw, th);
  tex.update();
  const mat = new BABYLON.StandardMaterial('tracks', scene);
  mat.diffuseTexture = tex;
  mat.useAlphaFromDiffuseTexture = true;
  mat.specularColor = BABYLON.Color3.Black();
  const plane = BABYLON.MeshBuilder.CreateGround('tracks', { width: W, height: H }, scene);
  plane.material = mat;
  plane.position.y = -9.6;
  plane.alphaIndex = 3;
  plane.parent = area.node;

  let dirty = false;
  let lastFade = 0;
  let fades = 0;
  return {
    material: mat,
    // A mark from (x1, y1) to (x2, y2) in field pixels.
    mark(x1, y1, x2, y2) {
      ctx.strokeStyle = 'rgba(58, 40, 22, 0.55)';
      ctx.lineWidth = 7 * TRACK_SCALE;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1 * TRACK_SCALE, y1 * TRACK_SCALE);
      ctx.lineTo(x2 * TRACK_SCALE, y2 * TRACK_SCALE);
      ctx.stroke();
      dirty = true;
    },
    // Every frame: fade old marks a little, and send the picture to the screen if it changed.
    update(now) {
      if (now - lastFade >= TRACK_FADE_EVERY) {
        lastFade = now;
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = `rgba(0, 0, 0, ${TRACK_FADE})`;
        ctx.fillRect(0, 0, tw, th);
        ctx.restore();
        dirty = true;
        // Once a second, wipe marks that have almost faded away completely
        // (otherwise faint ghost lines hang around forever).
        if (++fades % 10 === 0) {
          const img = ctx.getImageData(0, 0, tw, th);
          const px = img.data;
          for (let i = 3; i < px.length; i += 4) if (px[i] < 26) px[i] = 0;
          ctx.putImageData(img, 0, 0);
        }
      }
      if (dirty) {
        tex.update();
        dirty = false;
      }
    },
  };
}

// A jeep: an open-top army truck-jeep, built from blocks right here: a flat
// hood with a slotted grille and round headlights, flat fenders, an open cab
// (two seats, a fold-up windscreen), and an open truck bed at the back with
// a machine gun on a post in the middle of it - room for the gun (and a
// chicken on its seat) to spin all the way round. About 100 long, its front
// pointing up the screen (+z), sitting on the ground (y = 0).
// paint = 'green' (player 1) or 'orange' (player 2).
// jeep.setDriver(color) shows a driver sitting at the wheel in a jacket of
// that colour (null: nobody in it). jeep.seatWorld() is the driver's seat,
// in the world (where a chicken sits to drive it on the Mountain).
// { gunner: true }: a chicken mans the gun (jeep.hen; jeep.henWorld() is
// where it is in the world).
const JEEP_PAINT = { green: '#5f7f3c', orange: '#d9822b' };
const DRIVER_SEAT = [-11, 24, 9]; // (on the left, like a real jeep)
const GUN_POST_Z = -28.5;          // the gun's post: the middle of the truck bed

export function makeJeep(game, paint, { gunner = false } = {}) {
  const { scene } = game.world;
  const M = game.mats;
  const jeep = new BABYLON.TransformNode('jeep', scene);
  jeep.parent = game.root;

  // Its own materials (gone when the jeep is).
  const own = [];
  const mat = (color, { alpha = 1, glow = 0, shine = 0.08 } = {}) => {
    const m = new BABYLON.StandardMaterial('jeep-' + color, scene);
    m.diffuseColor = hex(color);
    m.specularColor = new BABYLON.Color3(shine, shine, shine);
    if (glow) m.emissiveColor = hex(color).scale(glow);
    if (alpha < 1) m.alpha = alpha;
    own.push(m);
    return m;
  };
  const body = mat(JEEP_PAINT[paint] || JEEP_PAINT.green);
  const dark = mat(paint === 'orange' ? '#9c5a1a' : '#3f5a28');
  const black = mat('#1c2216');
  const seatM = mat('#cdb37a');
  const tyre = mat('#26282b');
  const lamp = mat('#fff4c2', { glow: 0.6 });
  const glass = mat('#cfe8ff', { alpha: 0.25, shine: 0.6 });
  jeep.onDisposeObservable.add(() => own.forEach((m) => m.dispose()));

  const put = (mesh, m, x, y, z, parent = jeep) => {
    mesh.material = m;
    mesh.parent = parent;
    mesh.position.set(x, y, z);
    return mesh;
  };
  const box = (w, h, d, m, x, y, z, parent) => put(BABYLON.MeshBuilder.CreateBox('jeepPart', { width: w, height: h, depth: d }, scene), m, x, y, z, parent);
  const cyl = (dia, h, m, x, y, z, parent) => put(BABYLON.MeshBuilder.CreateCylinder('jeepPart', { diameter: dia, height: h, tessellation: 18 }, scene), m, x, y, z, parent);

  // Underneath, and the bumpers. (armorParts: the bits that go grey with 🛡️ armor -
  // the back bumper and back fenders, the front fenders, the front bumper.)
  const armorParts = [[], [], []];
  box(40, 6, 96, dark, 0, 12, 0);
  armorParts[2].push(box(54, 5, 4, dark, 0, 14, 51.5));
  armorParts[0].push(box(52, 5, 4, dark, 0, 15, -51));
  // The hood and the grille (dark slots), with round headlights.
  box(38, 11, 22, body, 0, 29, 37.5);
  box(36, 21, 3, body, 0, 25, 48);
  for (let i = 0; i < 7; i++) box(2.2, 14, 1, black, -9 + i * 3, 24, 49.8);
  for (const x of [-13.5, 13.5]) {
    const light = cyl(7, 2, lamp, x, 30, 49.9);
    light.rotation.x = Math.PI / 2;
  }
  // The open cab: a floor, low sides, the dashboard in front and a wall behind the seats.
  box(46, 3, 33, body, 0, 18, 9.5);
  for (const x of [-21.5, 21.5]) box(3, 17, 33, body, x, 25, 9.5);
  box(46, 20, 3, body, 0, 26, 26.5);
  box(46, 22, 3, body, 0, 30, -7.5);
  // The truck bed: a floor, sides and a tailgate.
  box(46, 3, 41, dark, 0, 21.5, -28.5);
  for (const x of [-21.5, 21.5]) box(3, 13, 41, body, x, 28, -28.5);
  box(46, 13, 3, body, 0, 28, -49.5);
  // Flat fenders over the wheels.
  for (const x of [-25, 25]) {
    armorParts[1].push(box(11, 3, 28, body, x, 27, 34));
    armorParts[0].push(box(10, 3, 26, body, x, 36, -30));
  }
  for (const m of armorParts.flat()) m.bare = m.material;
  // The fold-up windscreen: a frame with a bit of glass, leaning back.
  const screen = new BABYLON.TransformNode('windscreen', scene);
  screen.parent = jeep;
  screen.position.set(0, 35, 26);
  screen.rotation.x = -0.2;
  for (const x of [-20, 20]) box(2, 20, 2, dark, x, 10, 0, screen);
  box(42, 2, 2, dark, 0, 20, 0, screen);
  box(38, 18, 0.6, glass, 0, 10, 0, screen);
  // Two seats in the cab.
  for (const x of [-11, 11]) {
    box(14, 4, 14, seatM, x, 21.5, 9);
    const back = box(14, 14, 3, seatM, x, 29, 1.5);
    back.rotation.x = -0.15;
  }
  // The steering wheel (on the driver's side).
  const wheelNode = new BABYLON.TransformNode('steering', scene);
  wheelNode.parent = jeep;
  wheelNode.position.set(-11, 36, 20);
  wheelNode.rotation.x = -1.0;
  put(BABYLON.MeshBuilder.CreateTorus('steer', { diameter: 11, thickness: 1.4, tessellation: 18 }, scene), black, 0, 0, 0, wheelNode);
  // A spare wheel on the tailgate.
  const spare = cyl(20, 5, tyre, 0, 28, -53.5);
  spare.rotation.x = Math.PI / 2;
  const spareHub = cyl(9, 5.6, dark, 0, 28, -53.5);
  spareHub.rotation.x = Math.PI / 2;

  // Wheels: they spin as it drives (jeep.wheels: turn them round x).
  jeep.wheels = [];
  for (const z of [34, -30]) {
    for (const x of [-25, 25]) {
      const w = new BABYLON.TransformNode('wheel', scene);
      w.parent = jeep;
      w.position.set(x, 12, z);
      const t = cyl(24, 8, tyre, 0, 0, 0, w);
      t.rotation.z = Math.PI / 2;
      const hub = cyl(12, 8.6, dark, 0, 0, 0, w);
      hub.rotation.z = Math.PI / 2;
      jeep.wheels.push(w);
    }
  }

  // The machine gun, on a post in the middle of the truck bed. It swings
  // round by itself, all the way (the game turns jeep.turret to aim; it
  // points forward to start with), over the top of the cab.
  cyl(4, 38, M.gunDark, 0, 42, GUN_POST_Z);
  const turret = new BABYLON.TransformNode('turret', scene);
  turret.parent = jeep;
  turret.position.set(0, 61, GUN_POST_Z);
  cyl(8, 4, M.gun, 0, 0, 0, turret);
  box(7, 7, 18, M.gunDark, 0, 4, 7.5, turret);
  box(3, 3, 36, M.gunDark, 0, 5, 32.5, turret);
  box(5, 5, 4, M.gun, 0, 5, 49.5, turret);
  box(7, 6, 9, dark, 6, 3, 5.5, turret); // (the ammo box)
  jeep.turret = turret;

  // The driver: sits at the wheel when someone's in it.
  const driver = makePerson(scene, '#2ec4ff', { seated: true });
  driver.parent = jeep;
  driver.position.set(...DRIVER_SEAT);
  driver.setEnabled(false);
  jeep.driver = driver;
  jeep.setDriver = (color) => {
    driver.setEnabled(!!color);
    if (color) driver.jacket.diffuseColor = hex(color);
  };
  jeep.seatWorld = () => {
    // (Brings the jeep and everything it sits in up to date first.)
    const chain = [];
    for (let n = jeep; n; n = n.parent) chain.unshift(n);
    for (const n of chain) n.computeWorldMatrix(true);
    return BABYLON.Vector3.TransformCoordinates(new BABYLON.Vector3(DRIVER_SEAT[0], DRIVER_SEAT[1] + 2, DRIVER_SEAT[2]), jeep.getWorldMatrix());
  };

  // Shield bubble (only shown with the shield potion).
  const shield = BABYLON.MeshBuilder.CreateSphere('shieldBubble', { diameter: 150, segments: 16 }, scene);
  shield.material = M.shield;
  shield.position.y = 25;
  shield.parent = jeep;
  shield.setEnabled(false);
  jeep.shield = shield;

  // Bulldozer blade on the front (only shown with the bulldozer potion):
  // a wide yellow blade with a dark edge, held on by two arms.
  const blade = new BABYLON.TransformNode('blade', scene);
  blade.parent = jeep;
  const plate = BABYLON.MeshBuilder.CreateBox('bladePlate', { width: 104, height: 30, depth: 9 }, scene);
  plate.material = M.dozer;
  plate.position.set(0, 16, 64);
  plate.rotation.x = -0.25; // tipped forward a little
  plate.parent = blade;
  const edge = BABYLON.MeshBuilder.CreateBox('bladeEdge', { width: 106, height: 6, depth: 11 }, scene);
  edge.material = M.gunDark;
  edge.position.set(0, 3, 67);
  edge.parent = blade;
  for (const x of [-26, 26]) {
    const arm = BABYLON.MeshBuilder.CreateBox('bladeArm', { width: 7, height: 7, depth: 26 }, scene);
    arm.material = M.gun;
    arm.position.set(x, 16, 50);
    arm.parent = blade;
  }
  blade.setEnabled(false);
  jeep.blade = blade;

  // 🛡️ Armor: with n plates the fenders and bumpers are armored (grey). Each
  // hit takes one off, and that bit goes back to the jeep's own colour.
  jeep.setArmor = (n) => armorParts.forEach((ms, i) => ms.forEach((m) => { m.material = i < n ? M.armor : m.bare; }));

  // A chicken mans the gun 🐔: it sits on a little seat on an arm off the
  // gun's post, its head just over the gun, and spins round with it.
  if (gunner) {
    box(3, 3, 11, body, 0, -13, -5.5, turret);
    box(11, 2.5, 11, body, 0, -13, -11, turret);
    const hen = makeHen(scene);
    hen.parent = turret;
    hen.position.set(0, -11.75, -11);
    hen.scaling.setAll(0.85);
    jeep.hen = hen;
    jeep.henWorld = () => {
      const chain = [];
      for (let n = hen; n; n = n.parent) chain.unshift(n);
      for (const n of chain) n.computeWorldMatrix(true);
      return hen.getAbsolutePosition().clone();
    };
  }
  return jeep;
}

// Trees (Kenney Graveyard Kit pines) all round the edge of the field, half
// off the screen so just their tops peek in. Two rows: big ones on the
// outside, smaller ones in front. Each tree gets its own shade of green
// so the forest looks natural instead of copy-pasted.
const TREE_GREENS = [
  '#3f7d3a', // mid green
  '#2f6a35', // deep green
  '#4f9045', // fresh light green
  '#26592e', // dark pine
  '#5a9440', // yellowy green
  '#3a7a55', // blue-green
];

function makeBorderTrees(game, area) {
  const { w: W, h: H } = area;
  const kinds = ['pine', 'pine', 'pineCrooked']; // mostly straight pines
  const spots = [];
  const ring = (inset, step, size) => {
    for (let x = -30; x <= W + 30; x += step) {
      spots.push([x + between(-14, 14), inset + between(-10, 10), size]);
      spots.push([x + between(-14, 14), H - inset + between(-10, 10), size]);
    }
    for (let y = step / 2; y <= H - step / 2; y += step) {
      spots.push([inset + between(-10, 10), y + between(-14, 14), size]);
      spots.push([W - inset + between(-10, 10), y + between(-14, 14), size]);
    }
  };
  ring(-8, 58, [95, 130]); // outer row: big trees, mostly off screen
  ring(26, 74, [60, 85]);  // inner row: smaller trees in front
  // One plain green material per shade (shared by all trees of that shade).
  // The Kenney texture has brown and orange rims, so we drop it: all green.
  if (!game.treeMats) {
    game.treeMats = TREE_GREENS.map((color) => {
      const m = new BABYLON.StandardMaterial('tree-' + color, game.world.scene);
      m.diffuseColor = hex(color);
      m.specularColor = new BABYLON.Color3(0.05, 0.05, 0.05);
      return m;
    });
  }
  const shades = game.treeMats;
  for (const [x, y, [small, big]] of spots) {
    const tree = game.world.spawn(pick(kinds), between(small, big));
    tree.parent = area.node;
    tree.position.copyFrom(fieldSpot(W, H, x, y, 30));
    area.trees.push({ node: tree, x, y });
    tree.rotation.y = Math.random() * Math.PI * 2;
    const shade = pick(shades);
    for (const mesh of tree.getChildMeshes()) {
      const old = mesh.material;
      mesh.material = shade;
      if (old) old.dispose();
    }
  }
}

// Darker grass right under the trees, fading out toward the middle
// (like the shade under a forest edge).
function makeEdgeShade(game, area) {
  const { scene } = game.world;
  const { w: W, h: H } = area;
  const mat = new BABYLON.StandardMaterial('edgeShade', scene);
  mat.diffuseTexture = makeShadeTexture(scene, W, H, area.gaps);
  mat.useAlphaFromDiffuseTexture = true;
  mat.specularColor = BABYLON.Color3.Black();
  const plane = BABYLON.MeshBuilder.CreateGround('edgeShade', { width: W, height: H }, scene);
  plane.material = mat;
  plane.position.y = -10.3; // just above the grass layer
  plane.alphaIndex = 2;
  plane.parent = area.node;
  area.shadeMat = mat;

  // Darker grass tufts near the edges (cleared away if a path opens there).
  for (let i = 0; i < 60; i++) {
    const side = Math.floor(Math.random() * 4);
    const d = between(10, GRASS_BAND * 0.7);
    const x = side === 0 ? d : side === 1 ? W - d : between(0, W);
    const y = side === 2 ? d : side === 3 ? H - d : between(0, H);
    if (side < 2 && (y < 0 || y > H)) continue;
    const tuft = BABYLON.MeshBuilder.CreateCylinder('tuft', { diameterTop: 0, diameterBottom: between(12, 22), height: 16, tessellation: 5 }, scene);
    tuft.material = game.mats.darkTuft;
    tuft.position.copyFrom(fieldSpot(W, H, x, y, -3));
    tuft.parent = area.node;
    area.tufts.push({ mesh: tuft, x, y });
  }
}

function makeShadeTexture(scene, W, H, gaps) {
  const tex = new BABYLON.DynamicTexture('edgeShade', { width: 256, height: 256 }, scene, false);
  const ctx = tex.getContext();
  const dark = 'rgba(28, 70, 24, ';
  const bx = 256 * GRASS_BAND * 0.8 / W; // the shade stays inside the grass strip
  const by = 256 * GRASS_BAND * 0.8 / H;
  const sides = [
    [0, 0, 0, by], [0, 256, 0, 256 - by],
    [0, 0, bx, 0], [256, 0, 256 - bx, 0],
  ];
  for (const [x0, y0, x1, y1] of sides) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, dark + '0.9)');
    g.addColorStop(0.5, dark + '0.45)');
    g.addColorStop(1, dark + '0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }
  cutPaths(ctx, 256, W, H, gaps, bx * 1.1, by * 1.1);
  tex.hasAlpha = true;
  tex.update();
  return tex;
}

// A spot in a field, measured from that field's own middle (for things
// that belong to one field and sit inside its node).
function fieldSpot(W, H, x, y, h) {
  return new BABYLON.Vector3(x - W / 2, h, H / 2 - y);
}

// A hole in the ground: a dark pit with a ring of dug-up dirt round it.
// Starts closed (scale 0); the game opens it up. Later the pit (hole.pit)
// fills in, then the dirt ring and clumps slowly fade away.
function makeHole(game, x, y) {
  const { scene } = game.world;
  const hole = new BABYLON.TransformNode('hole', scene);
  hole.parent = game.root;
  hole.position.copyFrom(game.world.at(x, y, -9));
  const ring = BABYLON.MeshBuilder.CreateCylinder('holeRing', { diameter: 86, height: 4, tessellation: 12 }, scene);
  ring.material = game.mats.dugDirt;
  ring.parent = hole;
  const pit = BABYLON.MeshBuilder.CreateCylinder('pit', { diameter: 60, height: 2, tessellation: 12 }, scene);
  pit.material = game.mats.hole;
  pit.position.y = 2.5;
  pit.parent = hole;
  hole.pit = pit;
  // A few clumps of dirt thrown out round the edge.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.random() * 0.5;
    const clump = BABYLON.MeshBuilder.CreateBox('clump', { size: between(8, 14) }, scene);
    clump.material = game.mats.dugDirt;
    clump.position.set(Math.cos(a) * 48, 3, Math.sin(a) * 48);
    clump.rotation.y = Math.random() * Math.PI;
    clump.parent = hole;
  }
  hole.scaling.set(0, 1, 0);
  return hole;
}

// A potion bottle: round glowing body, glass neck, cork. Lies on the grass.
function makePotion(game, color) {
  const { scene } = game.world;
  const bottle = new BABYLON.TransformNode('potion', scene);
  bottle.parent = game.root;
  const liquid = new BABYLON.StandardMaterial('potion-' + color, scene);
  liquid.diffuseColor = hex(color);
  liquid.emissiveColor = hex(color).scale(0.2);
  const body = BABYLON.MeshBuilder.CreateSphere('potionBody', { diameter: 30, segments: 10 }, scene);
  body.material = liquid;
  body.parent = bottle;
  const neck = BABYLON.MeshBuilder.CreateCylinder('potionNeck', { diameter: 11, height: 16, tessellation: 10 }, scene);
  neck.material = game.mats.glass;
  neck.rotation.x = Math.PI / 2;
  neck.position.set(0, 4, 19);
  neck.parent = bottle;
  const cork = BABYLON.MeshBuilder.CreateCylinder('potionCork', { diameter: 12, height: 7, tessellation: 10 }, scene);
  cork.material = game.mats.seat;
  cork.rotation.x = Math.PI / 2;
  cork.position.set(0, 4, 29);
  cork.parent = bottle;
  // The bottle's own colour is disposed with it (glass and cork are shared).
  bottle.onDisposeObservable.add(() => liquid.dispose());
  return bottle;
}

// A land mine: a flat dark-green disc with a blinking red light on top.
function makeMine(game) {
  const { scene } = game.world;
  const mine = new BABYLON.TransformNode('mine', scene);
  mine.parent = game.root;
  const disc = BABYLON.MeshBuilder.CreateCylinder('mineDisc', { diameter: 32, height: 7, tessellation: 14 }, scene);
  disc.material = game.mats.mine;
  disc.position.y = 3.5;
  disc.parent = mine;
  const cap = BABYLON.MeshBuilder.CreateCylinder('mineCap', { diameter: 16, height: 4, tessellation: 12 }, scene);
  cap.material = game.mats.gunDark;
  cap.position.y = 9;
  cap.parent = mine;
  const light = BABYLON.MeshBuilder.CreateSphere('mineLight', { diameter: 7, segments: 6 }, scene);
  light.material = game.mats.mineLight;
  light.position.y = 12;
  light.parent = mine;
  mine.light = light;
  return mine;
}

// The weapon box: a wooden crate with dark bands and a glowing gold lid.
function makeBox(game) {
  const { scene } = game.world;
  const M = game.mats;
  const box = new BABYLON.TransformNode('weaponBox', scene);
  box.parent = game.root;
  const crate = BABYLON.MeshBuilder.CreateBox('crate', { width: 64, height: 42, depth: 64 }, scene);
  crate.material = M.wood;
  crate.position.y = 21;
  crate.parent = box;
  for (const x of [-22, 22]) {
    const band = BABYLON.MeshBuilder.CreateBox('band', { width: 8, height: 43, depth: 66 }, scene);
    band.material = M.woodDark;
    band.position.set(x, 21, 0);
    band.parent = box;
  }
  const lid = BABYLON.MeshBuilder.CreateBox('lid', { width: 68, height: 6, depth: 68 }, scene);
  lid.material = M.gold;
  lid.position.y = 45;
  lid.parent = box;
  return box;
}

// The drum monkey: a little brown monkey in a red fez, sitting behind a
// red drum. We look straight down on it, so what shows is the top of its
// head and fez, its ears, its arms (they swing in to hit the drum and to
// clap), the drum skin and a curly tail.
//   .body  - everything that sways to the beat
//   .arms  - [{ node, side: 'left' | 'right', dir }] (rotation.y swings them in)
//   .drumTop, .fuse - the drum skin (jumps when hit) and the fizzing fuse on its fez
function makeMonkey(game) {
  const { scene } = game.world;
  const M = game.mats;
  const monkey = new BABYLON.TransformNode('monkey', scene);
  monkey.parent = game.root;
  monkey.rotation.y = Math.PI; // its drum toward the bottom of the screen
  const body = new BABYLON.TransformNode('monkeyBody', scene);
  body.parent = monkey;
  const part = (mesh, mat, x, y, z, parent = body) => {
    mesh.material = mat;
    mesh.parent = parent;
    mesh.position.set(x, y, z);
    return mesh;
  };
  const ball = (name, d) => BABYLON.MeshBuilder.CreateSphere(name, { diameter: d, segments: 10 }, scene);
  part(ball('monkeyTorso', 34), M.fur, 0, 18, 0).scaling.y = 1.1;
  part(ball('monkeyBelly', 22), M.furLight, 0, 18, 9);
  part(ball('monkeyHead', 30), M.fur, 0, 44, 0);
  part(ball('monkeyMuzzle', 18), M.furLight, 0, 42, 12).scaling.y = 0.8;
  for (const x of [-16, 16]) {
    part(ball('monkeyEar', 13), M.fur, x, 46, -2).scaling.z = 0.6;
    part(ball('monkeyEarIn', 8), M.furLight, x * 1.08, 47, -1).scaling.z = 0.5;
  }
  for (const x of [-6, 6]) part(ball('monkeyEye', 6), M.eye, x, 52, 10);
  // Fez with a fizzing fuse on top.
  part(BABYLON.MeshBuilder.CreateCylinder('fez', { diameterTop: 11, diameterBottom: 15, height: 10, tessellation: 14 }, scene), M.drumRed, 0, 61, -2);
  const fuse = part(ball('fuse', 5), M.gold, 0, 67, -2);
  // A curly tail out the back (a flat ring, so it shows from above).
  part(BABYLON.MeshBuilder.CreateTorus('monkeyTail', { diameter: 18, thickness: 4, tessellation: 16 }, scene), M.fur, 6, 6, -24);
  // The drum: red sides, a gold rim and a pale skin on top.
  part(BABYLON.MeshBuilder.CreateCylinder('drum', { diameter: 30, height: 16, tessellation: 18 }, scene), M.drumRed, 0, 8, 30);
  part(BABYLON.MeshBuilder.CreateTorus('drumRim', { diameter: 30, thickness: 3, tessellation: 20 }, scene), M.gold, 0, 16, 30);
  const drumTop = part(BABYLON.MeshBuilder.CreateCylinder('drumTop', { diameter: 27, height: 2, tessellation: 18 }, scene), M.drumTop, 0, 16.5, 30);
  // Arms: each one swings from its shoulder. Out to the side at rest;
  // turned forward over the drum to hit it (or to clap).
  const arms = [];
  for (const [side, x] of [['left', -1], ['right', 1]]) {
    const node = new BABYLON.TransformNode('monkeyShoulder', scene);
    node.parent = body;
    node.position.set(x * 14, 28, 4);
    const arm = part(BABYLON.MeshBuilder.CreateCylinder('monkeyArm', { diameter: 8, height: 24, tessellation: 8 }, scene), M.fur, x * 12, 0, 0, node);
    arm.rotation.z = Math.PI / 2;
    part(ball('monkeyHand', 11), M.furLight, x * 25, 0, 0, node);
    // (Turning about the up axis: the left arm swings forward with +, the right with -.)
    arms.push({ node, side, dir: -x });
  }
  monkey.scaling.setAll(1.6);
  Object.assign(monkey, { body, arms, drumTop, fuse });
  return monkey;
}

// The garage pad 🔧: a concrete pad with a glowing orange ring and a big
// spinning wrench over it.
function makeGarage(game) {
  const { scene } = game.world;
  const M = game.mats;
  const node = new BABYLON.TransformNode('garage', scene);
  node.parent = game.root;
  const pad = BABYLON.MeshBuilder.CreateCylinder('garagePad', { diameter: 130, height: 4, tessellation: 32 }, scene);
  pad.material = M.gunDark;
  pad.parent = node;
  pad.position.y = 2;
  const ring = BABYLON.MeshBuilder.CreateTorus('garageRing', { diameter: 150, thickness: 6, tessellation: 40 }, scene);
  ring.material = glowMaterial(scene, '#ff9f1a');
  ring.parent = node;
  ring.position.y = 4;
  node.ring = ring;
  // The wrench: a handle, and a C-shaped head at each end.
  const wrench = new BABYLON.TransformNode('wrench', scene);
  wrench.parent = node;
  wrench.position.y = 40;
  const steel = glowMaterial(scene, '#ffd9a0');
  const handle = BABYLON.MeshBuilder.CreateBox('wrench', { width: 10, height: 6, depth: 70 }, scene);
  handle.material = steel;
  handle.parent = wrench;
  for (const end of [-1, 1]) {
    const head = BABYLON.MeshBuilder.CreateTorus('wrench', { diameter: 26, thickness: 7, tessellation: 16, arc: 0.7 }, scene);
    head.material = steel;
    head.parent = wrench;
    head.position.z = end * 38;
    head.rotation.y = end > 0 ? 0 : Math.PI;
  }
  node.wrench = wrench;
  return node;
}

// A turret trailer: a green flatbed on two wheels, a tow bar out the front
// (+z) to the jeep's tow ball, and a gun turret like the jeep's on top.
export function makeTrailer(game) {
  const { scene } = game.world;
  const M = game.mats;
  const trailer = new BABYLON.TransformNode('trailer', scene);
  trailer.parent = game.root;
  const part = (mesh, mat, x, y, z, parent = trailer) => {
    mesh.material = mat;
    mesh.parent = parent;
    mesh.position.set(x, y, z);
    return mesh;
  };
  part(BABYLON.MeshBuilder.CreateBox('trailerBed', { width: 54, height: 8, depth: 62 }, scene), M.trailerBed, 0, 18, 0);
  for (const x of [-26, 26]) {
    part(BABYLON.MeshBuilder.CreateBox('trailerRail', { width: 4, height: 8, depth: 62 }, scene), M.gunDark, x, 25, 0);
    part(BABYLON.MeshBuilder.CreateCylinder('trailerWheel', { diameter: 26, height: 10, tessellation: 16 }, scene), M.gunDark, x * 1.25, 13, -4)
      .rotation.z = Math.PI / 2;
  }
  // Tow bar from the front of the bed to the tow ball (at TOW_LENGTH).
  const bar = part(BABYLON.MeshBuilder.CreateBox('towBar', { width: 6, height: 5, depth: TOW_LENGTH - 28 }, scene), M.gun, 0, 16, (TOW_LENGTH + 28) / 2);
  bar.rotation.x = 0.08;
  part(BABYLON.MeshBuilder.CreateSphere('towCup', { diameter: 10, segments: 8 }, scene), M.gunDark, 0, 14, TOW_LENGTH);
  // The gun turret (the game turns it to aim).
  const turret = new BABYLON.TransformNode('trailerTurret', scene);
  turret.parent = trailer;
  turret.position.set(0, 26, -4);
  part(BABYLON.MeshBuilder.CreateCylinder('turretBase', { diameter: 28, height: 8, tessellation: 16 }, scene), M.gun, 0, 0, 0, turret);
  part(BABYLON.MeshBuilder.CreateBox('turretTop', { width: 17, height: 10, depth: 18 }, scene), M.gunDark, 0, 8, 0, turret);
  for (const x of [-4, 4]) { // two barrels: it's a proper gun turret
    part(BABYLON.MeshBuilder.CreateBox('barrel', { width: 4, height: 4, depth: 34 }, scene), M.gunDark, x, 9, 22, turret);
  }
  trailer.turret = turret;
  return trailer;
}

// ---------- A chicken ----------

// A little white chicken (in jeep sizes: about 30 tall), facing +z.
export function makeHen(scene) {
  const node = new BABYLON.TransformNode('hen', scene);
  const own = [];
  const mat = (c) => {
    const m = new BABYLON.StandardMaterial('hen-' + c, scene);
    m.diffuseColor = hex(c);
    m.specularColor = new BABYLON.Color3(0.05, 0.05, 0.05);
    own.push(m);
    return m;
  };
  node.onDisposeObservable.add(() => own.forEach((m) => m.dispose()));
  const white = mat('#f6f2ea');
  const red = mat('#e0322a');
  const yellow = mat('#f2a524');
  const black = mat('#1a1a1a');
  const put = (mesh, m, x, y, z) => {
    mesh.material = m;
    mesh.parent = node;
    mesh.position.set(x, y, z);
    return mesh;
  };
  put(BABYLON.MeshBuilder.CreateSphere('henBody', { diameter: 18, segments: 10 }, scene), white, 0, 13, 0).scaling.set(0.85, 0.9, 1.15);
  put(BABYLON.MeshBuilder.CreateSphere('henTail', { diameter: 10, segments: 6 }, scene), white, 0, 18, -9).scaling.set(0.5, 1.1, 0.6);
  put(BABYLON.MeshBuilder.CreateSphere('henHead', { diameter: 10, segments: 8 }, scene), white, 0, 24, 6);
  put(BABYLON.MeshBuilder.CreateBox('comb', { width: 1.5, height: 4, depth: 5 }, scene), red, 0, 29.5, 6);
  put(BABYLON.MeshBuilder.CreateSphere('wattle', { diameter: 2.6, segments: 4 }, scene), red, 0, 20.5, 10);
  const beak = put(BABYLON.MeshBuilder.CreateCylinder('beak', { diameterTop: 0, diameterBottom: 3.2, height: 4.5, tessellation: 6 }, scene), yellow, 0, 23.5, 12);
  beak.rotation.x = Math.PI / 2;
  for (const x of [-3, 3]) put(BABYLON.MeshBuilder.CreateSphere('eye', { diameter: 1.6, segments: 4 }, scene), black, x, 25.5, 10);
  for (const x of [-2.5, 2.5]) put(BABYLON.MeshBuilder.CreateBox('leg', { width: 1.6, height: 6, depth: 1.6 }, scene), yellow, x, 3, 0);
  return node;
}

// ---------- People ----------

// A little person (in jeep sizes: about 60 tall standing), facing +z.
//   seated: sitting down (its middle is the seat), hands on the wheel.
//   standing: on its feet (its middle is between the feet), with a jetpack
//   on its back. person.legs / person.arms swing (turn them round x);
//   person.flame is the jetpack's flame.
// person.jacket is its jacket's material (change the colour to recolour it).
export function makePerson(scene, color, { seated = false } = {}) {
  const node = new BABYLON.TransformNode('person', scene);
  const own = [];
  const mat = (c, shine = 0.1) => {
    const m = new BABYLON.StandardMaterial('person-' + c, scene);
    m.diffuseColor = hex(c);
    m.specularColor = new BABYLON.Color3(shine, shine, shine);
    own.push(m);
    return m;
  };
  node.onDisposeObservable.add(() => own.forEach((m) => m.dispose()));
  const jacket = mat(color);
  const skin = mat('#f0c39a');
  const pants = mat('#4b3a2a');
  const metal = mat('#8a8f9c', 0.5);
  node.jacket = jacket;
  const put = (mesh, m, x, y, z, parent = node) => {
    mesh.material = m;
    mesh.parent = parent;
    mesh.position.set(x, y, z);
    return mesh;
  };
  // An arm or a leg: hangs down from a pivot (turn the pivot to swing it).
  const limb = (m, x, y, z, len, w) => {
    const pivot = new BABYLON.TransformNode('limb', scene);
    pivot.parent = node;
    pivot.position.set(x, y, z);
    put(BABYLON.MeshBuilder.CreateBox('limb', { width: w, height: len, depth: w }, scene), m, 0, -len / 2, 0, pivot);
    return pivot;
  };
  const hips = seated ? 0 : 24;
  put(BABYLON.MeshBuilder.CreateCapsule('body', { radius: 7, height: 24, tessellation: 10 }, scene), jacket, 0, hips + 11, 0);
  put(BABYLON.MeshBuilder.CreateSphere('head', { diameter: 13, segments: 10 }, scene), skin, 0, hips + 29, 0.6);
  put(BABYLON.MeshBuilder.CreateSphere('hair', { diameter: 13.6, segments: 10, slice: 0.55 }, scene), pants, 0, hips + 30, -0.4);
  node.arms = [-9, 9].map((x) => limb(jacket, x, hips + 20, 0, 17, 4));
  if (seated) {
    // Thighs forward along the seat, shins down into the footwell, hands on the wheel.
    for (const x of [-3.5, 3.5]) {
      put(BABYLON.MeshBuilder.CreateBox('thigh', { width: 5, height: 5, depth: 15 }, scene), pants, x, 1, 7);
      put(BABYLON.MeshBuilder.CreateBox('shin', { width: 5, height: 12, depth: 5 }, scene), pants, x, -4, 14);
    }
    node.arms.forEach((a, i) => {
      a.rotation.x = -0.85;              // forward and down...
      a.rotation.z = i ? -0.3 : 0.3;     // ...and in a bit, to the wheel
    });
    node.legs = [];
  } else {
    node.legs = [-3.6, 3.6].map((x) => limb(pants, x, hips, 0, 24, 5));
    put(BABYLON.MeshBuilder.CreateBox('pack', { width: 11, height: 17, depth: 7 }, scene), metal, 0, hips + 12, -10);
    const flame = put(BABYLON.MeshBuilder.CreateCylinder('jet', { diameterTop: 7, diameterBottom: 0, height: 18, tessellation: 10 }, scene),
      glowMaterial(scene, '#ff9a2e'), 0, hips - 6, -10);
    flame.setEnabled(false);
    node.flame = flame;
    // A gun held out in front (node.turret: the game turns it to aim).
    const gun = new BABYLON.TransformNode('gun', scene);
    gun.parent = node;
    gun.position.set(9, hips + 18, 17); // (in the right hand: the game moves it with the arm)
    put(BABYLON.MeshBuilder.CreateBox('gunBody', { width: 4, height: 5, depth: 9 }, scene), metal, 0, 0, 2, gun);
    put(BABYLON.MeshBuilder.CreateBox('gunBarrel', { width: 2.4, height: 2.4, depth: 12 }, scene), pants, 0, 1, 10, gun);
    node.turret = gun;
  }
  return node;
}

// ---------- Zombie models (Kenney) ----------
//
//   slow - Kenney Survivors zombie, skin A. Shuffles: its run animation, slowed right down.
//   fast - Kenney Survivors zombie, skin C. Sprints: the run animation at full speed.
//   boss - Kenney Graveyard Kit zombie, made huge. Stomps along with its walk animation.

const ZOMBIE_MODELS = {
  slow: { model: 'zombieA', height: 112, anim: 'run', animSpeed: 0.45, shadow: 22 },
  fast: { model: 'zombieC', height: 106, anim: 'run', animSpeed: 1.2, shadow: 20 },
  boss: { model: 'boss', height: 210, anim: 'walk', animSpeed: 0.9, shadow: 52 },
  // big - the boss's model at half its size, tinted a bit red so it doesn't look like the boss.
  big: { model: 'boss', height: 105, anim: 'walk', animSpeed: 1.1, shadow: 30, tint: new BABYLON.Color3(1.2, 0.78, 0.72) },
};

let shadowMaterial = null;

// (Also used by Mountain Climb - game just needs .world and .root.)
export function makeZombie(game, kind = 'slow') {
  const { scene } = game.world;
  const info = ZOMBIE_MODELS[kind];
  const z = new BABYLON.TransformNode('zombie', scene);
  z.parent = game.root;

  const body = game.world.spawn(info.model, info.height, { by: 'height' });
  z.armPoses = armsForward(body, ARM_RIGS[info.model]);
  z.armPhase = Math.random() * Math.PI * 2;
  body.parent = z;
  if (info.tint) paintModel(body, (c) => c.multiply(info.tint));

  // Soft shadow on the ground.
  if (!shadowMaterial || shadowMaterial.getScene() !== scene || shadowMaterial.isDisposed?.()) {
    shadowMaterial = new BABYLON.StandardMaterial('z-shadow', scene);
    shadowMaterial.diffuseColor = BABYLON.Color3.Black();
    shadowMaterial.specularColor = BABYLON.Color3.Black();
    shadowMaterial.alpha = 0.3;
  }
  const shadow = BABYLON.MeshBuilder.CreateDisc('zshadow', { radius: info.shadow, tessellation: 16 }, scene);
  shadow.rotation.x = Math.PI / 2;
  shadow.position.y = 0.6;
  shadow.material = shadowMaterial;
  shadow.parent = z;
  z.shadow = shadow;

  // Play one of its animations on a loop (and stop the others).
  z.play = (name, speed = 1) => {
    for (const [n, g] of Object.entries(body.anims)) {
      if (n === name) g.start(true, speed);
      else g.stop();
    }
  };
  z.walk = () => z.play(info.anim, info.animSpeed);
  z.play('idle');
  return z;
}

// The classic zombie pose: both arms stretched straight out in front.
// We take the arms out of the walk/run animations (the legs and body keep
// moving) and turn each upper arm to point forward, a little downward.
//   anim  - which animated parts are arms
//   arms  - [upper arm, the part it points at] for each side
//           (just [arm] when the arm is one solid piece)
//   droop - how far below level the arms point
const ARM_BOB = 0.22;          // how far the arms swing up and down
const ARM_BOB_SPEED = { slow: 4, fast: 9, big: 3.5, boss: 3 }; // how quickly (bigger = faster)

const SURVIVOR_ARMS = {
  anim: /^(Left|Right)(Shoulder|Arm|ForeArm|Hand)/,
  arms: [['LeftArm', 'LeftForeArm'], ['RightArm', 'RightForeArm']],
  droop: 0.25,
  spread: 0.22,
};
const ARM_RIGS = {
  zombieA: SURVIVOR_ARMS,
  zombieC: SURVIVOR_ARMS,
  boss: { anim: /^arm-(left|right)$/, arms: [['arm-left'], ['arm-right']], droop: 0.15, spread: 0.28 },
};

function armsForward(body, rig) {
  for (const group of Object.values(body.anims)) {
    for (const t of [...group.targetedAnimations]) {
      if (rig.anim.test(t.target.name)) group.removeTargetedAnimation(t.animation);
    }
  }
  const all = body.getDescendants(false);
  all.forEach((n) => n.computeWorldMatrix?.(true));
  const poses = [];
  rig.arms.forEach(([armName, tipName], i) => {
    const arm = all.find((n) => n.name === armName);
    if (!arm) return;
    const side = i === 0 ? -1 : 1; // left arm is on the -x side (the model faces +z)
    // Which way the arm points now, measured in its parent's space...
    const rot = arm.rotationQuaternion || BABYLON.Quaternion.FromEulerVector(arm.rotation);
    const tip = tipName
      ? all.find((n) => n.name === tipName).position
      : arm.getBoundingInfo().boundingBox.center;
    const now = tip.applyRotationQuaternion(rot).normalize();
    const parentInverse = arm.parent.getWorldMatrix().clone().invert();
    // ...turned to point forward (a little out to the side), once raised and once lowered.
    const aim = (droop) => {
      const forward = new BABYLON.Vector3(side * rig.spread, -droop, 1).normalize();
      const want = BABYLON.Vector3.TransformNormal(forward, parentInverse).normalize();
      const turn = new BABYLON.Quaternion();
      BABYLON.Quaternion.FromUnitVectorsToRef(now, want, turn);
      return turn.multiply(rot);
    };
    const high = aim(rig.droop - ARM_BOB);
    const low = aim(rig.droop + ARM_BOB);
    arm.rotationQuaternion = high.clone();
    poses.push({ arm, high, low, side });
  });
  return poses;
}

// Put a zombie in place (its own animation does the walking), and bob its
// arms up and down - left and right taking turns, quicker for fast zombies.
function placeZombie(game, z) {
  z.model.position.copyFrom(game.world.at(z.x, z.y, -10));
  bobZombieArms(z.model, z.kind);
}

// The arms bobbing up and down (also used by Mountain Climb).
export function bobZombieArms(model, kind) {
  const t = performance.now() / 1000 * ARM_BOB_SPEED[kind] + model.armPhase;
  for (const p of model.armPoses) {
    const k = (Math.sin(t + (p.side > 0 ? Math.PI : 0)) + 1) / 2;
    BABYLON.Quaternion.SlerpToRef(p.low, p.high, k, p.arm.rotationQuaternion);
  }
}

// How fast a fast zombie runs in this wave.
function fastSpeed(wave) {
  return Math.min(FAST_SPEED_MAX, FAST_SPEED + FAST_SPEED_PER_WAVE * (wave - 1));
}

function between(a, b) {
  return a + Math.random() * (b - a);
}

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}
