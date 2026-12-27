// A landing site's numbers (S213): the dock (the ship's spot, its circles and parking squares), the jeep, the trailer,
// the crates and the chickens round them, and the station's own buildings where they stand by default (ground units, the player is
// about 60 tall). The station is the first site; a planet's site moves the ship's spot and leaves out what it has not built.
// Change the layout here, never in the code.
import { SIZE as JEEP } from '../jeep.js';
import { BAY, SHELL } from '../ship/blue-ship.js';
import { HIT_MS } from '../../core/damage.js';
import { CARGO_SCALE, SHUTTLE_CELL } from '../../core/shuttle.js';

const CELL = SHUTTLE_CELL, k = CELL / 40;
const SHIP = { x: 520, z: 220, y: 30, cell: CELL, nose: SHELL.nose.to * k + 25, lift: 70 };
const rampRun = Math.sqrt((BAY.ramp * k) ** 2 - (SHIP.y + BAY.hinge * k) ** 2);

export const TUNING = Object.freeze({
  // The room, and its walls: the back and side walls stand tall so it feels like looking into a room of the station; the
  // front is a low lip so you can see in (S113). Pinch zooms out to the farthest distance to see the whole room.
  room: { width: 1500, depth: 1100, wall: 70, tall: 420 },
  // (distance: where the view starts; flying: how far it may pull back while he flies the ship, S174)
  camera: { distance: 520, closest: 220, farthest: 1900, flying: 4200 },
  start: { x: 0, z: -120 },
  // (nose: how far in front of the ship's middle he stands to climb in at its front, S129)
  // (cell: a grid square of the ship, 88 so a jeep fits inside its cargo bay, S137; lift: how far it rises when he is aboard, as if
  // leaving, S145)
  ship: SHIP,
  // The ship's slots (S142): pads on either side of the jeep's parking square behind the cargo opening, alternating left and right,
  // gap apart (one grid square each); stand: how far beside a pad he stands to use it; ramp: how far the cargo ramp reaches behind
  // the tail (the square starts past it); fit: how big a crate or hen is on a pad, so it sits inside the circle.
  slots: { gap: 50, pad: 44, stand: 50, ramp: rampRun, fit: CARGO_SCALE },
  // A crate on the floor (S111): how far off he stands to pick one up, and how wide a solid it is.
  crate: { r: 20 },
  inspection: { pad: 36, gap: 44, offset: 52 },
  // The jeep (S139): how big a solid it is, how far from it he climbs out, its chicken's rank (a veteran: it can drive, S183),
  // how fast it drives into and out of the ship, and its parking square behind the ship (how wide and long, how far past the
  // circles, how near it snaps to it when moved with the force).
  jeep: { solid: 40, exit: 60, speed: 130, spotW: Math.ceil(JEEP.w) + 2, spotD: Math.ceil(JEEP.l) + 2, spotGap: 2, snap: 130 },
  stationParking: { x: -52, z: -100, turn: 0 },
  trailerParking: { x: 72, z: -260, turn: 0, w: 84, d: 84 },
  tractorParking: { x: 300, z: -380, turn: 0, w: 70, d: 72 }, // (the tractor's own space, S340)
  cruiserParking: { x: -240, z: -360, turn: 0, w: 52, d: 100 }, // (the cruiser's, S494)
  // The cargo hold's stack (S144): crates stack against the back wall, `columns` wide, floating in one after another (`dur` ms to
  // float in, `stagger` ms between them).
  hold: { columns: 3, dur: 1500, stagger: 350, float: 16, jeepDepth: BAY.d * k - JEEP.front + 9, henColumns: 5, henGap: 14, henScale: 0.48 },
  // What stops the player (S104): fences and crates are low (he can jet over).
  solid: { fence: 12, fenceH: 34, crateH: 34, ship: { r: 110, h: 110 }, rail: 8, margin: 30 },
  // What he carries: out in front of his chest (height and distance from his middle) at this size.
  // Up on his jetpack (the zoom button, on foot). high: the lowest and the highest over the ground the player can set him to fly
  // (controller settings); lift, how fast the jetpack button held up there takes him higher (a ms).
  // The view keeps to him, so he is as big as on the ground: near, how
  // far off it is; low, how far under its middle he is;
  // beta, how steeply it looks down (0 is straight down); follow, how closely it keeps up; glide, how quick the one smooth
  // motion of the view there and back is (about a second at 0.005);
  // tilt, how much of the way there the view goes while he only flies off his jetpack button. The pointer is where the middle of the view
  // meets the ground, at most far ahead of him; ring, how big it is on the ground. drag: how far a finger drawn sideways turns him
  // (radians a pixel); face: how fast he turns back to straight ahead (radians a ms); reach: how near the pointer a thing's edge is
  // for the crosshair to go to it.
  // over: how high what the Force holds floats there, clear of the squares under it.
  // pick (loft-aim.js): inside, how much of the way from its edge to its middle counts;
  // ahead, how much closer a thing the way he flies counts (and one behind him farther); keep, how much closer the one
  // it is on counts; speed, the pointer's pace that is full speed, still, the share of it that is hovering, easeMs, how soon a new way counts;
  // stayMs, the least time on one; leash, how many times the reach the one it is on may be off before it lets go; lookMs, how often it looks
  // for what there is, hideMs, how long one he cannot see is passed over; centre: how much nearer the pointer what he holds comes, for each unit flown.
  // sweep (squad.js): holdMs, how long the main button is held, and begins, how far the pointer goes, before it selects what it runs into;
  // step, how closely its way is looked at; touch, how near a thing's bounds counts as running into it; margin, how far round where one of
  // several stood does not hinder it; slack, how far off one may stand and still have gone.
  loft: { high: [130, 620], lift: 0.2, near: 190, low: 70, beta: 0.8, follow: 0.02, glide: 0.005, tilt: 0.35,
    far: 1100, ring: 30, drag: 0.005, face: 0.012, reach: 40, over: 110,
    pick: { inside: 0.25, ahead: 0.5, keep: 0.75, speed: 0.2, still: 0.15, easeMs: 90,
      stayMs: 150, leash: 1.4, lookMs: 250, hideMs: 1000, centre: 0.6 },
    sweep: { holdMs: 250, begins: 25, step: 8, touch: 12, margin: 10, slack: 5 } },
  hands: { drop: 22 }, // (how far in front of his feet what the Force had is set down, after a game shut while it was held)
  // A box of chickens (S216): how big each chicken is in its open crate (their heads show over the sides), and where they stand in it.
  henCrate: { scale: 0.85, spots: [[-7, 4, -7], [7, 4, 7], [7, 4, -7], [-7, 4, 7], [0, 4, 0]] },
  // Hopping out of their boxes and back in on a planet (S216): ms between one chicken and the next, how long a hop takes and how high
  // it goes, where the crate's rim is, how far beside its crate one lands (and how far apart they spread), how near its crate it has
  // to be to hop in, and how long the ship waits for one before it hops in from wherever it is.
  hatch: { gapMs: 380, hopMs: 420, high: 26, rim: 16, land: 42, spread: 22, reach: 14, giveUpMs: 9000 },
  // The placement grid (S130): how wide its squares are.
  grid: { size: 50 },
  // Flying the ship round the station (S172): its speed, how fast it turns and speeds up or slows, how high it flies out in space
  // (over the walls), how far from its dock it gets there, how near its dock it docks, and how long docking and landing take.
  // (radius, ahead, clear: over a planet's land it reads the ground across its width and this far ahead, and keeps clear of it, S426)
  flight: { speed: 480, turn: 2.4, accel: 420, brake: 500, coast: 160, cruise: 520, rise: 500, reach: 110, dockMs: 1800, approach: 990,
    radius: 110, ahead: 300, clear: 120, lowest: 260, highest: 1500 }, // (lowest, highest: how low and high the zoom strip flies it, S472)
  // Dropping out of light speed on arriving at a planet (S214): how long it takes, how far behind it starts, how long it is stretched
  // at full speed, and its streaks of light: how many, how thick and long, how far round the ship (inner to outer), how far ahead of
  // it and behind it they run, how fast they rush past, and their colours.
  warp: { ms: 2600, far: 5000, stretch: 4, streaks: 180, thick: 6, length: 1400, inner: 90, outer: 900, ahead: 1800, behind: 4200, rush: 1.2,
    colors: ['#ffffff', '#cfe6ff', '#9fd0ff'] },
  // Shake: a move that cannot happen shakes the thing that refused it, this far and this fast.
  feel: { shake: 0.12, shakeMs: 400 },
  // What the station adds to the kit's force (S111): how near a spot a crate snaps, how near the ship counts as over it,
  // and how big a floating thing looks. (How it floats and follows is the kit's: kit/controls/force.js.)
  // gather: how near a log or rock the bundle passes to take it in (S262).
  force: { snap: 38, shipReach: 50, scale: 0.9, lift: 55, follow: 0.012, drag: 14, gather: 34 },
  hen: { speed: 0.022, chick: 0.6, restMs: 2500, reach: 4 },
  // Chickens following him (S186): the jeep's chicken hops off the gun when he is leave away from the jeep and back on when he is
  // within back of it; a follower stops gap short of him (each one after it spread further), walks again once slack further, at
  // speed; hop: how far beside the jeep it lands; touch: how close to the jeep it hops on.
  follow: { leave: 100, back: 70, gap: 45, spread: 16, speed: 0.2, turn: 0.007, stuckMs: 1500, sink: 0.15, hop: 50, touch: 50, retarget: 10,
    settleMs: 600, lagMs: 850, staggerMs: 180, roamMs: 1900, roamR: 95, recruit: 180, shy: 90, run: 0.24, catchUp: 0.17, boardReach: 300 },
  // The trailer: offset, how far its middle hangs behind the jeep's back on its long drawbar (S336); stowed, how far once the drawbar
  // has slid short in the ship's hold, so the crates fit behind it (S339); slide, how fast the drawbar slides (per second).
  trailer: { snapOn: 14, offset: 55, stowed: 20, slide: 40, capacity: 5, boardReach: 155, hopReach: 35, boardSpeed: 0.045, far: 165, giveUpMs: 6500,
    trot: 0.108, catchUp: 0.15, hopMs: 280, hopHeight: 14, hitchReach: 175, approach: 50, boxScale: CARGO_SCALE,
    // Backing up with it on (S360): the trailer steers and the jeep follows. backBend, the most it may swing (well short of a
    // jackknife); backAim, how hard it turns toward where he points; backHold, how fast the jeep corrects its swing (per second);
    // backArrive, how near its middle stops; backLead, how far ahead the jeep aims (it slows when near, or swung far).
    backBend: 0.8, backAim: 1.4, backHold: 5, backArrive: 12, backLead: 90 },
  // The tractor (S218, a riding mower): how big a solid it is, how near its parking space it snaps onto it when let go
  // with the Force (S342), how fast it drives
  // (slower than the jeep; it turns as the jeep does, S331), and how near the middle of the trailer's ramp lane it has to be, and
  // how straight, to go up it (S219).
  tractor: { solid: 30, snap: 110, speed: 170, lane: 12, square: 0.8, boost: 1.25 }, // (boost: a little, S362)
  // The cruiser (S494): how big a solid it is and how near its space it snaps onto it; how it drives (faster than the jeep, in wider
  // turns); leanAt: the turning (radians a second) that leans it right over, leanMs: how long it takes to; bob: how it floats up and
  // down. stand: where he stands at the start of the owner's animation (right of its middle, ahead of it), beside and behind: the way he
  // walks there; onMs, offMs: getting on and off; slideMs: how long he takes to be exactly where the animation starts;
  // drivesAt: how far on he is when he can drive it: his foot is on the peg (the owner's Plant marker),
  // and the rest comes as it goes.
  // nose: how far its front lifts as it speeds up (radians), noseBoost: times that on a boost, noseMs: how long it takes to.
  cruiser: { solid: 20, snap: 110, speed: 360, boost: 1.5, turn: 2.6, accel: 620, brake: 900, leanAt: 1.8, leanMs: 500, bob: 0.7, bobMs: 420,
    stand: [-18.8, -16], beside: [-30, -16], behind: [-6, -70], onMs: 2300, offMs: 1500, slideMs: 350, drivesAt: 16 / 55,
    nose: 0.13, noseBoost: 1.4, noseMs: 220 },
  // The trailer's ramp (S219): how long it is, and how fast it swings down or up (per second).
  ramp: { length: 30, swing: 3 },
  // Chopping a tree (S222): how far from it he stands to chop, how long a chop takes, and how far apart its logs fall.
  chop: { reach: 55, ms: 900, logGap: 20 },
  // A storage (S230): how big it is (double a crate), how big a solid, and how far from it he stands to use it.
  storage: { w: 78, d: 42, h: 36, solid: 30, stand: 55 },
  // The seed spots in front of the barn's door (S312): how far out, how far apart, how wide, and how big what is on one is.
  seedSpots: { out: 70, gap: 60, pad: 52, model: 1.3 },
  // Placed buildings (the barn and what it builds, S309-S325, placed.js): how thick a pen's fence is solid, how tall walls and a pen's
  // fence are to jet over, how far he stands from one to use it.
  placed: { fence: 4, h: 150, fenceH: 30, stand: 30 },
  // Room for a pen saved when pens were smaller (pen-room.js): how far it may move, by what steps, how clear of the rest it stands, and how
  // close together the spots are that are looked at under it; look: how wide a patch of ground is looked at there (over a map's point).
  penRoom: { reach: 500, step: 10, gap: 6, cell: 10, look: 24 },
  // A bundle the Force carries (S262): how far apart its pieces lie (heaped, and set down), and how high each layer of five sits.
  bundle: { gap: 14, rise: 6 },
  capsule: { touch: 22 }, // (anything this near a capsule lying on the ground breaks it, S447)
  // The flying ship's circles (S293): how far round it (towards the view, spread apart by this angle), how far under it, how wide;
  // how big the turret and flames on them are; the overhead view angle.
  shipRings: { r: 240, spread: 0.55, below: 80, pad: 96, weapon: 1.8, flame: 0.7, cameraBeta: 0.02 },
  // The ship's turret under its nose (S295): how far forward and how far under the ship.
  turret: { nose: 120, below: 6 },
  backpack: { r: 50, pad: 34, model: 1 }, // (his backpack's rings, S236: how far round him, how big a ring and what is on it)
  // The ground's layers (S243, S405): how high each layer's top stands over tan (a cut sinks by the difference) and how thick the
  // grass is over its dirt; how far above a square the one a stroke cuts next floats (S255); how near an edge a fence let go has
  // to be to snap onto it (S244), and how long (ms) a stroke holds still on a square before moving cuts (S255).
  ground: { layers: { tan: 0, brown: 6, green: 10 }, turf: 5, preview: 0.6, snap: 26, still: 300 },
  // A capsule's grass (turf.js, S707): how thick the tan under it all is, its layers' colours, and how much darker every other square is.
  turf: { base: 4, paint: { tan: '#c9a46b', brown: '#6b4a2b', green: '#7cb850' }, checker: 0.95 },
  // Digging and fencing with the device on his arm (hand-tools.js, S707, S708): how near and far ahead of him it reaches, a look every step;
  // how long before the first, and between two of each (ms); tapMs: how long after a tap it may take to do its one.
  handTools: { near: 28, far: 115, step: 18, firstMs: 0, tapMs: 0, ms: { dig: 0, fence: 0 } },
  // A map's land (S405, S410): its ground model drawn in chunks this many squares across (ground-mesh.js); a building fits where
  // its points' heights differ by at most flat (terrain.js); ground rising more than steep units per unit is a cliff he cannot
  // walk up (a cut's step rises 0.5 a unit at most); water stops him like a wall this high, which he jets over; water is fetched
  // from the nearest within fetch, no more than level above or below where it is fetched for.
  terrain: { chunk: 16, flat: 3, steep: 1.2, wade: 12, fetch: 1500, level: 40 },
  // A fence section (S229): how long and tall it is, and how big a solid; a gate (S260): how near he is when it opens, how far its
  // leaves swing (radians) and how fast.
  // follow: how many squares from the edge the pointer may be for a fence being laid to go on along it.
  // touch: how many squares from a fence the pointer may be for a click to take it down.
  fence: { w: 60, h: 30, solid: 22, open: 70, swing: 1.6, ease: 0.008, follow: 2.5, touch: 0.6 },
  // The chickens' life in a pen (S316-S318, S321-S324): shared by chicken planet and the big ship's chicken farm board.
  life: { hunger: 0.014, thirst: 0.017, eggy: 0.025, wants: 0.6, sad: 0.9, lay: 0.8, eggMs: 15000, growMs: 60000, sips: 12, eggs: 3,
    perPen: 15, ms: { food: 2600, water: 2000, nest: 3600, born: 2600, tend: 2200 }, rest: [400, 2500], reach: 22,
    schoolMs: 10000, groundMs: 1000, fenced: 600, runOff: 500, runPace: 0.17, walkPace: 0.022, trotPace: 0.055, stroll: 90 },
  // The zombies (zombies.js, kit/horde.js; game units): how fast each walks and runs at him (a second), its turn (radians a second), ms it takes
  // to get up (rise), hits to knock it out, how big its hole is, how much room it takes (r); edge: how far inside the land's edge they keep;
  // restMs, stroll: how long one stands and how far it goes when it strolls by itself; alert: so much quicker it turns to look at something;
  // startled: gets up; crowd: how near him they stop (near: this much farther will do in the crush, stays: and till he is this much farther off);
  // apart: his own room. A hole opens, it comes out, the hole stays, then its dirt fades, never this near to him (away); replaceMs: one knocked
  // out is replaced after this long. Buildings (S307): one this near to the boss is walked up to and hit every hitMs; r: how far round its middle
  // each is solid; boom: its explosion.
  zombies: {
    types: { 'zombie-normal': { wander: 26, chase: 92, turn: 1.8, rise: 3100, hp: 1, size: 1, r: 17 },
      'zombie-fast': { wander: 48, chase: 135, turn: 2.8, rise: 2400, hp: 1, size: 1, r: 17 },
      'zombie-farmer': { wander: 24, chase: 74, turn: 1.5, rise: 4200, hp: 2, size: 1, r: 19 },
      'zombie-medium': { wander: 36, chase: 108, turn: 1.5, rise: 3600, hp: 10, size: 1.4, r: 26 },
      'zombie-boss': { wander: 38, chase: 138, turn: 1.1, rise: 4200, hp: 20, size: 2.2, r: 42 } },
    edge: 22, restMs: [4000, 13000], stroll: [70, 260], alert: 3, startled: 1.8, crowd: 45, near: 22, stays: 80, apart: 18, flashMs: 150, burstMs:
      600, replaceMs: 20000, keepMs: 500,
    // The mob (kit/mob.js; ms unless it says): how long they sleep, hang about, walk at most to a place, search and stand lost; wakeMs: the boss
    // gets up this long after the capsule opens; wave: ms a unit away from him before one does as he does, slow: the farmers more; eachMs: one
    // thing while hanging about, sniffMs: while searching; glance: a look at another, nextMs: from one head turning to the next; roarAt: the boss
    // roars this long after the first saw him, slamMs: into it they run, roarMs: all of it; room: how loosely they walk (units), behind: too far
    // from him, near: near enough again, waitMs: he waits for them no longer; searchWide: how far round the spot (units); hurriedMs: one that was
    // shoved runs this long.
    mob: { sleepMs: [14000, 20000], hangMs: [8000, 14000], roamMs: 30000, searchMs: [11000, 15000], lostMs: 5000, wakeMs: 1500, wave: 3, slow:
      700, eachMs: [2500, 5000], sniffMs: [1800, 3200], glance: 380, nextMs: 90, roarAt: 950, slamMs: 1000, roarMs: 1950, room: 55, behind: 260,
      near: 170, waitMs: 6000, searchWide: 85, shoveEveryMs: 20000, hurriedMs: 3500 },
    dig: { holeMs: 900, climbMs: 700, staysMs: 1500, fadeMs: 10000, away: 180 },
    smash: { sight: 250, reach: 4, hitMs: HIT_MS, r: { storage: 40, barn: 90, pen: 185, school: 50, military: 50 }, boom: { size: 5, ms: 2500 } },
  },
  // The soldiers' patrol (patrol.js; lengths in game units, speeds a ms). inset: how far inside the edge they go; size, deep, looks: the
  // land's squares, how they shun the inner ones, how many are looked at a frame (rounds.js); wide: a chicken's half; pen: how far they
  // keep off a pen; lane: how far off the middle they go where they come back the same way; march: their pace; gap: between two of them;
  // near, there: close enough to a spot, to a corner or its place; settle: how quickly one is exactly in its place (a ms); haltMs: at a
  // corner; stuckMs: shut in this long they turn about; waitMs: how long they wait for one that is not in its place;
  // spare: chickens in a pen before it gives a squad.
  patrol: { inset: 34, size: 24, deep: 0.15, looks: 40, wide: 9, lane: 9, pen: 26,
    march: 0.02, gap: 27, near: 10, there: 6, settle: 0.004,
    haltMs: 4200, stuckMs: 2500, waitMs: 20000, lookMs: 1500, spare: 6 },
  fields: { look: { sown: '#7a5a34', young: '#7ccf4e', tall: '#4fa33a', ripe: '#e3c159' }, tall: { sown: 2, young: 8, tall: 18, ripe: 26 },
    reach: 30, redrawMs: 1000 },
  jobs: { gap: 60, out: 40, pad: 46, model: 1.3, low: 0.5, bank: 6, tendMs: 9000, beside: 24, hireMs: 1500 },
});
