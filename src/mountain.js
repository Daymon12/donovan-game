// Mountain Climb: run up a big mountain on a road that spirals AROUND it.
// At the top, a rope bridge takes you across to the next, taller peak - and
// on it goes, peak after peak (each one a new look, and a little harder).
//
// Each mountain is ONE piece of ground (one mesh): a heightmap with the road
// cut into it as a shelf that winds round and up, with a cliff between one
// time round and the next. Everybody walks on that ground for real: anywhere
// flat enough is walkable (the road, the meadow at the bottom), cliffs are too
// steep to walk up (you slide down them), and walk off the edge of the road
// and you fall to the loop below.
//
// Moving is like Zombie Jeep: hold your finger on the screen and your climber
// goes toward it (and keeps following it as it moves); let go and they stop.
// Hold JETPACK for the jetpack - wide gaps need it. Hold a finger on a higher
// bit of road close by and the jetpack flies you straight up to it. The bar
// at the top is its fuel; it fills up again while you're standing on something.
// With two players the screen is split: left half Blue, right half Orange.
//
// The jeep 🚙: a little Zombie Jeep jeep (open-top: you can see who's
// driving - you, or a chicken over the bridges). You need it with you at the top
// before the bridge to the next peak opens. Get in (walk into it, tap it, or
// GET IN) and drive it - it really steers round the bends (and backs up to
// turn round). Get out (tap it, or GET OUT) and it stays parked. It can't fly
// (no jetpack in the jeep), and it stops at the edge rather than drive off, so
// collect coins 🪙 on the way - stand at a gap with 3 and a plank bridge gets
// built across it. Then drive the jeep over. At the top, you drive it across
// the rope bridge to the next peak.
//
// Caves 🕳️: each big flat area has a cave in the cliff at the back, and once
// the zombies are out they come out of the caves too (near you).
// Zombies 🧟: 15 seconds into a peak the camera pulls back, the sky goes
// dusky, and a swarm of zombies pours out of the forest all round the
// mountain. (The swarm is hundreds of simple zombies, all drawn in one go, so
// it isn't heavy.) At the bottom of the road they turn into the proper
// Zombie Jeep zombies - up to 20 at a time - and climb after you: there's no
// going back down. They can't fly, so they fall off at any gap that hasn't
// got a bridge (but your coin bridges let them across too!). They follow you
// over the rope bridge to the next peak. One bumps into you and you get
// knocked back and lose a coin. Jetpack over them or go round them - or drive
// the jeep into them: it knocks them flying. But if the zombies get to the
// jeep while it's parked, you lose! (Zombies can be switched off at the start.)
//
// Chickens 🐔: 5 little chickens follow you everywhere (over the rope
// bridges too). Run past a coin and one of them squawks and dashes off to
// get it for you. They fly when they have to - over gaps, and up or down to
// another loop of the road to keep up with you.
//
// The spaceship 🚀: a Space Rocks ship is parked on top of every peak, at
// the far end of the summit. Walk into it, or tap it once you're up near the
// top, and you fly off into space (Space Rocks, just flying about, to any
// planet). Land on Mountain Planet and the rocket drops you off on top of the
// highest peak you got to, with the cart, your coins and stars, then flies
// away - and off you go over the bridge (see travel.js).
//
// The camera follows you round the mountain from a little above, so the
// mountain turns as you go. Pinch (or the mouse wheel) to zoom in close, or
// all the way out to see the whole mountain.
//
// "Mountain units": the climber is about 2 tall, the first mountain about 70.
// Everybody has a real spot (x, y, z). Where that is along the road is `a`:
// how far round the spiral (an angle that keeps growing as you go up, one
// TAU for each time round), and `off`: how far out from the middle of the
// road (+ = out towards the edge, - = in towards the cliff).
import { button, el } from './hud.js';
import { glowMaterial, hex } from './world.js';
import * as stars from './stars.js';
import { makeZombie, bobZombieArms, makeJeep } from './zombie.js';
import { cluck, bawk, flap } from './sound.js';

const LOOP_RISE = 11;         // one time round the mountain climbs this much...
const LOOP_IN = 11;           // ...and comes this much in towards the middle
const BELOW_IN = 2.5;         // (later peaks: under where the road starts, steep rock)
const ROAD = 3;               // half the road's width
const VERGE = 0.7;            // the strip of grass along each edge of the road
const ROAD_WIDE = 4.6;        // ...in the wide bits (and on the summit)
const TOP_R = 10;             // the summit is this far out from the middle
const TIP_RISE = 30;          // (how pointy the tip above the summit is)
const SUMMIT_LEN = 15;        // how long the summit platform is
const FIRST_LOOPS = 4;        // times round the first mountain...
const MAX_LOOPS = 7;          // ...one more each peak, up to this many
const START_CAP = 110;        // a later peak's road starts no higher than this (the rope bridge goes down to it)
const MAX_GAPS = 12;          // at most this many gaps on one peak
const PLAZAS = 3;             // big flat areas on each peak (with a gap in the road above for a rope bridge)
const PLAZA_LEN = 28;         // ...this long
const WOBBLE = 2.2;           // the mountain bulges in and out this much as you go round
const BRIDGE_W = 3.4;          // every bridge is this wide (in the middle of the road)
const BRIDGE_MIN = 34;        // the rope bridges are at least this long
const RUN = 7;                // running speed
const CROSS = 12;             // walking speed across a bridge
const GRAVITY = 30;
const BOOST_UP = 48;          // jetpack push (stronger than gravity)
const FUEL_SECS = 1.6;        // a full jetpack lasts this long
const REFILL = 0.7;           // ...and fills up this fast (per second) standing on the ground
const HOP_MS = 260;           // hopping down off an edge: a puff of the jetpack this long...
const LAND_SPEED = 4;         // ...and another before the ground, slowing to this...
const LAND_PUSH = 80;         // ...with a stronger push than usual (so it's a quick puff)
const TAP_MS = 300;           // a press shorter than this (that hardly moves) is a tap
const STEER_MS = 90;          // how often a held finger re-picks where to go
const PROBE = 0.5;            // walking: look this far ahead...
const MAX_UP = 0.6;           // ...and it can't be more than this much higher (or it's a wall)
const STEEP = 1.1;            // ground steeper than this (up per across) is a cliff: you slide down it
const SLIDE = 7;              // ...this fast
const LOOK = 3;               // walking along the road: aim this far ahead
const SWIPE = 0.035;          // moving a finger this far (share of the screen height) isn't a tap or a hold
const METERS = 10;            // height shown = units x this
const POST_COST = 2;          // coins for each pair of bridge posts...
const COINS_PER_BRIDGE = 2 * POST_COST; // ...so a bridge (posts at both ends) costs this
const TRAIL = 3.4;            // (where the jeep is parked, behind you, when you start a peak)
const JEEP_SIZE = 4.8;        // the jeep: this long (the climber is about 2 tall)
const WHEELBASE = 3;          // front wheels to back wheels
const MAX_STEER = 0.75;       // how far the front wheels turn
const DRIVE = 10.5;           // driving speed (you run at 7)
const REVERSE = 4;            // backing up (to turn round)
const BACK_UP = 12;           // tap this close behind the jeep and it backs up to there...
const BACK_SPEED = 5;         // ...this fast
const JEEP_GO = 9;            // speeding up (per second)...
const JEEP_STOP = 22;         // ...and braking
const JEEP_EDGE = 1.7;        // the jeep keeps this far from the edges of the road
const JEEP_LOOK = 5.5;        // driving along the road: aim this far ahead
const JEEP_REACH = 2.6;       // walk this close to the parked jeep to get in
const NEAR_GAP = 1.8;         // walk this close to a gap's edge to put in a bridge post
const GAP_STOP = 12;          // the jeep stops about this far back from a gap (its middle to the edge)
const CHICKEN_HOP_MS = 650;    // a chicken hopping into (or out of) the jeep takes this long...
const CHICKEN_PARK = 9;       // ...and it drives this far past the end of the bridge
const HOP_SPEED = 13;         // (anyone in its way jetpacks on up the road this fast)
const BUILD_MS = 1400;        // a gap bridge takes this long to build
const ZOMBIES_AFTER = 15;     // seconds into the first peak before the horde starts coming
const ZOMBIES_FOLLOW = 6;     // on later peaks: they start coming over the bridge this long after you
const MAX_ZOMBIES = 20;       // up to this many on the road at once
// Caves 🕳️: each big flat area has a cave in the cliff at the back of it,
// and once the zombies are out, zombies come out of the caves too.
const CAVE_AT = 0.78;          // how far along its flat area the cave is (0 to 1)
const CAVE_WAKE = 45;          // a cave sends zombies out while you're this close...
const CAVE_LEVEL = 14;         // ...(and no more than this far above or below it)
const CAVE_EVERY = [5, 9];     // a zombie every 5 to 9 seconds (from each cave)
const ZOMBIE_H = 2.3;         // how tall a zombie is (the climbers are about 2.4)
const ZOMBIE_SPEED = { slow: 1.7, fast: 2.5 }; // really slow (you run at 7)
const ZOMBIE_BRIDGE = 3;      // ...quicker walking over a rope bridge (so they catch up)
const SWARM = 220;            // zombies in the swarm that comes out of the forest
const SWARM_SPEED = [1.2, 2.4];
const TO_TRAIL_MS = 900;      // at the bottom of the road, one joins the trail this often
const FOREST = 150;           // trees in the ring of forest round each mountain
const NIGHT = { sky: '#1b2647', fog: '#263357', light: 0.42 }; // how dark dusk gets
const BRIDGE_CROWD = 70;      // zombies streaming over the rope bridge after you
const LAMP = 1.5;             // how bright a climber's headlamp is (at dusk)
const BUMPED_SAFE = 1.6;      // after a bump, zombies can't get you again for this long (seconds)
const CHICKENS = [            // (feathers, and which side of the road each likes: 0 = in, 1 = out)
  { body: '#ffffff', lane: 0.2 },
  { body: '#c97b3d', lane: 1.0 },
  { body: '#fff4dc', lane: 0.6 },
  { body: '#e8a33a', lane: 0.1 },
  { body: '#3b3434', lane: 0.9 },
];
const HITCH = JEEP_SIZE / 2 - 0.1; // the jeep's tow ball is this far behind its middle...
const TOW = 3.1;              // ...and the middle of the trailer this far behind that
const TRAILER_GRAB = 1.5;     // back the tow ball this close to the trailer's tow bar and it hooks on
const SEATS = [[-0.8, -0.5], [-0.8, 0.5], [0.1, -0.5], [0.1, 0.5], [-0.35, 0]]; // (where each chicken sits in the trailer)
// The gunner chicken 🐔 (the one from Zombie Jeep, on the jeep's gun): it
// rides on the gun till you get the trailer at the farm, then hops into the
// trailer with the others. Zombies close to the jeep and it hops back on the
// gun and shoots them (a hit knocks one flying); all clear for a bit and it
// hops back into the trailer.
const GUNNER_SEAT = [0.6, 0];  // its spot in the trailer (at the front, by the tow bar)
const GUN_RANGE = 14;          // zombies this close to the jeep (and not far above or below)...
const GUN_LEVEL = 4;           // ...(this much higher or lower, at most) bring it out to the gun
const GUN_EVERY_MS = 380;      // a shot every this long
const GUN_SHOT_SPEED = 45;     // how fast a bullet flies
const GUN_CALM_MS = 2500;      // no zombies near for this long: back to the trailer
const GUNNER_HOP_MS = 500;     // hopping between the trailer and the gun takes this long
// Out of the jeep and off on foot (further than HEN_LEAVE from it): the
// chickens hop out of the trailer and follow you about (the gunner too). Get
// back in (or come back near it) and they go back to the trailer.
const HEN_LEAVE = 5.5;         // about 15 feet (the climber's about 2 tall: say 5 and a half feet)
const HEN_STAY = 3.5;          // (back closer than this to the jeep and they go back in)
const HEN_RUN = 13;           // a chicken's top running speed (quicker than the jeep, 10.5, so it catches up)
const HEN_FLY = 15;           // ...and flying speed
const COIN_SEEN = 18;         // a coin or star this close to the trailer...
const FETCH_BEHIND = 3.5;     // ...that the back of the trailer has gone this far past (about 10 ft): a chicken scurries back for it
const FARM_GRAB = 10;         // how close you must be to tap the parked trailer
const FARM_NOTICE = 26;       // the first two zombies are visible on approach
const FARM_WAVE_MS = 480;     // time between the four zombies leaving the cave
const FARM_HOOK_MS = 1000;    // the loaded trailer rolls behind the jeep in this long
const PEN = 2.6;              // half the size of the chickens' pen at the farm
const SHIP_SIZE = 5.5;        // the spaceship on each summit (the climber is about 2 tall)
const SHIP_REACH = 3;         // walk this close to it to get in
const SHIP_TAP_LOOPS = 1.5;   // tapping it works once you're this many loops from the top
const ZOOM = { near: 8, start: 34 };
const PLAYERS = [
  { name: 'Blue', color: '#2ec4ff' },
  { name: 'Orange', color: '#ff7a45' },
];
const TAU = Math.PI * 2;

// Each peak has its own look. After the last one they start again (but
// keep getting taller and harder).
const THEMES = [
  { name: 'Green Peak', icon: '🌲', rock: '#a8724e', path: '#7cc04a', lines: '#e9f5b8', stone: '#b98a62', base: '#5f9a3a', top: '#f4f8ff', dirt: '#c9a26c', floor: '#c2a274', trees: 0.22 },
  { name: 'Rocky Peak', icon: '🪨', rock: '#8c8f98', path: '#a9b07c', lines: '#eef0d8', stone: '#9a9aa4', base: '#7f8a5c', top: '#f4f8ff', dirt: '#b7a283', floor: '#a99a84', trees: 0.08 },
  { name: 'Snow Peak', icon: '❄️', rock: '#b9c8dc', path: '#eef5ff', lines: '#8fb4e0', stone: '#a7b9d2', base: '#dfe9f5', top: '#ffffff', dirt: '#d9d1c3', floor: '#cfd8e6', trees: 0.12 },
  { name: 'Volcano', icon: '🌋', rock: '#4a3a38', path: '#7a6650', lines: '#ffb070', stone: '#3c302e', base: '#5a4a3c', top: '#ff6a1a', glowTop: true, dirt: '#8a6a4c', floor: '#6e5646', trees: 0 },
  { name: 'Crystal Peak', icon: '💎', rock: '#6a50a0', path: '#c4a4ff', lines: '#ffffff', stone: '#7d62b8', base: '#8f78c8', top: '#e6d6ff', glowTop: true, dirt: '#d8c6f4', floor: '#b8a2e0', trees: 0 },
];

// ---- A peak's shape ----
// The road's middle line spirals in as it goes up: at `a` it is cr(P, a) out
// from the peak's middle, and the road there is at height roadY(P, a). (On
// later peaks, under where the road starts, the rock goes down steeper.)
const cr = (P, a) => (a >= P.aKnee
  ? TOP_R + LOOP_IN * (P.aEnd - a) / TAU
  : P.rKnee + P.below * (P.aKnee - a) / TAU);
// ...and the other way: how far round the spiral is `dd` out from the middle.
const sOf = (P, dd) => (dd <= P.rKnee
  ? P.aEnd + TAU * (TOP_R - dd) / LOOP_IN
  : P.aKnee - TAU * (dd - P.rKnee) / P.below);
// The spiral's height (no gaps): up the road, the flat summit, then the tip.
const baseY = (P, a) => (a <= P.aTop ? Math.max(0, P.startY + LOOP_RISE * (a - P.startA) / TAU)
  : a <= P.aEnd ? P.summitY : P.summitY + TIP_RISE * (a - P.aEnd) / TAU);
// What `a` is at height y (the other way round).
const aOfY = (P, y) => (y <= P.summitY ? P.startA + TAU * (y - P.startY) / LOOP_RISE : P.aEnd + TAU * (y - P.summitY) / TIP_RISE);
// The road's surface: a gap is a notch right down to the loop below.
function roadY(P, a) {
  let y = baseY(P, a);
  for (const g of P.gaps) if (a > g.a0 && a < g.a1) y -= LOOP_RISE;
  return y;
}
// Half the road's width at a (0 where there's no road).
function roadW(P, a) {
  if (a < P.a0 || a > P.aEnd) return 0;
  const i = (a - P.a0) / P.wStep;
  const i0 = Math.floor(i);
  const t = P.wTab;
  return i0 + 1 < t.length ? t[i0] + (t[i0 + 1] - t[i0]) * (i - i0) : t[t.length - 1];
}
// The mountain isn't perfectly round: it bulges out and in as you go round
// (ridges and gullies). Less of it right up at the tip.
const wob = (P, th) => WOBBLE * (0.5 * Math.sin(3 * th + P.wave[0]) + 0.3 * Math.sin(5 * th + P.wave[1]) + 0.4 * Math.sin(2 * th + P.wave[2]));
const wobble = (P, th, dd) => dd + wob(P, th) * Math.min(1, dd / 20);
function unwobble(P, th, d) {
  const w = wob(P, th);
  return Math.max(0, d >= 20 + w ? d - w : d / (1 + w / 20));
}
// Where on the road: `a` along it, `off` out from its middle (+ = outwards).
function roadSpot(P, a, off = 0, y = Math.max(0, roadY(P, a))) {
  const d = wobble(P, a, Math.max(0, cr(P, a) + off));
  return new BABYLON.Vector3(P.cx + Math.sin(a) * d, y, P.cz - Math.cos(a) * d);
}
// Height of the ground between road loop `lo` and the one above it (lo +
// TAU, further in), `dd` out from the middle: flat on the road, a cliff
// between.
function pairH(P, lo, dd) {
  const hi = lo + TAU;
  const rl = cr(P, lo);
  const span = rl - cr(P, hi);
  let hl = roadW(P, lo);
  let hh = roadW(P, hi);
  if (hl + hh > span - 0.4) {
    const k = (span - 0.4) / (hl + hh);
    hl *= k;
    hh *= k;
  }
  const yl = roadY(P, lo);
  const yh = roadY(P, hi);
  const xin = rl - dd;
  if (xin <= hl) return yl;
  if (xin >= span - hh) return yh;
  return yl + (yh - yl) * (xin - hl) / (span - hh - hl);
}
// How high the mountain's ground is at (x, z).
function terrainH(P, x, z) {
  const dx = x - P.cx;
  const dz = z - P.cz;
  const th = Math.atan2(dx, -dz);
  const dd = unwobble(P, th, Math.hypot(dx, dz));
  const s = sOf(P, dd);
  return Math.max(0, pairH(P, th + TAU * Math.floor((s - th) / TAU), dd));
}
// Which bit of road (x, z) is on, for someone at height y: { a, off, hw }.
// (The loop of road nearest in height - so someone who fell into a gap is on
// the loop below, out past its edge.)
function roadAt(P, x, z, y) {
  const dx = x - P.cx;
  const dz = z - P.cz;
  const th = Math.atan2(dx, -dz);
  const dd = unwobble(P, th, Math.hypot(dx, dz));
  const lo = th + TAU * Math.floor((sOf(P, dd) - th) / TAU);
  let best = null;
  let score = Infinity;
  for (const a of [lo - TAU, lo, lo + TAU]) {
    const off = dd - cr(P, a);
    const hw = roadW(P, a);
    const sc = Math.abs(y - baseY(P, a)) * 2 + Math.max(0, Math.abs(off) - Math.max(hw, 1));
    if (sc < score) { score = sc; best = { a, off, hw }; }
  }
  return best;
}
const pathR = (P, a) => Math.max(4, cr(P, a)); // (for turning distances along the road into `a`)
// How far out the mountain is at height y (roughly - for keeping the camera out of it).
const rockAt = (P, y, th) => Math.max(0, wobble(P, th, Math.max(0, cr(P, aOfY(P, y)) + ROAD_WIDE)));
// The middle of the road near height y, at angle th round the mountain.
function spot(P, th, y) {
  const a = aOfY(P, y);
  return roadSpot(P, th + TAU * Math.round((a - th) / TAU), 0, y);
}
const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));  // -π .. π (the short way round)
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// How far in (the first, negative) and out (the second) from the middle of
// the road at a you can go: to its edges - or, beside a big flat area, in
// right across it to the cliff at the back.
function offRange(P, a, edge = 0.7) {
  const hw = roadW(P, a);
  let inner = hw;
  for (const g of P.gaps) {
    if (g.plaza && a + TAU > g.a0 && a + TAU < g.a1) inner = cr(P, a) - cr(P, a + TAU) + roadW(P, a + TAU);
  }
  return [-Math.max(0, inner - edge), Math.max(0, hw - edge)];
}
// A spot along the road ahead (dir = 1 up, -1 down) for someone at `here`,
// `look` along, drifting over towards `wantOff` (but never off the edge).
function follow(P, here, dir, wantOff, look, edge = 0.7) {
  const a = clamp(here.a + dir * look / pathR(P, here.a), P.pathStart, P.aEnd - 0.6 / pathR(P, P.aEnd));
  // (keep to the middle for a bridge just ahead, or you'd walk off its side)
  const R = pathR(P, a);
  const bridge = P.gaps.some((g) => g.built && a > g.a0 - 2 / R && here.a < g.a1 + 0.5 / R);
  // (in across a flat area only once you're beside it, all the way from here
  // to there - so you don't cut the corner of the cliff going in or out)
  const [o0, o1] = bridge ? [-0.3, 0.3] : [here.a, (here.a + a) / 2, a].map((x) => offRange(P, x, edge))
    .reduce(([p0, p1], [q0, q1]) => [Math.max(p0, q0), Math.min(p1, q1)]);
  const off = clamp(here.off + clamp(wantOff - here.off, -look * 0.6, look * 0.6), o0, o1);
  return roadSpot(P, a, off);
}
// The ground at (x, z) for someone at height y: the mountain, or a plank
// bridge over a gap (once it's built).
function groundAt(P, x, z, y) {
  let h = terrainH(P, x, z);
  for (const g of P.gaps) {
    if (!g.built || Math.hypot(x - g.cx, z - g.cz) > g.rad) continue;
    const rc = roadAt(P, x, z, Math.max(y, g.y - 0.5));
    const pad = 0.3 / pathR(P, rc.a);
    if (rc.a > g.a0 - pad && rc.a < g.a1 + pad && Math.abs(rc.off) < BRIDGE_W / 2 + 0.2) {
      const deck = baseY(P, rc.a);
      if (y > deck - 1.2) h = Math.max(h, deck);
    }
  }
  return h;
}
// Which way the ground slopes down at (x, z) and how steep: { x, z, k }.
function downhill(P, x, z, y) {
  const e = 0.3;
  const gx = (groundAt(P, x + e, z, y) - groundAt(P, x - e, z, y)) / (2 * e);
  const gz = (groundAt(P, x, z + e, y) - groundAt(P, x, z - e, y)) / (2 * e);
  const k = Math.hypot(gx, gz);
  return { x: k ? -gx / k : 0, z: k ? -gz / k : 0, k };
}
// Can e take a step (dx, dz)? Not if the ground just ahead is a wall.
function canStep(P, e, dx, dz) {
  const l = Math.hypot(dx, dz);
  if (l < 1e-6) return false;
  return groundAt(P, e.x + dx / l * PROBE, e.z + dz / l * PROBE, e.y + 0.5) - e.y <= MAX_UP;
}
// Move e towards (tx, tz), up to `step`, over the ground. It can't go up
// anything steeper than a steep ramp (it slides along the wall instead) -
// but it can walk off an edge.
function walk(P, e, tx, tz, step) {
  let dx = tx - e.x;
  let dz = tz - e.z;
  const len = Math.hypot(dx, dz);
  if (len < 1e-3 || step <= 0) return false;
  const k = Math.min(step, len) / len;
  dx *= k;
  dz *= k;
  if (!canStep(P, e, dx, dz)) {
    const l = Math.hypot(dx, dz);
    const n = downhill(P, e.x + dx / l * PROBE, e.z + dz / l * PROBE, e.y + 0.5);
    const into = dx * n.x + dz * n.z;
    if (into >= 0) return false;
    dx -= into * n.x;
    dz -= into * n.z;
    if (Math.hypot(dx, dz) < 1e-4 || !canStep(P, e, dx, dz)) return false;
  }
  e.x += dx;
  e.z += dz;
  return true;
}
// Gravity, landing on the ground, and sliding down anything too steep to
// stand on. Returns how far e fell, when it lands (0 the rest of the time).
function fall(P, e, s) {
  e.vy = Math.max(-28, Math.min(16, e.vy - GRAVITY * s));
  const was = e.ground;
  e.y += e.vy * s;
  let g = groundAt(P, e.x, e.z, e.y + 0.5);
  e.ground = e.y <= g || (was && e.vy <= 0 && e.y - g < 0.6);
  if (!e.ground) return 0;
  e.vy = 0;
  const dh = downhill(P, e.x, e.z, g + 0.5);
  if (dh.k > STEEP) {
    e.x += dh.x * SLIDE * s;
    e.z += dh.z * SLIDE * s;
    g = groundAt(P, e.x, e.z, g + 0.5);
  }
  e.y = g;
  const drop = (e.fallFrom ?? g) - g;
  e.fallFrom = g;
  return drop;
}
// How far out the foot of the mountain is at angle th (where the swarm stops).
function footAt(P, th) {
  const n = P.foot.length;
  return P.foot[((Math.round(th / TAU * n) % n) + n) % n];
}

export default class Mountain {
  // resume: back from space - carry on from the top of the peak you left
  // ({ peak, coins, collected, zombiesOn, players }, see toTrip()).
  // onSpace(state): got in a spaceship (screens.js flies you off to space).
  // dropOff: you came by rocket from space - it lands and drops you off.
  // roadPreview: build the real mountain while Log Road still owns the camera.
  constructor(world, ui, { onBack, onRestart, onSpace = null, resume = null, dropOff = false, roadPreview = false, paint = 'green', driver = null }) {
    this.world = world;
    this.ui = ui;
    this.scene = world.scene;
    this.onBack = onBack;
    this.onRestart = onRestart;
    this.onSpace = onSpace;
    this.roadPreview = roadPreview;
    const { scene } = this;
    this.root = new BABYLON.TransformNode('mountain', scene);
    this.mats = [];
    this.crossing = null; // walking across a bridge (the game does that bit)

    // A sky, with fog far away so the distance fades into it.
    this.saved = {
      camera: scene.activeCamera, clear: scene.clearColor.clone(),
      fogMode: scene.fogMode, fogColor: scene.fogColor.clone(), fogStart: scene.fogStart, fogEnd: scene.fogEnd,
    };
    if (!roadPreview) {
      const sky = hex('#8fd3ff');
      scene.clearColor = new BABYLON.Color4(sky.r, sky.g, sky.b, 1);
      scene.fogMode = BABYLON.Scene.FOGMODE_LINEAR;
      scene.fogColor = hex('#b9e4ff');
      scene.fogStart = 300;
      scene.fogEnd = 1300;
    }
    this.oldStars = scene.meshes.filter((m) => /^star\d+$/.test(m.name) && m.isEnabled());
    for (const m of this.oldStars) m.setEnabled(false);
    this.glow = scene.getGlowLayerByName('glow');
    // Softer daylight than space (the space lights are strong for dark colours).
    this.lights = ['sky', 'sun'].map((n) => scene.getLightByName(n)).filter(Boolean);
    this.saved.light = this.lights.map((l) => l.intensity);
    this.saved.sunDir = scene.getLightByName('sun')?.direction.clone();
    if (!roadPreview) for (const l of this.lights) l.intensity *= l.name === 'sun' ? 0.5 : 0.75;
    this.dayLight = this.lights.map((l) => l.intensity);

    // Our own camera: perspective, from above, circling the mountain with you.
    this.camera = new BABYLON.TargetCamera('climb-cam', new BABYLON.Vector3(0, 20, -120), scene);
    this.camera.fov = 0.8;
    this.camera.minZ = 0.5;
    this.camera.maxZ = 4000;
    if (!roadPreview) scene.activeCamera = this.camera;
    this.zoom = ZOOM.start;
    this.look = null;
    this.camAngle = 0;

    this.makeBackdrop();
    // The peaks: the one you're on, and the next one (with a bridge to it).
    this.peaks = [];
    this.cur = 0;
    // (Back from space: build the peaks up to the one you were on. Only the
    // one before, that one and the next are kept, like when you climb them.)
    const first = resume ? Math.max(0, Math.floor(resume.peak) || 0) : 0;
    for (let k = 0; k <= first + 1; k++) {
      this.makePeak(k);
      if (this.peaks[k - 3]) this.dropPeak(this.peaks[k - 3]);
    }
    this.cur = first;
    this.backdrop.position.set(this.P.cx, 0, this.P.cz);
    this.collected = resume?.collected || 0;
    this.coins = resume?.coins || 0;
    this.zombies = [];
    this.zClock = 0;          // seconds on this peak (zombies start after a while)
    this.nextZombie = ZOMBIES_AFTER;

    this.runners = [];
    this.addRunner(0);
    if (driver) this.runners[0].color = driver;
    this.makeCart(paint);
    this.makeChickens();
    // (the very start: no trailer yet - it's at the farm, with the chickens)
    if (!resume && this.cur === 0) this.makeFarm();
    this.started = false;
    this.lost = false;
    if (roadPreview) {
      this.cart.model.setEnabled(false);
      for (const r of this.runners) r.model.setEnabled(false);
      return;
    }
    this.makeHud();
    if (resume) this.resumeAtTop(resume);
    else if (dropOff) this.startClimbing();
    else this.askZombies();
    this.setUpTouch();
    if (dropOff) this.dropOff(!!resume);
    this.stopFrames = world.onFrame((now, dt) => this.update(now, dt));
    window.mountain = this; // for testing from the browser console
  }

  get P() { return this.peaks[this.cur]; }

  prepareRoadView(joinX, jeepScale) {
    const { a0 } = this.P;
    const start = roadSpot(this.P, a0);
    const ahead = roadSpot(this.P, a0 + 0.015).subtract(start);
    this.roadScale = jeepScale / this.cart.jeep.scaling.x;
    this.root.scaling.setAll(this.roadScale);
    this.root.rotation.y = -faceAlong(ahead);
    const anchor = BABYLON.Vector3.TransformCoordinates(start, this.root.computeWorldMatrix(true));
    this.root.position.set(joinX - anchor.x, -anchor.y, -anchor.z);
  }

  enterFromRoad(entry) {
    const fromRoad = BABYLON.Matrix.Invert(this.root.computeWorldMatrix(true));
    const map = (p) => BABYLON.Vector3.TransformCoordinates(p, fromRoad);
    this.root.position.setAll(0);
    this.root.rotation.setAll(0);
    this.root.scaling.setAll(1);
    entry.land.rotationQuaternion = BABYLON.Quaternion.Identity();
    fromRoad.decompose(entry.land.scaling, entry.land.rotationQuaternion, entry.land.position);
    entry.land.parent = this.root;
    this.mats.push(...entry.materials);
    this.saved = { ...entry.saved, sunDir: this.saved.sunDir };
    this.oldStars = entry.stars;
    for (const m of this.oldStars) if (!m.isDisposed()) m.setEnabled(false);

    const p = map(entry.position);
    p.y = groundAt(this.P, p.x, p.z, p.y + 0.5);
    const forward = BABYLON.Vector3.TransformNormal(BABYLON.Axis.X, fromRoad);
    this.placeCart(p, faceAlong(forward));
    this.cart.speed = Math.min(entry.speed / this.roadScale, DRIVE + 5);
    this.cart.model.setEnabled(true);
    Object.assign(this.runners[0], { x: p.x, y: p.y, z: p.z });
    this.runners[0].model.setEnabled(true);
    this.camAngle = Math.atan2(p.x - this.P.cx, this.P.cz - p.z);
    this.look = map(entry.look);
    const offset = map(entry.camera).subtract(this.look);
    this.camDist = offset.length();
    this.camDir = offset.normalize();
    this.camera.position.copyFrom(map(entry.camera));
    this.camera.setTarget(this.look);
    this.camera.fov = entry.fov;
    const { scene } = this;
    scene.activeCamera = this.camera;
    scene.clearColor = entry.sky;
    scene.fogColor = entry.fog;
    scene.fogMode = BABYLON.Scene.FOGMODE_LINEAR;
    scene.fogStart = entry.fogStart / this.roadScale;
    scene.fogEnd = entry.fogEnd / this.roadScale;
    this.lights.forEach((l, i) => { l.intensity = entry.light[i]; });
    this.dayLight = entry.light;
    this.roadPreview = false;
    this.roadCameraBlend = true;
    this.makeHud();
    this.startClimbing();
    this.setUpTouch();
    this.stopFrames = this.world.onFrame((now, dt) => this.update(now, dt));
    window.mountain = this;
  }

  destroy() {
    this.destroyed = true;
    this.stopFrames?.();
    this.stopTouch?.();
    const { scene } = this;
    if (!this.roadPreview) {
      scene.activeCamera = this.saved.camera;
      scene.clearColor = this.saved.clear;
      scene.fogMode = this.saved.fogMode;
      scene.fogColor = this.saved.fogColor;
      scene.fogStart = this.saved.fogStart;
      scene.fogEnd = this.saved.fogEnd;
      this.lights.forEach((l, i) => { l.intensity = this.saved.light?.[i] ?? l.intensity; });
      if (this.saved.sunDir) scene.getLightByName('sun').direction.copyFrom(this.saved.sunDir);
      for (const m of this.oldStars) if (!m.isDisposed()) m.setEnabled(true);
    }
    this.clearZombies();
    this.clearSwarm();
    this.clearBridgeCrowd();
    for (const L of this.lamps) L.dispose();
    for (const P of this.peaks) if (P) this.dropPeak(P);
    this.root.dispose(false, false);
    for (const m of this.mats) m.dispose(false, true);
    this.camera.dispose();
    if (!this.roadPreview) this.ui.innerHTML = '';
  }

  mat(color, { glow = 0, alpha = 1, shiny = 0.08 } = {}, list = this.mats) {
    const m = new BABYLON.StandardMaterial('climb', this.scene);
    m.diffuseColor = hex(color);
    m.specularColor = new BABYLON.Color3(shiny, shiny, shiny);
    if (glow) m.emissiveColor = hex(color).scale(glow);
    if (alpha < 1) m.alpha = alpha;
    list.push(m);
    return m;
  }

  // ---------- Ground, far mountains, clouds (they move along with you) ----------

  makeBackdrop() {
    const { scene } = this;
    this.backdrop = new BABYLON.TransformNode('backdrop', scene);
    this.backdrop.parent = this.root;
    const ground = BABYLON.MeshBuilder.CreateGround('fields', { width: 4000, height: 4000 }, scene);
    ground.position.y = -0.6;
    ground.material = this.mat('#6fae45');
    ground.parent = this.backdrop;
    const river = BABYLON.MeshBuilder.CreateGround('river', { width: 26, height: 4000 }, scene);
    river.position.set(180, -0.5, 0);
    river.rotation.y = 0.5;
    river.material = this.mat('#4aa8e0', { glow: 0.2, shiny: 0.6 });
    river.parent = this.backdrop;
    if (this.roadPreview) {
      ground.setEnabled(false);
      river.setEnabled(false);
    }
    // Far away mountains with snowy tops, all the way round.
    const far = this.mat('#7d93b8');
    const farSnow = this.mat('#eef4ff', { glow: 0.3 });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU;
      const d = 620 + (i % 3) * 160;
      const h = 110 + ((i * 37) % 90);
      const x = Math.sin(a) * d;
      const z = Math.cos(a) * d;
      const m = BABYLON.MeshBuilder.CreateCylinder('far', { diameterTop: 0, diameterBottom: h * 1.8, height: h, tessellation: 5 }, scene);
      m.position.set(x, h / 2 - 1, z);
      m.rotation.y = i;
      m.material = far;
      m.parent = this.backdrop;
      const cap = BABYLON.MeshBuilder.CreateCylinder('farsnow', { diameterTop: 0, diameterBottom: h * 0.5, height: h * 0.28, tessellation: 5 }, scene);
      cap.position.set(x, h * 0.86 - 1, z);
      cap.rotation.y = i;
      cap.scaling.setAll(1.03);
      cap.material = farSnow;
      cap.parent = this.backdrop;
    }
    // Fluffy clouds drifting round the mountain you're on.
    const cloudMat = this.mat('#ffffff', { glow: 0.75, alpha: 0.92 });
    this.clouds = [];
    for (let i = 0; i < 16; i++) {
      const c = new BABYLON.TransformNode('cloud', scene);
      c.parent = this.root;
      c.angle = Math.random() * TAU;
      c.spread = Math.random();
      c.lift = Math.random();
      for (let k = 0; k < 5; k++) {
        const puff = BABYLON.MeshBuilder.CreateSphere('puff', { diameter: 6 + Math.random() * 6, segments: 8 }, scene);
        puff.material = cloudMat;
        puff.parent = c;
        puff.position.set((k - 2) * 3.5, Math.random() * 2, Math.random() * 3);
        puff.scaling.y = 0.6;
        this.glow?.addExcludedMesh(puff);
      }
      c.speed = 0.02 + Math.random() * 0.03;
      this.clouds.push(c);
    }
  }

  // ---------- A peak: the mountain, its spiral path, stars, and the bridge on ----------

  makePeak(k) {
    const { scene } = this;
    const theme = THEMES[k % THEMES.length];
    const loops = Math.min(MAX_LOOPS, FIRST_LOOPS + k);
    const prev = this.peaks[k - 1];
    const P = { k, theme, loops, cx: 0, cz: 0, mats: [], trees: [], gems: [], gaps: [], coins: [], segs: [], wides: [],
      wave: [k * 1.7 + 0.4, k * 2.3 + 1, k * 0.9 + 2] };
    // The spiral: the road starts at startA (on a later peak, on the side
    // facing the old one, at the height of the bridge), goes round `loops`
    // times, then there's the flat summit, then the tip.
    P.startA = prev ? prev.outA + Math.PI : 0.25;
    P.startY = prev ? Math.min(prev.summitY, START_CAP) : 0;
    P.below = prev ? BELOW_IN : LOOP_IN;
    P.aTop = P.startA + loops * TAU;
    P.sLen = SUMMIT_LEN / (TOP_R + 2);
    P.aEnd = P.aTop + P.sLen;
    P.outA = P.aTop + P.sLen / 2; // (the bridge to the next peak leaves from the middle of the summit)
    P.summitY = P.startY + loops * LOOP_RISE;
    P.aApex = P.aEnd + TAU * TOP_R / LOOP_IN;
    P.peak = baseY(P, P.aApex);
    const R = (a) => TOP_R + LOOP_IN * (P.aEnd - a) / TAU;
    // (a later peak's road reaches back a bit past where the bridge lands; on
    // the first, it starts flat across the meadow, then goes up)
    P.a0 = P.startA - (prev ? 6 : 30) / R(P.startA);
    P.aKnee = P.a0 - TAU;
    P.rKnee = R(P.aKnee);
    P.pathStart = P.a0 + 0.6 / R(P.a0);
    this.planRoad(P);
    P.baseR = cr(P, aOfY(P, 0)) + ROAD_WIDE + 2;
    // Where it stands: the first in the middle, each next one out beyond the
    // last one's summit, a rope bridge away.
    if (prev) {
      const fromD = wobble(prev, prev.outA, cr(prev, prev.outA) + roadW(prev, prev.outA) + 0.6);
      const toD = wobble(P, P.startA, cr(P, P.startA) + roadW(P, P.startA) + 0.6);
      // (only the roads need room: below where both roads start, their
      // bottoms can run into each other, like a mountain range)
      const out = (Q, y) => Math.max(0, cr(Q, aOfY(Q, y))) + ROAD_WIDE + WOBBLE * 1.2;
      let D = fromD + BRIDGE_MIN + toD;
      for (let y = Math.min(prev.startY, P.startY); y <= Math.max(prev.summitY, P.summitY); y += 2) D = Math.max(D, out(prev, y) + out(P, y) + 4);
      P.cx = prev.cx + Math.sin(prev.outA) * D;
      P.cz = prev.cz - Math.cos(prev.outA) * D;
    }
    P.node = new BABYLON.TransformNode(`peak${k}`, scene);
    P.node.parent = this.root;
    this.makeTerrain(P);
    // (where the foot of it is, all the way round)
    P.foot = new Float32Array(64);
    for (let i = 0; i < 64; i++) {
      const th = i / 64 * TAU;
      let d = P.baseR + 12;
      while (d > 4 && terrainH(P, P.cx + Math.sin(th) * d, P.cz - Math.cos(th) * d) < 0.3) d -= 1;
      P.foot[i] = d + 1.5;
    }
    this.makeRoadThings(P);
    // A ring of forest all the way round the bottom (where the zombies come from).
    this.makeForest(P);
    this.peaks[k] = P;
    // The bridge from the peak before to this one.
    if (prev) this.makeBridge(prev, P);
    this.makeShip(P);
    return P;
  }

  // Plan the road: where the wide bits are, and the gaps (the jetpack, or a
  // coin bridge, gets you over those). Later peaks have more gaps.
  planRoad(P) {
    const rand = seeded(7 + P.k * 31);
    const gapChance = Math.min(0.2, 0.08 + 0.03 * P.k);
    // Three big flat areas cut into the mountain, spread up it and round it:
    // the road one loop up is cut away right down to the road below, so
    // there's a wide flat floor with a tall cliff behind it - and a long gap
    // in the upper road, for a rope bridge (built with coins).
    const plazas = [];
    // (in order up the mountain)
    const from = P.startA + 0.8 * TAU;
    const to = P.aTop - 1.6;
    // (the first peak: the first one is the farm 🐔, see makeFarm. Its floor
    // is a little way up the road from the start, round on the far side from
    // the next peak - so the camera never has to rise up over that one to
    // watch you pick up the chickens)
    if (!P.k) {
      const half = PLAZA_LEN / cr(P, P.startA + TAU) / 2;
      const floor = P.startA + 1.2 + (((P.outA + Math.PI - P.startA - 1.2) % TAU) + TAU) % TAU;
      plazas.push([floor + TAU - half, floor + TAU + half]);
    }
    for (let i = plazas.length; i < PLAZAS; i++) {
      let a0 = from + (to - from) * (i + 0.3 + rand() * 0.4) / PLAZAS;
      // (round the mountain from each other - never one right above another)
      const near = (x) => plazas.some(([p0]) => Math.abs(turn(x - p0)) < 1.8);
      const a = a0;
      for (let n = 1; n <= 14 && (near(a0) || a0 + PLAZA_LEN / cr(P, a0) > P.aTop - 0.5); n++) a0 = a + Math.ceil(n / 2) * 0.9 * (n % 2 ? 1 : -1);
      const a1 = a0 + PLAZA_LEN / cr(P, a0);
      if (a1 < P.aTop - 0.5) plazas.push([a0, a1]);
    }
    plazas.sort((x, y) => x[0] - y[0]);
    // (no other gaps in or right under a flat area)
    const clear = (x0, x1) => plazas.every(([p0, p1]) => (x1 < p0 - 0.3 || x0 > p1 + 0.3) && (x1 < p0 - TAU - 0.3 || x0 > p1 - TAU + 0.3));
    let a = P.startA;
    let wide = 0;
    let gapBefore = true;
    let pi = 0;
    if (P.k) P.wides.push([P.a0, P.startA + 10 / cr(P, P.startA)]); // (a wide landing where the bridge comes in)
    while (a < P.aTop - 1e-6) {
      let len = Math.min((8 + rand() * 6) / cr(P, a), P.aTop - a);
      const plaza = pi < plazas.length && a + len >= plazas[pi][0] - 1e-6 ? plazas[pi++] : null;
      if (plaza) len = Math.max(0, plaza[0] - a);
      if (!wide && rand() < 0.15 + 0.02 * P.k) wide = 2 + Math.floor(rand() * 3);
      const seg = { a0: a, a1: a + len, gapAfter: false };
      if (len > 1e-6) P.segs.push(seg);
      else if (P.segs.length) P.segs[P.segs.length - 1].gapAfter = true;
      if (wide) {
        P.wides.push([seg.a0, seg.a1]);
        wide -= 1;
      }
      a += len;
      if (plaza) {
        P.gaps.push({ a0: plaza[0], a1: plaza[1], y: baseY(P, plaza[0]), built: false, plaza: true });
        P.wides.push([plaza[0], plaza[1]]); // (a deeper floor)
        seg.gapAfter = true;
        a = plaza[1];
        gapBefore = true;
        continue;
      }
      const gap = (4.5 + rand() * 1.5) / cr(P, a);
      if (!gapBefore && a > P.startA + 0.6 * TAU && a + gap < P.aTop - 0.4 && rand() < gapChance
        && P.gaps.length < Math.min(MAX_GAPS, 4 + 2 * P.k) && clear(a, a + gap)) {
        P.gaps.push({ a0: a, a1: a + gap, y: baseY(P, a), built: false });
        seg.gapAfter = true;
        a += gap;
        gapBefore = true;
      } else {
        gapBefore = false;
      }
    }
    P.wides.push([P.aTop, P.aEnd]); // (the summit)
    // How wide the road is all the way along, ready to look up (the wide bits
    // widen and narrow gently).
    P.wStep = 0.004;
    const n = Math.ceil((P.aEnd - P.a0) / P.wStep) + 2;
    P.wTab = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = P.a0 + i * P.wStep;
      const T = 3 / cr(P, x);
      let w = 0;
      for (const [w0, w1] of P.wides) w = Math.max(w, x < w0 ? 1 - (w0 - x) / T : x > w1 ? 1 - (x - w1) / T : 1);
      w = Math.max(0, Math.min(1, w));
      P.wTab[i] = ROAD + (ROAD_WIDE - ROAD) * w * w * (3 - 2 * w);
    }
  }

  // The mountain: ONE mesh. It's a long strip that winds round with the road:
  // each column goes across from the middle of the road at `a`, up the cliff,
  // to the middle of the road one loop higher. So the road edges and the cliffs
  // are sharp, and it takes few points (it's quick to draw on the iPad).
  makeTerrain(P) {
    const { scene } = this;
    const theme = P.theme;
    const rand = seeded(91 + P.k * 17);
    // Columns: closer together along the road, further apart down below.
    // (Two right next to each other where the road suddenly changes - the
    // ends of the road and of each gap - so those are straight walls.)
    const breaks = [P.a0, P.aTop, P.aEnd];
    for (const g of P.gaps) breaks.push(g.a0, g.a1);
    for (const b of [...breaks]) breaks.push(b - TAU);
    breaks.sort((x, y) => x - y);
    const aMin = Math.min(aOfY(P, 0), P.a0) - TAU - 0.05;
    const cols = [];
    let bi = 0;
    for (let a = aMin; a < P.aApex;) {
      cols.push(a);
      let next = a + Math.min(0.12, (a < P.aKnee ? 2.5 : 0.9) / Math.max(4, cr(P, a)));
      while (bi < breaks.length && breaks[bi] <= a + 1e-5) bi++;
      if (bi < breaks.length && breaks[bi] < next) {
        const b = breaks[bi++];
        if (b - 2e-4 > a) cols.push(b - 2e-4);
        next = b + 2e-4;
      }
      a = next;
    }
    cols.push(P.aApex);
    // Rows across each column (in from the middle of the lower road): its
    // inner half (dirt, then a strip of grass at the edge), up the cliff, the
    // higher road's outer half (grass at the edge, then dirt). Where the
    // colour or the slope changes suddenly there are two rows in the same
    // place, so the edge is crisp.
    const ROWS = 13;
    const CREASES = [1, 3, 8, 10];
    const pos = [];
    const colors = [];
    const uvs = [];
    const idx = [];
    const rock = hex(theme.rock);
    const dirt = hex(theme.dirt);
    const verge = hex(theme.path);
    const grass = hex(theme.base);
    const top = hex(theme.top);
    const deep = hex(theme.stone);
    const floor = hex(theme.floor);
    const inGap = (a) => P.gaps.some((g) => a > g.a0 && a < g.a1);
    const inPlaza = (a) => P.gaps.some((g) => g.plaza && a > g.a0 - 1e-4 && a < g.a1 + 1e-4);
    let u = 0;
    cols.forEach((lo, i) => {
      if (i) u += (lo - cols[i - 1]) * Math.max(4, cr(P, lo)) / 9;
      const hi = lo + TAU;
      const rl = cr(P, lo);
      const span = rl - cr(P, hi);
      let hl = roadW(P, lo);
      let hh = roadW(P, hi);
      if (hl + hh > span - 0.4) {
        const k = (span - 0.4) / (hl + hh);
        hl *= k;
        hh *= k;
      }
      const yl = roadY(P, lo);
      const yh = roadY(P, hi);
      const cliff = span - hh - hl;
      const e1 = Math.max(0, hl - VERGE);
      const e2 = span - Math.max(0, hh - VERGE);
      const xs = [0, e1, e1, hl, hl, hl + cliff * 0.25, hl + cliff * 0.5, hl + cliff * 0.75, span - hh, span - hh, e2, e2, span];
      for (let j = 0; j < ROWS; j++) {
        let xin = xs[j];
        let y = j <= 3 ? yl : j >= 9 ? yh : yl + (yh - yl) * (xin - hl) / Math.max(1e-6, cliff);
        const lower = j <= 3;
        const upper = j >= 9;
        const A = lower ? lo : hi;
        let c;
        if ((lower || upper) && (lower ? hl : hh) > 0.05 && !inGap(A)) {
          // The road: dirt, with grass along the edges (none on the side of a flat area).
          const edge = j === 2 || j === 3 || j === 9 || j === 10;
          c = (edge ? (lower && inPlaza(hi) ? floor : verge) : dirt).scale(0.94 + 0.1 * rand());
        } else {
          // (rough rock on the cliffs)
          if (j >= 5 && j <= 7 && cliff > 1 && !inPlaza(hi)) {
            xin += (rand() - 0.5) * Math.min(0.8, cliff * 0.2);
            y += (rand() - 0.5) * 0.8;
          }
          const h = Math.max(0, y);
          c = h > P.summitY + 0.5 ? top
            : h < 1.2 ? grass
              : BABYLON.Color3.Lerp(rock, grass, Math.max(0, 1 - h / 9) * 0.7);
          if ((lower || upper) && inGap(A)) c = deep; // (down in a gap)
          if ((j >= 4 && inPlaza(hi)) || (lower && inPlaza(lo))) c = floor; // (a big flat area)
          c = c.scale(0.86 + 0.22 * rand());
        }
        if (rl - xin < 0) y = pairH(P, lo, 0); // (right in the middle: the very tip)
        y = Math.max(0, y);
        const d = wobble(P, lo, Math.max(0, rl - xin));
        pos.push(P.cx + Math.sin(lo) * d, y, P.cz - Math.cos(lo) * d);
        colors.push(c.r, c.g, c.b, 1);
        uvs.push(u, y / 9 + j * 0.05);
      }
      if (i) {
        const p0 = (i - 1) * ROWS;
        const p1 = i * ROWS;
        for (let j = 0; j < ROWS - 1; j++) {
          if (CREASES.includes(j)) continue;
          idx.push(p0 + j, p1 + j, p0 + j + 1, p1 + j, p1 + j + 1, p0 + j + 1);
        }
      }
    });
    const normals = [];
    BABYLON.VertexData.ComputeNormals(pos, idx, normals);
    const vd = new BABYLON.VertexData();
    vd.positions = pos;
    vd.indices = idx;
    vd.normals = normals;
    vd.colors = colors;
    vd.uvs = uvs;
    const mesh = new BABYLON.Mesh(`ground${P.k}`, scene);
    vd.applyToMesh(mesh);
    const mat = new BABYLON.StandardMaterial('mountain', scene);
    mat.diffuseTexture = rockTexture(scene, '#d4d4d4', P.k + 3);
    mat.specularColor = new BABYLON.Color3(0.04, 0.04, 0.04);
    mat.backFaceCulling = false;
    if (theme.glowTop) mat.emissiveColor = hex(theme.top).scale(0.05);
    P.mats.push(mat);
    mesh.material = mat;
    mesh.parent = P.node;
    mesh.subdivide(40); // (quicker to find where a tap lands)
    P.terrain = mesh;
  }

  // ---------- The spaceship 🚀 (and coming back from space) ----------

  // Parked at the far end of the summit, out towards the edge, nose pointing
  // along the road.
  makeShip(P) {
    const a = P.outA + P.sLen * 0.32;
    const pos = roadSpot(P, a, 1.6, P.summitY);
    const model = this.world.spawn('ship', SHIP_SIZE);
    model.parent = P.node;
    model.position.set(pos.x, P.summitY + 0.9, pos.z);
    model.rotation.y = -a + Math.PI / 2;
    P.trees.push(model); // (its own paint: thrown away with the peak)
    // A glowing ring on the ground round it.
    const ring = BABYLON.MeshBuilder.CreateTorus('ship-ring', { diameter: SHIP_SIZE * 1.15, thickness: 0.18, tessellation: 40 }, this.scene);
    ring.material = this.mat('#7fe3ff', { glow: 1 }, P.mats);
    ring.parent = P.node;
    ring.position.set(pos.x, P.summitY + 0.1, pos.z);
    P.ship = { a, pos, model, ring, y: P.summitY + 0.9 };
  }

  // Put e (a climber, the jeep, a chicken, a zombie) on the road at a, `off`
  // out from its middle (dy above it), facing up the road.
  putOnRoad(e, a, off = 0, dy = 0) {
    const P = this.P;
    const p = roadSpot(P, a, off);
    e.x = p.x;
    e.z = p.z;
    e.y = p.y + dy;
    e.ra = a;
    e.off = off;
    e.fallFrom = p.y;
    e.face = faceAlong(roadSpot(P, a + 0.02, off).subtract(p));
  }

  // Park the jeep on the road at a (dir: 1 = facing up the road, -1 = down).
  parkCart(a, off, dir) {
    const c = this.cart;
    this.putOnRoad(c, a, off);
    c.yaw = c.face + (dir < 0 ? Math.PI : 0);
    c.speed = 0;
    c.steer = 0;
    this.showCart();
    if (this.trailer?.hitched) this.trailerBehind();
  }

  // Back from space: on the summit by the ship, with the cart and its
  // trailer of chickens. (The game then carries on over the bridge to the next peak.)
  resumeAtTop(R) {
    const P = this.P;
    if (R.players > 1) this.addPlayer2();
    const R0 = pathR(P, P.aTop);
    const a = P.ship.a - 3.6 / R0;
    this.runners.forEach((r, i) => {
      this.putOnRoad(r, a - i * 1.6 / R0, i ? -1.6 : 0, 0.2);
      Object.assign(r, { vy: 0, ground: false, dir: 1, fuel: 1 });
    });
    this.trailer.hitched = true;
    this.parkCart(a - TRAIL / R0, 0, 1);
    this.cart.held = this.runners[0];
    this.chickensIn();
    this.camAngle = P.ship.a - 0.4;
    this.shipArmed = false; // (walk away from it before it'll take you again)
    this.zombiesOn = R.zombiesOn !== false;
    this.started = true;
    this.zClock = 0;
    this.nextZombie = ZOMBIES_FOLLOW;
  }

  // Came by rocket to the bottom (never been up a peak yet): no question
  // about zombies, it uses the last choice.
  startClimbing() {
    let on = true;
    try { on = localStorage.getItem('donovan-mountain-zombies') !== 'off'; } catch { /* fine */ }
    this.zombiesOn = on;
    this.started = true;
  }

  // The rocket drops you off: down it comes, out hop the climbers, and off it
  // flies again. On top of a peak (top = true) it's that peak's ship (the
  // next peak has its own); at the bottom it's a rocket just for the ride.
  dropOff(top) {
    const P = this.P;
    let sh = P.ship;
    if (!top) {
      const r = this.runners[0];
      const a = r.ra + 0.05;
      const pos = roadSpot(P, a, ROAD + 4.5, 0);
      const model = this.world.spawn('ship', SHIP_SIZE);
      model.parent = this.root;
      model.rotation.y = -a + Math.PI / 2;
      sh = { model, y: 0.9, pos };
    }
    this.arriving = true;
    for (const r of this.runners) r.model.setEnabled(false);
    const { x, z } = sh.pos;
    this.world.animate(1600, (t) => {
      const e = 1 - (1 - t) * (1 - t); // fast, then slowing down to land
      const y = sh.y + 60 * (1 - e);
      sh.model.position.set(x, y, z);
      this.rocketSmoke(x, y - 1, z);
    }, () => {
      if (this.destroyed) return;
      this.arriving = false;
      for (const r of this.runners) r.model.setEnabled(true);
      bawk(0.25, 1);
      this.banner(`🚀 ${P.theme.icon} Mountain Planet!`, top ? `Peak ${this.cur + 1} - on to the next one!` : 'Drive the jeep 🚙 to the top!');
      // Off it goes again.
      if (top) {
        P.ship = null;
        sh.ring.dispose();
      }
      this.world.animate(1600, (t) => {
        const y = sh.y + 60 * t * t;
        sh.model.position.set(x, y, z);
        this.rocketSmoke(x, y - 1, z);
      }, () => sh.model.dispose(false, true));
    });
  }

  // A puff of rocket smoke at (x, y, z) that fades away.
  rocketSmoke(x, y, z) {
    if (this.destroyed) return;
    if (!this.smokeMats) this.smokeMats = [this.mat('#ffb347', { glow: 1 }), this.mat('#fff2c4', { glow: 1 })];
    const b = BABYLON.MeshBuilder.CreateSphere('smoke', { diameter: 0.6 + Math.random() * 0.8, segments: 4 }, this.scene);
    b.material = this.smokeMats[Math.random() < 0.5 ? 0 : 1];
    b.position.set(x + (Math.random() - 0.5) * 1.5, y, z + (Math.random() - 0.5) * 1.5);
    this.world.animate(500, (q) => { b.visibility = 1 - q; }, () => b.dispose());
  }

  // Where the game is up to, to carry on after a trip to space.
  toTrip() {
    return { peak: this.cur, coins: this.coins, collected: this.collected, zombiesOn: this.zombiesOn, players: this.runners.length };
  }

  // Bob the ship, and get in if a climber walks into it.
  updateShip(now) {
    const P = this.P;
    const sh = P.ship;
    if (!sh) return false;
    sh.model.position.y = sh.y + Math.sin(now / 500) * 0.25;
    sh.ring.scaling.setAll(1 + 0.06 * Math.sin(now / 250));
    if (this.crossing) return false;
    const near = (r) => Math.hypot(r.x - sh.pos.x, r.z - sh.pos.z) < SHIP_REACH && Math.abs(r.y - P.summitY) < 1.5;
    if (!this.shipArmed) {
      if (!this.runners.some(near)) this.shipArmed = true;
      return false;
    }
    const r = this.runners.find(near);
    if (!r) return false;
    this.blastOff();
    return true;
  }

  // A tap on the ship (from near the top): get in. at = canvas pixels.
  tapShip(at) {
    const P = this.P;
    const sh = P?.ship;
    if (!sh || this.leaving || this.lost || !this.started || !this.onSpace) return false;
    const high = this.crossing || this.runners.some((r) => r.y > P.summitY - LOOP_RISE * SHIP_TAP_LOOPS);
    if (!high) return false;
    const eng = this.scene.getEngine();
    const view = this.camera.viewport.toGlobal(eng.getRenderWidth(), eng.getRenderHeight());
    const p = BABYLON.Vector3.Project(sh.model.position, BABYLON.Matrix.Identity(), this.scene.getTransformMatrix(), view);
    const onScreen = p.z > 0 && p.z < 1 && p.x > 0 && p.y > 0 && p.x < eng.getRenderWidth() && p.y < eng.getRenderHeight();
    if (!onScreen || Math.hypot(p.x - at.x, p.y - at.y) > eng.getRenderWidth() * 0.08) return false;
    this.blastOff();
    return true;
  }

  // Everyone climbs aboard, and up and away it goes!
  blastOff() {
    if (this.leaving || !this.onSpace) return;
    this.leaving = true;
    const P = this.P;
    const sh = P.ship;
    const trip = this.toTrip();
    if (!this.atFarm()) trip.chickens = this.chickens.length;
    for (const r of this.runners) r.model.setEnabled(false);
    this.banner('🚀 3, 2, 1... Blast off!', 'Off to space!');
    const from = sh.model.position.clone();
    const size = sh.model.scaling.clone();
    this.world.animate(1600, (t) => {
      sh.model.position.set(from.x, from.y + 60 * t * t, from.z);
      sh.model.scaling.copyFrom(size.scale(1 + t));
      this.rocketSmoke(from.x, from.y + 60 * t * t - 1, from.z);
    }, () => {
      if (!this.destroyed) this.onSpace(trip);
    });
  }

  // The forest round a peak: lots of simple pine trees, all drawn in one go
  // (so it's light). A clearing where the path starts on the first peak.
  makeForest(P) {
    const { scene } = this;
    const leaf = { 'Green Peak': '#2f7d4a', 'Rocky Peak': '#3d6a48', 'Snow Peak': '#dfeaf6', Volcano: '#3a302c', 'Crystal Peak': '#9a72ee' }[P.theme.name] || '#2f7d4a';
    const tree = coloredMesh(scene, [
      ['cyl', { diameterTop: 0, diameterBottom: 2.6, height: 2.6, tessellation: 7 }, 0, 3.3, leaf],
      ['cyl', { diameterTop: 0.4, diameterBottom: 3.4, height: 2.8, tessellation: 7 }, 0, 2.2, leaf],
      ['cyl', { diameterTop: 0.6, diameterBottom: 4.2, height: 2.6, tessellation: 7 }, 0, 1.2, shadeHex(leaf, 0.85)],
      ['cyl', { diameter: 0.55, height: 1.2, tessellation: 6 }, 0, 0.1, '#6b4a2e'],
    ]);
    tree.parent = P.node;
    const mats = [];
    for (let i = 0; i < FOREST; i++) {
      const a = Math.random() * TAU;
      const d = P.baseR * 1.18 + 6 + Math.random() * 26;
      if (P.k === 0 && Math.abs(turn(a - 0.05)) < 0.42 && d < P.baseR * 1.18 + 22) continue; // (the clearing where you start)
      const x = P.cx + Math.sin(a) * d;
      const z = P.cz - Math.cos(a) * d;
      if (this.peaks.some((Q) => Q && Q !== P && Math.hypot(x - Q.cx, z - Q.cz) < Q.baseR * 1.2 + 4)) continue;
      const k = 0.8 + Math.random() * 0.7;
      mats.push(BABYLON.Matrix.Compose(new BABYLON.Vector3(k, k * (0.9 + Math.random() * 0.4), k),
        BABYLON.Quaternion.RotationYawPitchRoll(Math.random() * 6, 0, 0), new BABYLON.Vector3(x, 0, z)));
    }
    const buf = new Float32Array(mats.length * 16);
    mats.forEach((m, i) => m.copyToArray(buf, i * 16));
    tree.thinInstanceSetBuffer('matrix', buf, 16, true);
    P.mats.push(tree.material);
  }

  // Throw a peak away (it's far behind you now).
  dropPeak(P) {
    for (const t of P.trees) t.dispose(false, true);
    P.node.dispose(false, false);
    for (const m of P.mats) m.dispose(false, true);
    this.peaks[P.k] = null;
  }

  tree(P, x, y, z, tall) {
    const t = this.world.spawn(Math.random() < 0.5 ? 'pine' : 'pineCrooked', tall, { by: 'height' });
    t.parent = P.node;
    t.position.set(x, y, z);
    t.rotation.y = Math.random() * 6;
    P.trees.push(t); // (each tree has its own paint, thrown away with it)
    return t;
  }

  // Things along the road: trees, the flag on the summit, gold stars and coins.
  makeRoadThings(P) {
    const { scene } = this;
    const rand = seeded(13 + P.k * 7);
    // (each gap: where it is, for a quick "near it?" check)
    for (const g of P.gaps) {
      const m = (g.a0 + g.a1) / 2;
      const c = roadSpot(P, m);
      g.cx = c.x;
      g.cz = c.z;
      g.rad = (g.a1 - g.a0) * pathR(P, m) / 2 + ROAD_WIDE + 2;
    }
    // Trees here and there, on the inside of the road.
    for (const S of P.segs) {
      if (rand() >= P.theme.trees) continue;
      const a = S.a0 + (S.a1 - S.a0) * rand();
      const t = roadSpot(P, a, -(roadW(P, a) - 0.4));
      this.tree(P, t.x, t.y, t.z, 2.5 + rand() * 2);
    }
    // The flag on the summit.
    const sy = P.summitY;
    const fa = P.outA - P.sLen * 0.3;
    const flagAt = roadSpot(P, fa, -(roadW(P, fa) - 1.2), sy);
    const pole = BABYLON.MeshBuilder.CreateCylinder('pole', { diameter: 0.25, height: 6 }, scene);
    pole.position.set(flagAt.x, sy + 3, flagAt.z);
    pole.material = this.mat('#dddddd', {}, P.mats);
    pole.parent = P.node;
    P.flag = BABYLON.MeshBuilder.CreateBox('flag', { width: 3, height: 1.8, depth: 0.1 }, scene);
    P.flag.position.set(flagAt.x, sy + 5, flagAt.z);
    P.flag.material = this.mat('#ff4d4d', { glow: 0.3 }, P.mats);
    P.flag.parent = P.node;

    // Gold stars along the way, here and there across the road.
    const gemMat = glowMaterial(scene, '#ffd84d');
    P.segs.forEach((S, i) => {
      if (i % 3 !== 1) return;
      const g = BABYLON.MeshBuilder.CreatePolyhedron('star', { type: 1, size: 0.55 }, scene);
      g.material = gemMat;
      g.parent = P.node;
      const a = (S.a0 + S.a1) / 2;
      const off = (seededPick(i + P.k * 100) * 2 - 1) * (roadW(P, a) - 0.9);
      const p = roadSpot(P, a, off);
      p.y += 1.4;
      g.position.copyFrom(p);
      P.gems.push({ a, off, pos: p, m: g, star: true, lift: 1.4 });
    });

    // Coins 🪙 (for building bridges over gaps): on every other bit of road,
    // in the middle. And always enough: if you've picked up every coin so far,
    // you have the 3 you need at each gap (extra coins go just before a gap).
    const coinMat = glowMaterial(scene, '#ffae1f');
    let bank = 0;
    P.segs.forEach((S, i) => {
      let n = i % 2 ? 0 : 1;
      bank += n;
      if (S.gapAfter) {
        if (bank < COINS_PER_BRIDGE) {
          n += COINS_PER_BRIDGE - bank;
          bank = COINS_PER_BRIDGE;
        }
        bank -= COINS_PER_BRIDGE;
      }
      for (let k = 0; k < n; k++) {
        const c = BABYLON.MeshBuilder.CreateCylinder('coin', { diameter: 0.9, height: 0.14, tessellation: 18 }, scene);
        c.material = coinMat;
        c.parent = P.node;
        const a = S.a0 + (S.a1 - S.a0) * (n > 1 ? 0.15 + 0.6 * k / (n - 1) : 0.3);
        const p = roadSpot(P, a);
        p.y += 1.2;
        c.position.copyFrom(p);
        P.coins.push({ a, off: 0, pos: p, y: p.y, m: c, lift: 1.2 });
      }
    });
  }

  // Where the posts at end `end` of gap g go (0 = the lower end, 1 = the
  // upper end): one each side of the bridge.
  postSpots(P, g, end) {
    const pad = 0.35 / pathR(P, g.a0);
    const a = end ? g.a1 + pad : g.a0 - pad;
    return [-1, 1].map((side) => {
      const p = roadSpot(P, a, side * BRIDGE_W / 2, baseY(P, a) + 0.8);
      return p;
    });
  }

  // Bang in the posts at end `end` of gap g.
  placePosts(P, g, end) {
    const dark = this.mat('#6a4424', {}, P.mats);
    g.posts = g.posts || [];
    for (const p of this.postSpots(P, g, end)) {
      const post = BABYLON.MeshBuilder.CreateCylinder('post', { diameter: 0.35, height: 2.4, tessellation: 8 }, this.scene);
      post.position.copyFrom(p);
      post.material = dark;
      post.parent = P.node;
      g.posts.push(post);
      // (in it goes, with a thump)
      this.world.animate(250, (t) => { post.position.y = p.y + 1.5 * (1 - t); });
    }
    cluck(0.2, 0.7);
  }

  // The glowing see-through posts that show where to go next.
  ghostPosts() {
    if (this.ghost) return this.ghost;
    const { scene } = this;
    const node = new BABYLON.TransformNode('ghost-posts', scene);
    node.parent = this.root;
    const glow = this.mat('#ffe27a', { glow: 0.9, alpha: 0.45 });
    node.posts = [0, 1].map(() => {
      const m = BABYLON.MeshBuilder.CreateCylinder('ghost-post', { diameter: 0.4, height: 2.4, tessellation: 8 }, scene);
      m.material = glow;
      m.parent = node;
      return m;
    });
    node.ring = BABYLON.MeshBuilder.CreateTorus('ghost-ring', { diameter: BRIDGE_W + 0.8, thickness: 0.15, tessellation: 32 }, scene);
    node.ring.material = this.mat('#ffe27a', { glow: 1 });
    node.ring.parent = node;
    this.ghost = node;
    return node;
  }

  // A bridge over gap g: the same as the rope bridges between the mountains
  // - wooden planks, rope rails, posts at each end. It builds plank by plank
  // out from the end with the first posts (`from` = 0 or 1).
  buildGapBridge(P, g, start = 0) {
    const { scene } = this;
    g.building = true;
    const wood = this.mat('#9a6a3c', {}, P.mats);
    const dark = this.mat('#6a4424', {}, P.mats);
    const pad = 0.35 / pathR(P, g.a0);
    const from = g.a0 - pad;
    const len = g.a1 - g.a0 + 2 * pad;
    const n = Math.max(4, Math.ceil(len * pathR(P, g.a0) / 0.9));
    const planks = [];
    for (let i = 0; i < n; i++) {
      const mid = from + len * (i + 0.5) / n;
      const at = roadSpot(P, mid, 0, baseY(P, mid) - 0.12);
      const plank = BABYLON.MeshBuilder.CreateBox('plank', { width: 0.7, height: 0.2, depth: BRIDGE_W }, scene);
      plank.position.copyFrom(at);
      plank.rotation.y = -mid;
      plank.material = i % 3 ? wood : dark;
      plank.parent = P.node;
      plank.setEnabled(false);
      planks.push(plank);
    }
    if (start) planks.reverse();
    // Rope rails along both sides (the posts are in already).
    const rails = [];
    const rope = this.mat('#d8c08a', {}, P.mats);
    for (const side of [-1, 1]) {
      const at = (t) => {
        const a = from + len * t;
        return roadSpot(P, a, side * BRIDGE_W / 2, baseY(P, a) + 1.1);
      };
      const bits = 16;
      for (let i = 0; i < bits; i++) {
        const p0 = at(i / bits);
        const p1 = at((i + 1) / bits);
        const piece = BABYLON.MeshBuilder.CreateCylinder('rope', { diameter: 0.12, height: BABYLON.Vector3.Distance(p0, p1) + 0.05, tessellation: 6 }, scene);
        piece.position.copyFrom(p0.add(p1).scale(0.5));
        piece.lookAt(p1);
        piece.rotation.x += Math.PI / 2;
        piece.material = rope;
        piece.parent = P.node;
        rails.push(piece);
      }
    }
    for (const r of rails) r.setEnabled(false);
    // Plank by plank, then the ropes - and it's done.
    let shown = 0;
    this.world.animate(BUILD_MS, (t) => {
      while (shown < Math.ceil(t * n)) planks[shown++].setEnabled(true);
    }, () => {
      if (this.destroyed || P.node.isDisposed()) return;
      for (const r of rails) r.setEnabled(true);
      merge([...planks, ...rails, ...(g.posts || [])], P.node);
      g.posts = null;
      g.building = false;
      g.built = true;
      bawk(0.25, 1.1);
      // (the jeep's waiting at it with nobody in: a chicken drives it over to you)
      if (this.cart.waitGap === g && !this.cart.held && !this.crossing && !this.atFarm()) this.startChickenDrive(g);
      else this.banner('🌉 Bridge built!', this.cart.held ? 'Drive across!' : 'Now run back and drive the jeep across');
    });
  }

  // A rope bridge from the top of peak A to the start of the road on peak B:
  // wooden planks with a little sag, rope rails, posts at each end.
  makeBridge(A, B) {
    const { scene } = this;
    const from = roadSpot(A, A.outA, roadW(A, A.outA) + 0.6, A.summitY);
    const to = roadSpot(B, B.startA, roadW(B, B.startA) + 0.6, B.startY);
    const len = BABYLON.Vector3.Distance(from, to);
    const sag = Math.min(4, len * 0.04);
    const dir = to.subtract(from).normalize();
    const side = new BABYLON.Vector3(dir.z, 0, -dir.x);
    const at = (t) => BABYLON.Vector3.Lerp(from, to, t).add(new BABYLON.Vector3(0, -sag * Math.sin(Math.PI * t), 0));
    A.bridge = { from, to, len, at };
    const built = [];
    const wood = this.mat('#9a6a3c', {}, A.mats);
    const dark = this.mat('#6a4424', {}, A.mats);
    const rope = this.mat('#d8c08a', {}, A.mats);
    const turnY = Math.atan2(dir.x, dir.z);
    const planks = Math.ceil(len / 0.9);
    for (let i = 0; i <= planks; i++) {
      const p = at(i / planks);
      const plank = BABYLON.MeshBuilder.CreateBox('plank', { width: 3.4, height: 0.2, depth: 0.7 }, scene);
      plank.position.set(p.x, p.y - 0.1, p.z);
      plank.rotation.y = turnY;
      plank.material = i % 3 ? wood : dark;
      plank.parent = A.node;
      built.push(plank);
    }
    // Rope rails on both sides, in short straight bits that follow the sag.
    for (const s of [-1, 1]) {
      const bits = 24;
      for (let i = 0; i < bits; i++) {
        const p0 = at(i / bits).add(side.scale(s * 1.7)).add(new BABYLON.Vector3(0, 1.1, 0));
        const p1 = at((i + 1) / bits).add(side.scale(s * 1.7)).add(new BABYLON.Vector3(0, 1.1, 0));
        const piece = BABYLON.MeshBuilder.CreateCylinder('rope', { diameter: 0.12, height: BABYLON.Vector3.Distance(p0, p1) + 0.05, tessellation: 6 }, scene);
        piece.position.copyFrom(p0.add(p1).scale(0.5));
        piece.lookAt(p1);
        piece.rotation.x += Math.PI / 2;
        piece.material = rope;
        piece.parent = A.node;
        built.push(piece);
      }
      for (const end of [from, to]) {
        const post = BABYLON.MeshBuilder.CreateCylinder('post', { diameter: 0.35, height: 2.4, tessellation: 8 }, scene);
        post.position.copyFrom(end.add(side.scale(s * 1.8)).add(new BABYLON.Vector3(0, 0.8, 0)));
        post.material = dark;
        post.parent = A.node;
        built.push(post);
      }
    }
    merge(built, A.node);
  }

  // ---------- Climbers ----------

  addRunner(i) {
    const P = PLAYERS[i];
    const r = {
      i, name: P.name, color: P.color,
      x: 0, y: 0, z: 0, ra: 0, off: 0, face: 0, vy: 0, dir: 1, running: false, goal: null, aim: null, wantOff: 0, mode: 'point', ground: true,
      fuel: 1, boosting: false,
    };
    r.model = this.makeRunnerModel(P.color);
    this.runners.push(r);
    // (on the meadow, just before the road starts)
    this.putOnRoad(r, this.P.startA - (8 + i * 2.5) / pathR(this.P, this.P.startA), i ? 1.4 : -0.6);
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
    const part = (mesh, mat, x, y, z) => { mesh.material = mat; mesh.parent = node; mesh.position.set(x, y, z); return mesh; };
    part(BABYLON.MeshBuilder.CreateCapsule('body', { radius: 0.32, height: 1.1, tessellation: 10 }, scene), jacket, 0, 1.25, 0);
    part(BABYLON.MeshBuilder.CreateSphere('head', { diameter: 0.6, segments: 10 }, scene), skin, 0.04, 2.05, 0);
    part(BABYLON.MeshBuilder.CreateSphere('hair', { diameter: 0.62, segments: 10, slice: 0.55 }, scene), pants, 0.0, 2.1, 0);
    // Jetpack and its flame.
    part(BABYLON.MeshBuilder.CreateBox('pack', { width: 0.36, height: 0.7, depth: 0.5 }, scene), metal, -0.42, 1.35, 0);
    const flame = part(BABYLON.MeshBuilder.CreateCylinder('jet', { diameterTop: 0.34, diameterBottom: 0, height: 0.9, tessellation: 10 }, scene),
      glowMaterial(scene, '#ff9a2e'), -0.42, 0.6, 0);
    node.flame = flame;
    // A headlamp (it gets dark when the zombies come).
    part(BABYLON.MeshBuilder.CreateSphere('lamp', { diameter: 0.2, segments: 6 }, scene), glowMaterial(scene, '#fff3b0'), 0.3, 2.15, 0);
    const lamp = new BABYLON.PointLight('headlamp', new BABYLON.Vector3(0.6, 2.6, 0), scene);
    lamp.parent = node;
    lamp.diffuse = hex('#ffe7b0');
    lamp.specular = hex('#ffe7b0').scale(0.3);
    lamp.range = 16;
    lamp.intensity = 0;
    this.lamps = this.lamps || [];
    this.lamps.push(lamp);
    // Legs and arms swing from the hips and shoulders.
    const limb = (mat, x, y, len, w) => {
      const pivot = new BABYLON.TransformNode('limb', scene);
      pivot.parent = node;
      pivot.position.set(x, y, 0);
      const m = BABYLON.MeshBuilder.CreateBox('l', { width: w, height: len, depth: w }, scene);
      m.material = mat;
      m.parent = pivot;
      m.position.y = -len / 2;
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

  // ---------- Zombies ----------

  // Every frame (not on a bridge): bring on zombies now and then, move them,
  // and see if they bump anyone.
  zombieTime(s, now) {
    this.zClock += s;
    // 15 seconds in: here they come, out of the forest.
    if (!this.swarm && this.zClock >= ZOMBIES_AFTER) this.startSwarm(now);
    if (this.swarm) this.moveSwarm(s, now);
    // On later peaks, a whole crowd follows you over the rope bridge.
    if (this.cur > 0 && !this.bridgeCrowd && this.zClock >= ZOMBIES_FOLLOW) this.startBridgeCrowd(now);
    if (this.bridgeCrowd) this.moveBridgeCrowd(s, now);
    if (this.swarm) this.caveZombies(now);
    for (const z of [...this.zombies]) this.moveZombie(z, s, now);
  }

  // ---------- Caves 🕳️ ----------

  // A cave in the cliff at the back of each big flat area on peak P: a dark
  // hole with rocks round it.
  makeCaves(P) {
    const { scene } = this;
    P.caves = [];
    const dark = this.mat('#15120f', {}, P.mats);
    const rock = this.mat('#6f6a63', {}, P.mats);
    const rock2 = this.mat('#5a564f', {}, P.mats);
    for (const g of P.gaps.filter((q) => q.plaza)) {
      const a = g.a0 + (g.a1 - g.a0) * CAVE_AT - TAU; // (the floor is one loop below the gap in the road)
      const inner = -offRange(P, a, 0)[0];          // (how far in the floor goes, to the cliff at the back)
      const wall = roadSpot(P, a, -inner);
      const out = roadSpot(P, a, -inner + 1).subtract(wall);
      out.y = 0;
      out.normalize();
      const y = groundAt(P, wall.x + out.x * 1.5, wall.z + out.z * 1.5, wall.y + 1);
      const node = new BABYLON.TransformNode('cave', scene);
      node.parent = P.node;
      node.position.set(wall.x + out.x * 0.35, y, wall.z + out.z * 0.35);
      node.rotation.y = Math.atan2(out.x, out.z); // (local +z: out of the cliff)
      // The hole: a dark arch, a bit taller than a zombie.
      const hole = BABYLON.MeshBuilder.CreateDisc('caveHole', { radius: 1.7, tessellation: 24, arc: 0.5, sideOrientation: BABYLON.Mesh.DOUBLESIDE }, scene);
      hole.material = dark;
      hole.parent = node;
      hole.scaling.y = 1.5;
      hole.position.set(0, 0, 0.02);
      const floor = BABYLON.MeshBuilder.CreateBox('caveFloor', { width: 3.4, height: 0.05, depth: 1.2 }, scene);
      floor.material = dark;
      floor.parent = node;
      floor.position.set(0, 0.03, 0.4);
      // Rocks round the edge.
      for (let i = 0; i <= 8; i++) {
        const t = (i / 8) * Math.PI;
        const r = BABYLON.MeshBuilder.CreateBox('caveRock', { width: 0.8 + (i % 3) * 0.2, height: 0.7 + (i % 2) * 0.25, depth: 0.7 }, scene);
        r.material = i % 2 ? rock : rock2;
        r.parent = node;
        r.position.set(Math.cos(t) * 2, Math.sin(t) * 2.5 + 0.2, 0.15);
        r.rotation.set(0.3 * i, 0.5 * i, t);
      }
      P.caves.push({ x: node.position.x + out.x * 1.2, y, z: node.position.z + out.z * 1.2, next: 0, plaza: g });
    }
  }

  // Now and then a zombie comes out of a cave near you.
  caveZombies(now) {
    const P = this.P;
    if (!P.caves) this.makeCaves(P);
    for (const cave of P.caves) {
      if (this.zombies.length >= MAX_ZOMBIES) return;
      if (cave.plaza === this.farm?.plaza && this.farm.caveLeft > 0) continue;
      if (now < cave.next) continue;
      const near = this.runners.some((r) => Math.hypot(r.x - cave.x, r.z - cave.z) < CAVE_WAKE && Math.abs(r.y - cave.y) < CAVE_LEVEL);
      if (!near) continue;
      cave.next = now + (CAVE_EVERY[0] + Math.random() * (CAVE_EVERY[1] - CAVE_EVERY[0])) * 1000;
      this.addZombie(now, { x: cave.x, y: cave.y, z: cave.z });
    }
  }

  // ---------- The swarm ----------

  // The camera pulls back, dusk falls, and the swarm comes out of the trees
  // from all round the mountain.
  // A simple zombie (for crowds: drawn many times at once).
  crowdMesh() {
    const mesh = coloredMesh(this.scene, [
      ['box', { width: 0.22, height: 0.75, depth: 0.25 }, -0.17, 0.38, '#3e3a33'],   // legs
      ['box', { width: 0.22, height: 0.75, depth: 0.25 }, 0.17, 0.38, '#3e3a33'],
      ['box', { width: 0.72, height: 0.95, depth: 0.42 }, 0, 1.2, '#55658a'],       // shirt
      ['sph', { diameter: 0.6, segments: 6 }, 0, 1.95, '#86b07e'],                  // head
      ['box', { width: 0.16, height: 0.16, depth: 0.8, z: 0.38 }, -0.3, 1.5, '#86b07e'], // arms out in front
      ['box', { width: 0.16, height: 0.16, depth: 0.8, z: 0.38 }, 0.3, 1.5, '#86b07e'],
    ]);
    mesh.parent = this.root;
    return mesh;
  }

  startSwarm(now) {
    const P = this.P;
    const mesh = this.crowdMesh();
    const crowd = [];
    for (let i = 0; i < SWARM; i++) {
      crowd.push({
        a: Math.random() * TAU,
        d: P.baseR * 1.2 + 8 + Math.random() * 24, // (in among the trees)
        speed: SWARM_SPEED[0] + Math.random() * (SWARM_SPEED[1] - SWARM_SPEED[0]),
        wait: Math.random() * 6,                    // (they don't all come at once)
        phase: Math.random() * 10,
        gone: false,
      });
    }
    this.swarm = { P, mesh, crowd, buf: new Float32Array(SWARM * 16), nextToTrail: now };
    mesh.thinInstanceSetBuffer('matrix', this.swarm.buf, 16, false);
    // The big moment: pull back to see the whole mountain, and get dark.
    if (!this.nightfall) {
      this.nightfall = { t: 0 };
      this.zoomOverride = { until: now + 4500, dist: Math.max(150, P.peak * 2.2) };
      this.banner('🧟 Here they come!', 'Zombies from the forest - keep climbing!');
    }
  }

  moveSwarm(s, now) {
    const S = this.swarm;
    const P = S.P;
    if (P !== this.P) return;
    const m = new BABYLON.Matrix();
    const q = new BABYLON.Quaternion();
    const one = new BABYLON.Vector3(1, 1, 1);
    const pos = new BABYLON.Vector3();
    for (let i = 0; i < S.crowd.length; i++) {
      const z = S.crowd[i];
      if (z.gone) {
        BABYLON.Matrix.ScalingToRef(0, 0, 0, m);
        m.copyToArray(S.buf, i * 16);
        continue;
      }
      z.wait -= s;
      const edge = footAt(P, z.a) + 2; // (the foot of the mountain)
      let moving = false;
      if (z.wait <= 0) {
        if (z.d > edge) {
          z.d = Math.max(edge, z.d - z.speed * s);   // shuffle in towards the mountain
          moving = true;
        } else if (P.k === 0) {
          // At the bottom: shuffle round towards where the path starts.
          const toStart = turn(P.startA - 0.1 - z.a);
          if (Math.abs(toStart) > 0.02) {
            z.a += Math.sign(toStart) * Math.min(Math.abs(toStart), z.speed * 0.5 * s / z.d);
            moving = true;
          }
          // ...and there, one at a time, they join the trail (up to 20 on it).
          if (Math.abs(toStart) < 0.3 && this.zombies.length < MAX_ZOMBIES && now >= S.nextToTrail) {
            S.nextToTrail = now + TO_TRAIL_MS;
            z.gone = true;
            this.addZombie(now, new BABYLON.Vector3(P.cx + Math.sin(z.a) * z.d, 0, P.cz - Math.cos(z.a) * z.d));
            continue;
          }
        }
      }
      const bob = moving ? Math.abs(Math.sin(now / 180 + z.phase)) * 0.15 : 0;
      pos.set(P.cx + Math.sin(z.a) * z.d, bob, P.cz - Math.cos(z.a) * z.d);
      BABYLON.Quaternion.RotationYawPitchRollToRef(-z.a + Math.sin(now / 400 + z.phase) * 0.25, 0, Math.sin(now / 300 + z.phase) * 0.06, q);
      BABYLON.Matrix.ComposeToRef(one, q, pos, m);
      m.copyToArray(S.buf, i * 16);
    }
    S.mesh.thinInstanceBufferUpdated('matrix');
  }

  // The rope bridge you just came over, packed with zombies following you.
  // At this end they step off one at a time and climb after you (up to 20
  // on the path); the rest wait their turn on the bridge.
  startBridgeCrowd(now) {
    const B = this.peaks[this.cur - 1]?.bridge;
    if (!B) return;
    const mesh = this.crowdMesh();
    const list = [];
    for (let i = 0; i < BRIDGE_CROWD; i++) {
      list.push({ t: -i * 0.028 - Math.random() * 0.02, side: (Math.random() - 0.5) * 2.6, phase: Math.random() * 10, gone: false });
    }
    this.bridgeCrowd = { mesh, list, B, buf: new Float32Array(BRIDGE_CROWD * 16), next: now };
    mesh.thinInstanceSetBuffer('matrix', this.bridgeCrowd.buf, 16, false);
  }

  moveBridgeCrowd(s, now) {
    const C = this.bridgeCrowd;
    const P = this.P;
    const { B } = C;
    const along = B.to.subtract(B.from).normalize();
    const perp = new BABYLON.Vector3(along.z, 0, -along.x);
    const yaw = Math.atan2(along.x, along.z);
    const m = new BABYLON.Matrix();
    const q = new BABYLON.Quaternion();
    const one = new BABYLON.Vector3(1, 1, 1);
    let waiting = 0;
    C.list.forEach((z, i) => {
      if (!z.gone) {
        const end = 0.97 - waiting * 0.006; // (a queue at the far end)
        if (z.t < end) z.t = Math.min(end, z.t + ZOMBIE_BRIDGE * s / B.len);
        if (z.t >= end - 1e-6) {
          if (this.zombies.length < MAX_ZOMBIES && now >= C.next && waiting === 0) {
            C.next = now + TO_TRAIL_MS * 0.7;
            z.gone = true;
            this.addZombie(now, roadSpot(P, P.startA + 0.02, (Math.random() - 0.5) * 2 * ROAD));
          } else {
            waiting += 1;
          }
        }
      }
      if (z.gone || z.t < 0) {
        BABYLON.Matrix.ScalingToRef(0, 0, 0, m);
      } else {
        const pos = B.at(z.t).add(perp.scale(z.side));
        pos.y += Math.abs(Math.sin(now / 180 + z.phase)) * 0.12;
        BABYLON.Quaternion.RotationYawPitchRollToRef(yaw + Math.sin(now / 400 + z.phase) * 0.25, 0, 0, q);
        BABYLON.Matrix.ComposeToRef(one, q, pos, m);
      }
      m.copyToArray(C.buf, i * 16);
    });
    C.mesh.thinInstanceBufferUpdated('matrix');
  }

  clearBridgeCrowd() {
    if (!this.bridgeCrowd) return;
    this.bridgeCrowd.mesh.material?.dispose();
    this.bridgeCrowd.mesh.dispose();
    this.bridgeCrowd = null;
  }

  clearSwarm() {
    if (!this.swarm) return;
    this.swarm.mesh.material?.dispose();
    this.swarm.mesh.dispose();
    this.swarm = null;
  }

  // Dusk: the sky, fog and light fade darker over a few seconds.
  darken(s) {
    const N = this.nightfall;
    if (N) for (const L of this.lamps) L.intensity = LAMP * N.t; // (headlamps on as it gets dark)
    if (!N || N.t >= 1) return;
    N.t = Math.min(1, N.t + s / 3);
    const { scene } = this;
    const sky = BABYLON.Color3.Lerp(hex('#8fd3ff'), hex(NIGHT.sky), N.t);
    scene.clearColor = new BABYLON.Color4(sky.r, sky.g, sky.b, 1);
    scene.fogColor = BABYLON.Color3.Lerp(hex('#b9e4ff'), hex(NIGHT.fog), N.t);
    this.lights.forEach((l, i) => { l.intensity = this.dayLight[i] * (1 - (1 - NIGHT.light) * N.t); });
  }

  // A zombie comes from the bottom: on the first peak, up out of the ground
  // where the road starts (or out of the swarm, at `at`); on later peaks,
  // walking over the rope bridge after you.
  addZombie(now, at = null, { kind = Math.random() < 0.2 + 0.05 * this.cur ? 'fast' : 'slow', farm = false } = {}) {
    const P = this.P;
    const model = makeZombie(this, kind);
    model.scaling.setAll(ZOMBIE_H / (kind === 'fast' ? 106 : 112));
    model.walk();
    const z = { x: 0, y: 0, z: 0, ra: 0, off: 0, vy: 0, ground: true, yaw: 0, kind, speed: ZOMBIE_SPEED[kind], model, born: now, pausedUntil: now + (farm ? 0 : 700), farm };
    const before = this.peaks[this.cur - 1];
    if (at) {
      z.x = at.x;
      z.z = at.z;
      z.y = groundAt(P, at.x, at.z, at.y + 1);
      z.born = now - 1000;
    } else if (before?.bridge) {
      z.onBridge = { t: 0, B: before.bridge, side: (Math.random() - 0.5) * 2.4 };
      z.born = now - 1000; // (no climbing out of the ground: they walk on)
    } else {
      this.putOnRoad(z, P.startA - (6 + Math.random() * 10) / pathR(P, P.startA), (Math.random() - 0.5) * 2 * ROAD);
    }
    z.fallFrom = z.y;
    if (at) model.position.set(z.x, z.y - 0.15, z.z);
    this.zombies.push(z);
  }

  moveZombie(z, s, now) {
    const P = this.P;
    // Walking over the rope bridge from the last peak.
    if (z.onBridge) {
      const W = z.onBridge;
      W.t += ZOMBIE_BRIDGE * s / W.B.len;
      if (W.t >= 1) {
        z.onBridge = null;
        this.putOnRoad(z, P.startA + 0.02, (Math.random() - 0.5) * 2 * ROAD);
        z.vy = 0;
        z.ground = true;
      } else {
        const along = W.B.to.subtract(W.B.from).normalize();
        const side = new BABYLON.Vector3(along.z, 0, -along.x).scale(W.side);
        z.model.position.copyFrom(W.B.at(W.t).add(side));
        z.model.rotation.y = Math.atan2(along.x, along.z);
        bobZombieArms(z.model, z.kind);
        return;
      }
    }
    const here = roadAt(P, z.x, z.z, z.y);
    z.ra = here.a;
    z.off = here.off;
    // Go after the nearest climber (along the road).
    let r = this.runners[0];
    let best = Infinity;
    for (const q of this.runners) {
      const d = Math.abs(q.ra - z.ra) * pathR(P, z.ra) + Math.abs(q.y - z.y) * 3;
      if (d < best) { best = d; r = q; }
    }
    if (z.farm && this.atFarm()) {
      let nearest = Infinity;
      for (const ch of this.chickens) {
        if (ch.inTrailer) continue;
        const d = Math.hypot(ch.x - z.x, ch.z - z.z);
        if (d >= nearest) continue;
        nearest = d;
        const { a, off } = roadAt(P, ch.x, ch.z, ch.y);
        r = { x: ch.x, y: ch.y, z: ch.z, ra: a, off };
      }
    }
    if (now > z.pausedUntil && z.ground) {
      // Up the road if you're above it, down if you're below - and when
      // it's right by you, straight at you.
      const dir = r.y > z.y + 2 ? 1 : r.y < z.y - 2 ? -1 : Math.sign(r.ra - z.ra) || 1;
      const close = Math.abs(r.y - z.y) < 2 && Math.hypot(r.x - z.x, r.z - z.z) < 5;
      const want = close ? r : follow(P, here, dir, r.off, 2.5);
      const fx = z.x;
      const fz = z.z;
      walk(P, z, want.x, want.z, z.speed * s);
      if (z.x !== fx || z.z !== fz) z.yaw = Math.atan2(z.x - fx, z.z - fz);
    }
    // Falling (no flying: walk into a gap with no bridge and down it goes).
    const drop = fall(P, z, s);
    // Fallen off? It's out of the game.
    if (drop > 3 || (this.cur > 0 && z.y < P.startY - 10)) {
      this.dropZombie(z);
      return;
    }
    // Put it there: climbing up out of the ground when it first comes.
    const m = z.model;
    m.position.set(z.x, z.y - 0.15, z.z);
    const grow = Math.min(1, (now - z.born) / 600);
    m.position.y -= (1 - grow) * ZOMBIE_H;
    m.rotation.y = z.yaw;
    bobZombieArms(m, z.kind);
    // Got to the jeep? Driving, it knocks them flying. Parked: they've got it - you lose!
    const c = this.cart;
    if (Math.hypot(c.x - z.x, c.z - z.z) < 2.3 && Math.abs(c.y - z.y) < 1.5) {
      if (c.held || this.chickenDrive) {
        this.runOver(z);
        return;
      }
      this.lose();
      return;
    }
    // Bumped into a climber?
    for (const q of this.runners) {
      if (now < (q.safeUntil || 0) || this.driving(q)) continue;
      if (Math.hypot(q.x - z.x, q.z - z.z) < 1.1 && Math.abs(q.y - z.y) < 1.6) this.bump(q, z, now);
    }
  }

  // A zombie got you: knocked back (up and away), a coin drops. Then a
  // moment where they can't get you again.
  bump(r, z, now) {
    r.safeUntil = now + BUMPED_SAFE * 1000;
    r.vy = 9;
    r.ground = false;
    const dx = r.x - z.x;
    const dz = r.z - z.z;
    const l = Math.hypot(dx, dz) || 1;
    r.knock = { x: dx / l * 3, z: dz / l * 3 };
    r.knockUntil = now + 320;
    r.running = false;
    r.goal = null;
    z.pausedUntil = now + 1200;
    this.pop('🧟 Bonk!', r.color);
    if (this.coins > 0) {
      this.coins -= 1;
      setTimeout(() => this.pop('-1 🪙', '#ffae1f'), 500);
    }
  }

  // The jeep drove into a zombie: off it goes, flying.
  runOver(z) {
    const m = z.model;
    const from = m.position.clone();
    const out = new BABYLON.Vector3(from.x - this.P.cx, 0, from.z - this.P.cz).normalize();
    this.zombies.splice(this.zombies.indexOf(z), 1);
    this.world.animate(700, (t) => {
      m.position.set(from.x + out.x * 9 * t, from.y + 6 * Math.sin(Math.PI * t) - 4 * t * t, from.z + out.z * 9 * t);
      m.rotation.z = t * 8;
    }, () => m.dispose());
    if (performance.now() > (this.bonkAt || 0)) {
      this.bonkAt = performance.now() + 800;
      this.pop('🚙 Bonk!', '#ffd84d');
    }
  }

  dropZombie(z) {
    z.model.dispose();
    this.zombies.splice(this.zombies.indexOf(z), 1);
  }

  clearZombies() {
    for (const z of [...this.zombies]) this.dropZombie(z);
  }

  // ---------- The jeep ----------

  // The jeep: the same jeep as in Zombie Jeep (its model, made small). It's a
  // real car: it points somewhere (yaw), its front wheels steer, and it drives
  // forwards (or backs up) the way it's pointing - so it goes round bends,
  // and has to back up to turn round.
  makeCart(paint) {
    const { scene } = this;
    const node = new BABYLON.TransformNode('jeep', scene);
    node.parent = this.root;
    const mats = {
      gun: this.mat('#5d6470', { shiny: 0.4 }),
      gunDark: this.mat('#2e3238', { shiny: 0.3 }),
      shield: this.mat('#7fd3ff', { alpha: 0.3, glow: 0.4 }),
      dozer: this.mat('#ffb21f'),
      armor: this.mat('#9aa6b8'),
    };
    // (the chicken from Zombie Jeep is still on the gun in the back 🐔)
    const jeep = makeJeep({ world: this.world, root: node, mats }, paint, { gunner: true });
    jeep.scaling.setAll(JEEP_SIZE / 100); // (Zombie Jeep's jeep is 100 long)
    jeep.rotation.y = Math.PI / 2;        // (it's built facing +z; the climbers face +x)
    const r = this.runners[0];
    this.cart = { x: 0, y: 0, z: 0, ra: 0, off: 0, yaw: 0, speed: 0, steer: 0, pitch: 0, roll: 0, held: r, model: node, jeep };
    this.trailer = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, hitched: true, noHitchUntil: 0, model: this.makeTrailerModel() };
    this.parkCart(r.ra - TRAIL / pathR(this.P, r.ra), r.off, 1);
  }

  // ---------- The trailer 🐔 ----------

  // The chickens' trailer: a wooden flatbed with low sides and straw in it,
  // two wheels, and a tow bar out the front (+x) to the jeep's tow ball.
  makeTrailerModel() {
    const { scene } = this;
    const node = new BABYLON.TransformNode('trailer', scene);
    node.parent = this.root;
    const wood = this.mat('#9a6a3c');
    const dark = this.mat('#6a4424');
    const metal = this.mat('#4a4f58', { shiny: 0.4 });
    const part = (mesh, mat, x, y, z) => { mesh.material = mat; mesh.parent = node; mesh.position.set(x, y, z); return mesh; };
    part(BABYLON.MeshBuilder.CreateBox('bed', { width: 2.6, height: 0.2, depth: 2.2 }, scene), wood, 0, 0.75, 0);
    part(BABYLON.MeshBuilder.CreateBox('straw', { width: 2.3, height: 0.08, depth: 1.9 }, scene), this.mat('#e8cf6a'), 0, 0.88, 0);
    for (const z of [-1.05, 1.05]) part(BABYLON.MeshBuilder.CreateBox('side', { width: 2.6, height: 0.45, depth: 0.12 }, scene), dark, 0, 1.05, z);
    for (const x of [-1.25, 1.25]) part(BABYLON.MeshBuilder.CreateBox('end', { width: 0.12, height: 0.45, depth: 2.2 }, scene), dark, x, 1.05, 0);
    for (const z of [-1.2, 1.2]) {
      part(BABYLON.MeshBuilder.CreateCylinder('wheel', { diameter: 0.8, height: 0.25, tessellation: 14 }, scene), metal, -0.1, 0.4, z).rotation.x = Math.PI / 2;
    }
    part(BABYLON.MeshBuilder.CreateBox('towbar', { width: TOW - 1.25, height: 0.12, depth: 0.15 }, scene), metal, (TOW + 1.25) / 2, 0.55, 0);
    part(BABYLON.MeshBuilder.CreateSphere('towcup', { diameter: 0.3, segments: 6 }, scene), metal, TOW, 0.55, 0);
    return node;
  }

  // Where the jeep's tow ball is.
  hitchPoint() {
    const c = this.cart;
    return { x: c.x - Math.cos(c.yaw) * HITCH, z: c.z + Math.sin(c.yaw) * HITCH };
  }

  // Put the trailer straight behind the jeep.
  trailerBehind() {
    const t = this.trailer;
    const c = this.cart;
    const h = this.hitchPoint();
    t.yaw = c.yaw;
    t.x = h.x - Math.cos(c.yaw) * TOW;
    t.z = h.z + Math.sin(c.yaw) * TOW;
    t.y = c.y;
    this.placeTrailer();
  }

  // Every frame: hitched, the tow bar keeps it TOW behind the tow ball, so it
  // swings round behind the jeep on the bends (like a real trailer). Not
  // hitched: back the jeep into it (the tow ball to its tow bar) to hook it on.
  moveTrailer(now) {
    const t = this.trailer;
    const c = this.cart;
    const P = this.P;
    const h = this.hitchPoint();
    if (t.hitched) {
      let dx = t.x - h.x;
      let dz = t.z - h.z;
      let d = Math.hypot(dx, dz);
      if (d < 0.01) { dx = -Math.cos(c.yaw); dz = Math.sin(c.yaw); d = 1; }
      t.x = h.x + dx / d * TOW;
      t.z = h.z + dz / d * TOW;
      t.yaw = faceAlong({ x: h.x - t.x, z: h.z - t.z });
    } else if (c.held && c.speed < -0.2 && now > t.noHitchUntil && Math.abs(c.y - t.y) < 1.5) {
      const cup = { x: t.x + Math.cos(t.yaw) * TOW, z: t.z - Math.sin(t.yaw) * TOW };
      if (Math.hypot(h.x - cup.x, h.z - cup.z) < TRAILER_GRAB) {
        t.hitched = true;
        c.speed = 0;
        if (c.held.goal?.back) c.held.goal = null;
        cluck(0.25, 1.1);
        this.pop('🐔 Trailer hooked on!', '#ffd84d');
      }
    }
    // On the ground, tipped to match it (on a rope bridge: level with the jeep).
    if (this.crossing) {
      t.y = c.y;
      t.pitch = 0;
      t.roll = 0;
    } else {
      const f = { x: Math.cos(t.yaw), z: -Math.sin(t.yaw) };
      const side = { x: Math.sin(t.yaw), z: Math.cos(t.yaw) };
      const at = (fx, sx) => groundAt(P, t.x + f.x * fx + side.x * sx, t.z + f.z * fx + side.z * sx, Math.max(t.y, c.y) + 0.5);
      const hf = at(1.1, 0);
      const hb = at(-1.1, 0);
      t.y = Math.max(at(0, 0), (hf + hb) / 2);
      if (t.hitched) t.y = Math.max(t.y, c.y - 1.5);
      t.pitch = Math.atan2(hf - hb, 2.2);
      t.roll = Math.atan2(at(0, -1.1) - at(0, 1.1), 2.2);
    }
    this.placeTrailer();
  }

  placeTrailer() {
    const t = this.trailer;
    t.model.position.set(t.x, t.y, t.z);
    t.model.rotation.set(t.roll, t.yaw, t.pitch);
  }

  // Tap the parked farm trailer to load it, or a hitched trailer to let it go.
  tapTrailer(at) {
    const t = this.trailer;
    const farm = this.atFarm();
    if ((!farm && !t.hitched) || this.crossing || !this.cart.pos) return false;
    const eng = this.scene.getEngine();
    const view = this.camera.viewport.toGlobal(eng.getRenderWidth(), eng.getRenderHeight());
    const m = this.scene.getTransformMatrix();
    const screen = (p) => BABYLON.Vector3.Project(p, BABYLON.Matrix.Identity(), m, view);
    const pt = screen(new BABYLON.Vector3(t.x, t.y + 0.9, t.z));
    const pc = screen(this.cart.pos.add(new BABYLON.Vector3(0, 0.8, 0)));
    const d = Math.hypot(pt.x - at.x, pt.y - at.y);
    if (d > eng.getRenderWidth() * 0.07 || d > Math.hypot(pc.x - at.x, pc.y - at.y)) return false;
    if (farm) {
      if (!this.farm.loading && this.farmNear(FARM_GRAB)) {
        this.farm.loading = true;
        this.farm.ring.setEnabled(false);
        this.stopForFarmHitch();
        bawk(0.3, 1);
        this.pop('🐔 Into the trailer!', '#ffd84d');
      }
      return true;
    }
    t.hitched = false;
    t.noHitchUntil = performance.now() + 1500;
    bawk(0.2, 1.1);
    this.pop('🐔 Trailer off! Back into it to hook it on', '#ffd84d');
    return true;
  }

  // Is climber r driving the jeep?
  driving(r) {
    return this.cart.held === r;
  }

  // Out of the jeep: you hop out beside it (on whichever side there's
  // road), and it stays parked.
  getOut(r, why = '🚙 Out you get!') {
    const c = this.cart;
    if (c.held !== r) return;
    const P = this.P;
    c.held = null;
    c.dropped = r; // (no hopping straight back in)
    c.speed = 0;
    const f = { x: Math.cos(c.yaw), z: -Math.sin(c.yaw) };
    const side = { x: Math.sin(c.yaw), z: Math.cos(c.yaw) };
    let best = null;
    let bestOut = Infinity;
    for (const [v, k] of [[side, 2.3], [side, -2.3], [f, -3.4], [f, 3.4]]) {
      const x = c.x + v.x * k;
      const z = c.z + v.z * k;
      const g = groundAt(P, x, z, c.y + 0.5);
      if (Math.abs(g - c.y) > 0.8) continue;
      const rc = roadAt(P, x, z, g);
      const out = Math.abs(rc.off) - rc.hw; // (how far off the road that is)
      if (out < bestOut - 0.5) { bestOut = out; best = { x, z, y: g }; } // (beside it, if there's road there)
    }
    Object.assign(r, best || { x: c.x, y: c.y, z: c.z });
    r.vy = 0;
    r.ground = true;
    r.fallFrom = r.y;
    r.running = false;
    r.goal = null;
    r.face = c.yaw;
    this.pop(why, r.color);
  }

  // In you get (if you're right by it, and nobody else is driving).
  getIn(r) {
    const c = this.cart;
    if (c.held || !r.ground || this.crossing || this.chickenDrive) return false;
    if (Math.hypot(r.x - c.x, r.z - c.z) > JEEP_REACH + 1.2 || Math.abs(r.y - c.y) > 1.3) return false;
    c.held = r;
    r.vy = 0;
    r.boosting = false;
    r.aim = null;
    this.pop('🚙 In the jeep! Drive!', r.color);
    return true;
  }

  // The GET IN / GET OUT button.
  jeepButton(r) {
    if (this.crossing || !this.started) return;
    if (this.driving(r)) this.getOut(r);
    else if (!this.getIn(r)) this.pop(this.cart.held ? '🚙 Someone\'s driving!' : '🚙 Walk over to the jeep first', r.color);
  }

  // Every frame: the driver says where to go (along the road, or to the
  // spot they tapped), and the jeep steers there. Parked, walk into it to
  // get in.
  moveCart(s, now) {
    const c = this.cart;
    const P = this.P;
    const r = c.held;
    const here = roadAt(P, c.x, c.z, c.y);
    c.ra = here.a;
    c.off = here.off;
    // A chicken driving it over a new bridge?
    if (this.chickenDrive) {
      this.driveCart(this.chickenDriving(here, now), s, now);
      this.showCart();
      return;
    }
    let want = null;
    let back = false;
    if (r?.goal?.back) {
      // Backing up to a spot just behind.
      if (Math.hypot(r.goal.x - c.x, r.goal.z - c.z) < 1.3) r.goal = null;
      else {
        want = r.goal;
        back = true;
      }
    } else if (r?.running) {
      want = follow(P, here, r.dir, r.wantOff, JEEP_LOOK, JEEP_EDGE);
    } else if (r?.goal) {
      const G = r.goal;
      const sameLoop = Math.abs(baseY(P, G.a) - baseY(P, here.a)) < 3;
      const along = Math.abs(G.a - here.a) * pathR(P, here.a);
      if (sameLoop && along < 1.5) r.goal = null;
      else want = sameLoop && along < JEEP_LOOK ? G : follow(P, here, Math.sign(G.a - here.a) || 1, G.off, JEEP_LOOK, JEEP_EDGE);
    }
    // A gap (no bridge yet) coming up: stop well back from it (so you can see
    // the posts and the gap), and out you get to build the bridge.
    if (r && want && !back) {
      const R = pathR(P, c.ra);
      const g = P.gaps.find((q) => !q.built && Math.abs(q.y - baseY(P, c.ra)) < 2
        && (r.dir > 0 ? q.a0 - c.ra : c.ra - q.a1) > 0 && (r.dir > 0 ? q.a0 - c.ra : c.ra - q.a1) * R < GAP_STOP);
      if (g) {
        want = null;
        if (Math.abs(c.speed) < 0.3) {
          c.waitGap = g; // (it waits: walking past it won't get you back in till the bridge is built)
          this.getOut(r, '🚙 Out you get!');
          this.banner('🌉 Build the bridge!', 'Walk to the glowing posts, then fly to the other side');
        }
      }
    }
    this.driveCart(want, s, now, back);
    if (!r) {
      for (const q of this.runners) {
        // (walk into it to get in - but not right after getting out, while you're still beside it)
        const close = Math.hypot(q.x - c.x, q.z - c.z) < JEEP_REACH && Math.abs(q.y - c.y) < 1.3;
        if (c.dropped === q) {
          if (!close) c.dropped = null;
          continue;
        }
        if (close && !(c.waitGap && !c.waitGap.built) && this.getIn(q)) break;
      }
    }
    this.showCart();
  }

  // Steer towards `want` (or stop, if there's nowhere to go), drive (back =
  // in reverse, the back of the jeep towards it), and sit on the ground
  // tipped to match it.
  driveCart(want, s, now, back = false) {
    const c = this.cart;
    const P = this.P;
    let target = 0;
    let steer = 0;
    let err = 0;
    if (want && back) {
      // (going backwards, the wheels turn the other way to swing the back round)
      err = turn(faceAlong({ x: want.x - c.x, z: want.z - c.z }) - c.yaw - Math.PI);
      steer = clamp(-err * 1.8, -MAX_STEER, MAX_STEER);
      target = -BACK_SPEED * Math.min(1, Math.hypot(want.x - c.x, want.z - c.z) / 2.5); // (slowing down as it gets there)
    } else if (want) {
      err = turn(faceAlong({ x: want.x - c.x, z: want.z - c.z }) - c.yaw);
      if (now < (c.backUntil || 0)) {
        // Backing up to turn round: wheels the other way.
        target = -REVERSE;
        steer = -Math.sign(err) * MAX_STEER;
      } else {
        steer = clamp(err * 1.8, -MAX_STEER, MAX_STEER);
        target = DRIVE * Math.max(0.3, 1 - Math.abs(err) / 1.4); // (slow down round tight bends)
      }
    }
    c.steer += (steer - c.steer) * (1 - Math.pow(0.002, s));
    const braking = Math.abs(c.speed) > 0.05 && (target === 0 || Math.sign(target) !== Math.sign(c.speed));
    const acc = (braking ? JEEP_STOP : JEEP_GO) * s;
    c.speed += clamp(target - c.speed, -acc, acc);
    const f = { x: Math.cos(c.yaw), z: -Math.sin(c.yaw) };
    const side = { x: Math.sin(c.yaw), z: Math.cos(c.yaw) };
    if (Math.abs(c.speed) > 0.01) {
      // Look where it's going (the middle and both corners): a wall, or an
      // edge it would drive off? Then stop.
      const ahead = Math.sign(c.speed) * (JEEP_SIZE / 2 + 0.9);
      let blocked = null;
      for (const k of [0, 1, -1]) {
        const g = groundAt(P, c.x + f.x * ahead + side.x * k, c.z + f.z * ahead + side.z * k, c.y + 0.5);
        if (g > c.y + 1) blocked = 'wall';
        else if (g < c.y - 1.1 && !blocked) blocked = 'edge';
      }
      if (blocked) {
        const forwards = c.speed > 0;
        c.speed = 0;
        if (!forwards) {
          c.backUntil = 0; // (can't back up any more: forwards again)
          if (back && c.held) c.held.goal = null;
        } else if (want && Math.abs(err) > 0.45) {
          c.backUntil = now + 900; // (it wants to turn: back up a bit, turning, then try again)
        } else if (c.held) {
          c.held.running = false;
          c.held.goal = null;
          // A gap (no bridge yet): it waits here, and out you get to build one.
          const gap = this.gapAhead();
          if (gap) {
            c.waitGap = gap; // (it waits: walking past it won't get you back in till the bridge is built)
            this.getOut(c.held, '🚙 Out you get!');
            this.banner('🌉 Build the bridge!', 'Walk to the glowing posts, then fly to the other side');
          }
        }
      } else {
        c.x += f.x * c.speed * s;
        c.z += f.z * c.speed * s;
        c.yaw += c.speed * Math.tan(c.steer) / WHEELBASE * s;
      }
    }
    // Sitting on the ground, tipped to match it.
    const at = (fx, sx) => groundAt(P, c.x + f.x * fx + side.x * sx, c.z + f.z * fx + side.z * sx, c.y + 0.5);
    const hf = at(WHEELBASE / 2, 0);
    const hb = at(-WHEELBASE / 2, 0);
    const hl = at(0, 1.1);
    const hr = at(0, -1.1);
    c.y = Math.max(at(0, 0), (hf + hb) / 2);
    const k = 1 - Math.pow(0.001, s);
    c.pitch += (Math.atan2(hf - hb, WHEELBASE) - c.pitch) * k;
    c.roll += (Math.atan2(hr - hl, 2.2) - c.roll) * k;
  }

  // Is there a gap (no bridge yet) just ahead of the jeep?
  gapAhead() {
    const c = this.cart;
    const P = this.P;
    return P.gaps.find((g) => !g.built && Math.abs(g.y - baseY(P, c.ra)) < 2
      && Math.min(Math.abs(c.ra - g.a0), Math.abs(c.ra - g.a1)) * pathR(P, c.ra) < 6);
  }

  // Put the jeep at pos, facing `face` (crossing a rope bridge).
  placeCart(pos, face) {
    const c = this.cart;
    c.x = pos.x;
    c.y = pos.y;
    c.z = pos.z;
    c.yaw = face;
    c.pitch = 0;
    c.roll = 0;
    this.showCart();
  }

  showCart() {
    const c = this.cart;
    c.model.position.set(c.x, c.y, c.z);
    c.model.rotation.set(c.roll, c.yaw, c.pitch);
    c.pos = c.model.position;
    c.jeep.setDriver(c.held ? c.held.color : null); // (whoever's driving sits at the wheel)
  }

  // A tap at screen spot `at` (canvas pixels): was it on the jeep? Then get
  // out of it - or, if climber r is right by it, get in.
  tapCart(at, r) {
    const c = this.cart;
    if (!c.pos || this.crossing) return false;
    const eng = this.scene.getEngine();
    const view = this.camera.viewport.toGlobal(eng.getRenderWidth(), eng.getRenderHeight());
    const p = BABYLON.Vector3.Project(c.pos.add(new BABYLON.Vector3(0, 0.8, 0)), BABYLON.Matrix.Identity(), this.scene.getTransformMatrix(), view);
    if (Math.hypot(p.x - at.x, p.y - at.y) > eng.getRenderWidth() * 0.07) return false;
    if (c.held) {
      this.getOut(c.held);
      return true;
    }
    return this.getIn(r);
  }

  // ---------- The farm 🐔 (the start of the first peak) ----------

  // The first flat area has a barn, a pen, and a trailer parked on the road.
  makeFarm() {
    const P = this.P;
    const g = P.gaps.find((q) => q.plaza);
    if (!g) return;
    const { scene } = this;
    const a = g.a0 + (g.a1 - g.a0) * 0.45 - TAU;  // (the floor is one loop below the gap in the road)
    const inner = -offRange(P, a, 0)[0];          // (how far in the floor goes, to the cliff at the back)
    const L = 7;                                  // the barn: this long (along the road)...
    const D = 5.5;                                // ...this deep...
    const H = 3;                                  // ...walls this high
    const off = -(inner - D / 2 - 1.2);           // (its back near the cliff)
    const pos = roadSpot(P, a, off);
    const y = groundAt(P, pos.x, pos.z, pos.y + 1);
    const yaw = faceAlong(roadSpot(P, a + 0.02, off).subtract(pos));
    const f = { x: Math.cos(yaw), z: -Math.sin(yaw) };   // (along the road)
    const side = { x: Math.sin(yaw), z: Math.cos(yaw) }; // (local +z)
    const out = roadSpot(P, a, off + 1).subtract(pos);
    const front = Math.sign(side.x * out.x + side.z * out.z) || 1; // (the barn door faces out, towards the road)
    const node = new BABYLON.TransformNode('farm', scene);
    node.parent = P.node;
    node.position.set(pos.x, y, pos.z);
    node.rotation.y = yaw;
    const red = this.mat('#b8322a', {}, P.mats);
    const white = this.mat('#f4efe6', {}, P.mats);
    const roofM = this.mat('#5b3b32', {}, P.mats);
    const wood = this.mat('#9a6a3c', {}, P.mats);
    const hay = this.mat('#e8cf6a', {}, P.mats);
    const part = (mesh, m, x, yy, z) => { mesh.material = m; mesh.parent = node; mesh.position.set(x, yy, z); return mesh; };
    const box = (w, h, d, m, x, yy, z) => part(BABYLON.MeshBuilder.CreateBox('farm', { width: w, height: h, depth: d }, scene), m, x, yy, z);
    const fz = front * D / 2;
    // Walls: the back, both ends, and the front either side of the big door.
    box(L, H, 0.2, red, 0, H / 2, -fz);
    for (const x of [-L / 2, L / 2]) box(0.2, H, D, red, x, H / 2, 0);
    for (const x of [-L / 2 + 0.5, L / 2 - 0.5]) box(1, H, 0.2, red, x, H / 2, fz);
    box(L, 0.5, 0.2, red, 0, H - 0.25, fz);
    // White trim: the corners and round the door.
    for (const x of [-L / 2, L / 2]) for (const z of [-D / 2, D / 2]) box(0.3, H + 0.05, 0.3, white, x, H / 2, z);
    for (const x of [-L / 2 + 1, L / 2 - 1]) box(0.22, H - 0.5, 0.24, white, x, (H - 0.5) / 2, fz);
    box(L - 1.8, 0.22, 0.24, white, 0, H - 0.5, fz);
    // The roof: a pointy (gable) top in red, with dark roof boards on it.
    const ridge = 2;
    const hz = D / 2;
    const px = L / 2;
    const gable = new BABYLON.Mesh('farm-gable', scene);
    const vd = new BABYLON.VertexData();
    vd.positions = [-px, 0, -hz, -px, 0, hz, -px, ridge, 0, px, 0, -hz, px, 0, hz, px, ridge, 0];
    vd.indices = [0, 1, 2, 3, 5, 4, 0, 2, 5, 0, 5, 3, 1, 4, 5, 1, 5, 2];
    vd.normals = [];
    BABYLON.VertexData.ComputeNormals(vd.positions, vd.indices, vd.normals);
    vd.applyToMesh(gable);
    gable.convertToFlatShadedMesh();
    const gableM = this.mat('#b8322a', {}, P.mats);
    gableM.backFaceCulling = false;
    part(gable, gableM, 0, H, 0);
    const slope = Math.atan2(ridge, hz);
    const len = Math.hypot(ridge, hz) + 0.5;
    for (const sz of [-1, 1]) {
      const r = box(L + 0.6, 0.16, len, roofM, 0, H + ridge / 2 + 0.08, sz * (hz / 2 + 0.1));
      r.rotation.x = sz * slope;
    }
    // A round hay window up in each end.
    for (const x of [-L / 2 - 0.12, L / 2 + 0.12]) {
      const w = part(BABYLON.MeshBuilder.CreateDisc('farm-win', { radius: 0.45, tessellation: 16 }, scene), white, x, H + 0.7, 0);
      w.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    // Hay bales inside.
    box(1.2, 0.8, 0.9, hay, -L / 2 + 0.9, 0.4, -fz + front * 0.7);
    box(1.2, 0.8, 0.9, hay, -L / 2 + 0.9, 1.2, -fz + front * 0.7);
    box(1.2, 0.8, 0.9, hay, L / 2 - 0.9, 0.4, -fz + front * 0.7);
    // The pen, beside the barn (the up-the-road end): a fence with a gate
    // gap on the road side.
    const penX = L / 2 + PEN + 0.8;
    for (let i = 0; i <= 8; i++) {
      const u = -PEN + (2 * PEN) * i / 8;
      const posts = [[penX + u, -PEN], [penX + u, PEN]];
      if (i > 0 && i < 8) posts.push([penX - PEN, u], [penX + PEN, u]);
      for (const [x, z] of posts) {
        if (z * front > PEN - 0.1 && Math.abs(x - penX) < 1) continue; // (the gate)
        box(0.16, 1, 0.16, wood, x, 0.5, z);
      }
    }
    for (const yy of [0.45, 0.85]) {
      box(2 * PEN, 0.08, 0.06, wood, penX, yy, -front * PEN);
      for (const sx of [-1, 1]) box(0.06, 0.08, 2 * PEN, wood, penX + sx * PEN, yy, 0);
      for (const sx of [-1, 1]) box(PEN - 1, 0.08, 0.06, wood, penX + sx * (PEN + 1) / 2, yy, front * PEN);
    }
    box(1.2, 0.25, 0.5, wood, penX + 1.2, 0.12, -front * 1.2); // (a feed trough)
    box(1, 0.08, 0.4, hay, penX + 1.2, 0.27, -front * 1.2);
    const roadA = g.a0 + (g.a1 - g.a0) * 0.62 - TAU;
    const tp = roadSpot(P, roadA);
    const park = tp.clone();
    park.y = groundAt(P, tp.x, tp.z, tp.y + 0.5);
    const trailerYaw = faceAlong(roadSpot(P, roadA + 0.02).subtract(tp));
    // Highlight the parked trailer until the player taps it.
    const ring = BABYLON.MeshBuilder.CreateTorus('farm-ring', { diameter: 4.4, thickness: 0.18, tessellation: 40 }, scene);
    const dx = park.x - pos.x;
    const dz = park.z - pos.z;
    part(ring, this.mat('#ffd84d', { glow: 1 }, P.mats), dx * f.x + dz * f.z, park.y - y + 0.12, dx * side.x + dz * side.z);
    const entry = g.a0 - TAU;
    const exit = g.a1 - TAU;
    const course = [[0.19, -1.5], [0.46, -2.2], [0.8, -1.4], [0.73, 1.5], [0.32, 1.6]]
      .map(([u, lane]) => roadSpot(P, entry + (exit - entry) * u, lane));
    this.farm = {
      got: false, loading: false, hook: null, ring, park, plaza: g, course,
      startedChase: false, caveLeft: 4, nextCave: null,
    };
    const t = this.trailer;
    Object.assign(t, { x: park.x, y: park.y, z: park.z, yaw: trailerYaw, pitch: 0, roll: 0, hitched: false, noHitchUntil: Infinity });
    this.placeTrailer();
    for (const ch of this.chickens) {
      const p = course[ch.i];
      Object.assign(ch, { x: p.x, z: p.z, y: groundAt(P, p.x, p.z, p.y + 0.5),
        inTrailer: false, job: null, flying: false, moving: false, face: Math.random() * TAU, farmGoal: (ch.i + 1) % course.length });
      this.placeChicken(ch, new BABYLON.Vector3(ch.x, ch.y, ch.z), ch.face, 0);
    }
  }

  // Still waiting at the farm for the jeep to come and get them?
  atFarm() {
    return !!this.farm && !this.farm.got;
  }

  farmNear(reach) {
    const p = this.farm.park;
    return this.runners.some((r) => Math.abs(r.y - p.y) < 2 && Math.hypot(r.x - p.x, r.z - p.z) <= reach);
  }

  // Two zombies are already on the terrace as you approach. Up close, the
  // cave sends another four, one at a time.
  checkFarm(now) {
    const F = this.farm;
    if (!F || this.cur !== 0) return;
    if (!F.got && !F.loading) F.ring.scaling.setAll(1 + 0.08 * Math.sin(now / 220));
    if (!this.zombiesOn || !F.caveLeft) return;
    if (!F.startedChase && this.farmNear(FARM_NOTICE)) {
      F.startedChase = true;
      this.addZombie(now, F.course[0], { farm: true, kind: 'slow' });
      this.addZombie(now, F.course[2], { farm: true, kind: 'slow' });
    }
    if (F.nextCave === null && this.farmNear(FARM_GRAB + 2)) F.nextCave = now + FARM_WAVE_MS;
    if (F.nextCave === null || now < F.nextCave) return;
    const cave = this.P.caves.find((q) => q.plaza === F.plaza);
    if (!cave) return;
    this.addZombie(now, cave, { farm: true, kind: F.caveLeft % 2 ? 'fast' : 'slow' });
    F.caveLeft -= 1;
    F.nextCave = now + FARM_WAVE_MS;
    cave.next = now + 15000;
  }

  stopForFarmHitch() {
    const c = this.cart;
    if (!c.held || Math.abs(c.y - this.trailer.y) > 2 || Math.hypot(c.x - this.trailer.x, c.z - this.trailer.z) > FARM_GRAB) return false;
    c.speed = 0;
    c.steer = 0;
    Object.assign(c.held, { running: false, goal: null, aim: null });
    return true;
  }

  // Once loaded, the trailer rolls behind the jeep and hooks onto it.
  hookAtFarm(now) {
    const F = this.farm;
    const K = F.hook;
    const t = this.trailer;
    const c = this.cart;
    const q = Math.min(1, (now - K.t0) / FARM_HOOK_MS);
    const e = q * q * (3 - 2 * q);
    const h = this.hitchPoint();
    const to = { x: h.x - Math.cos(c.yaw) * TOW, z: h.z + Math.sin(c.yaw) * TOW };
    t.x = K.x + (to.x - K.x) * e;
    t.z = K.z + (to.z - K.z) * e;
    t.yaw = K.yaw + turn(c.yaw - K.yaw) * e;
    t.y = groundAt(this.P, t.x, t.z, Math.max(t.y, c.y) + 0.5);
    this.placeTrailer();
    this.showCart();
    if (q < 1) return;
    F.hook = null;
    t.hitched = true;
    t.noHitchUntil = 0;
    this.trailerBehind();
    bawk(0.3, 1);
    this.pop('🐔 Trailer hooked on!', '#ffd84d');
  }

  // ---------- Chickens following you on foot 🐔 ----------

  // The climber the chickens follow: one out of the jeep, further than
  // HEN_LEAVE from it (or null: they stay with the jeep).
  henLeader() {
    if (this.atFarm() || this.crossing || this.chickenDrive) {
      this.henLead = null;
      return null;
    }
    const c = this.cart;
    const away = (r) => Math.hypot(r.x - c.x, r.z - c.z, r.y - c.y);
    const r = this.henLead;
    if (r && !this.driving(r) && away(r) > HEN_STAY) return r; // (still off on foot)
    this.henLead = this.runners.find((q) => !this.driving(q) && away(q) > HEN_LEAVE) || null;
    if (this.henLead && !r) this.pop('🐔 The chickens come with you!', '#ffd84d');
    return this.henLead;
  }

  // Where chicken number i follows climber r: in a little flock just behind.
  followSpot(r, ch, i) {
    const f = { x: Math.cos(r.face), z: -Math.sin(r.face) };
    const side = { x: Math.sin(r.face), z: Math.cos(r.face) };
    const back = 1.6 + Math.floor(i / 3) * 0.7;
    const across = ((i % 3) - 1) * 0.8;
    const x = r.x - f.x * back + side.x * across;
    const z = r.z - f.z * back + side.z * across;
    const rc = roadAt(this.P, x, z, r.y);
    const far = Math.hypot(ch.x - x, ch.z - z);
    return { a: rc.a, off: rc.off, x, z, y: r.y, rush: far > 3, fly: far > 10 || Math.abs(ch.y - r.y) > 3 };
  }

  // ---------- The gunner chicken 🐔 ----------

  // Its spot in the trailer.
  gunnerSeat() {
    const t = this.trailer;
    const [sx, sz] = GUNNER_SEAT;
    const f = { x: Math.cos(t.yaw), z: -Math.sin(t.yaw) };
    const side = { x: Math.sin(t.yaw), z: Math.cos(t.yaw) };
    return new BABYLON.Vector3(t.x + f.x * sx + side.x * sz, t.y + 0.9 + Math.tan(t.pitch) * sx, t.z + f.z * sx + side.z * sz);
  }

  // Every frame: the gunner chicken on the gun (shooting zombies near the
  // jeep), in the trailer, or hopping between the two.
  moveGunner(s, now) {
    const c = this.cart;
    const jeep = c.jeep;
    if (!this.gunner) {
      // (off the gun it's one of the flock: a chicken like the others, white)
      const model = this.makeChickenModel(this.mat('#f6f2ea'), this.mat('#e0302a'), this.mat('#ffb21f'), this.mat('#111111'));
      model.setEnabled(false);
      this.gunner = {
        state: 'gun', model, calmSince: now, nextShot: 0,
        i: 5, x: 0, y: 0, z: 0, ra: 0, off: 0, face: 0, flying: false, moving: false, job: null, phase: Math.random() * 10,
      };
      this.gunShots = [];
    }
    const G = this.gunner;
    // Zombies close to the jeep?
    let target = null;
    let best = GUN_RANGE;
    for (const z of this.zombies) {
      if (z.onBridge || Math.abs(z.y - c.y) > GUN_LEVEL || now - z.born < 600) continue;
      const d = Math.hypot(z.x - c.x, z.z - c.z);
      if (d < best) { best = d; target = z; }
    }
    if (target) G.calmSince = now;
    const hop = (from, to) => {
      const t = Math.min(1, (now - G.t0) / GUNNER_HOP_MS);
      const p = BABYLON.Vector3.Lerp(from, to, t);
      p.y += Math.sin(Math.PI * t) * 1.5;
      G.model.position.copyFrom(p);
      G.model.rotation.y = faceAlong(to.subtract(from));
      return t >= 1;
    };
    const lead = this.henLeader();
    const busy = this.crossing || this.atFarm() || !this.trailer.hitched;
    if (G.state === 'gun') {
      jeep.hen.setEnabled(true);
      if (target) this.shootGun(target, s, now);
      else jeep.turret.rotation.y *= 1 - Math.min(1, s * 3); // (back round to the front)
      // Got the trailer, and all quiet: into the trailer with the others.
      if (!busy && now - G.calmSince > GUN_CALM_MS) {
        Object.assign(G, { state: 'toTrailer', t0: now, from: jeep.henWorld() });
        jeep.hen.setEnabled(false);
        G.model.setEnabled(true);
        cluck(0.2, 1.3);
      }
    } else if (G.state === 'toTrailer') {
      if (hop(G.from, this.gunnerSeat())) G.state = 'trailer';
    } else if (G.state === 'trailer') {
      const seat = this.gunnerSeat();
      Object.assign(G, { x: seat.x, y: seat.y, z: seat.z });
      G.model.position.copyFrom(seat);
      G.model.rotation.y = this.trailer.yaw + Math.sin(now / 1500) * 0.5;
      if (lead) {
        // You're off on foot: out it hops and comes along with the others.
        Object.assign(G, { state: 'follow', flying: true });
      } else if (target && !this.crossing) {
        // Zombies! Up onto the gun.
        Object.assign(G, { state: 'toGun', t0: now, from: G.model.position.clone() });
        bawk(0.25, 1.2);
      }
    } else if (G.state === 'follow') {
      if (lead) this.moveChicken(G, this.followSpot(lead, G, G.i), s, now);
      else G.state = 'back';
    } else if (G.state === 'back') {
      // Back to its spot in the trailer (or, zombies at the jeep, straight onto the gun).
      const seat = this.gunnerSeat();
      if (lead) G.state = 'follow';
      else if (target && !this.crossing) {
        Object.assign(G, { state: 'toGun', t0: now, from: G.model.position.clone() });
        bawk(0.25, 1.2);
      } else if (Math.hypot(G.x - seat.x, G.z - seat.z) < 1.8 && Math.abs(G.y - seat.y) < 2.5) {
        G.state = 'trailer';
        G.flying = false;
        cluck(0.2, 1.1);
      } else {
        const rc = roadAt(this.P, seat.x, seat.z, seat.y);
        this.moveChicken(G, { a: rc.a, off: rc.off, x: seat.x, z: seat.z, y: seat.y, rush: true, fly: Math.hypot(G.x - seat.x, G.z - seat.z) > 10 }, s, now);
      }
    } else if (G.state === 'toGun') {
      if (hop(G.from, jeep.henWorld())) {
        G.state = 'gun';
        G.model.setEnabled(false);
        jeep.hen.setEnabled(true);
      }
    }
    this.moveGunShots(s);
  }

  // The gun swings round to zombie z (all the way round, if it has to) and shoots.
  shootGun(z, s, now) {
    const jeep = this.cart.jeep;
    const turret = jeep.turret;
    for (let n = turret; n; n = n.parent) n.computeWorldMatrix(true);
    // Where the zombie is, seen from the jeep: which way to turn the gun.
    const local = BABYLON.Vector3.TransformCoordinates(new BABYLON.Vector3(z.x, z.y + 1, z.z), BABYLON.Matrix.Invert(jeep.getWorldMatrix()));
    const want = Math.atan2(local.x - turret.position.x, local.z - turret.position.z);
    const diff = turn(want - turret.rotation.y);
    turret.rotation.y += Math.max(-7 * s, Math.min(7 * s, diff));
    if (Math.abs(diff) > 0.15 || now < this.gunner.nextShot) return;
    this.gunner.nextShot = now + GUN_EVERY_MS;
    turret.computeWorldMatrix(true);
    const from = BABYLON.Vector3.TransformCoordinates(new BABYLON.Vector3(0, 5, 50), turret.getWorldMatrix());
    const to = new BABYLON.Vector3(z.x, z.y + 1, z.z);
    const mesh = BABYLON.MeshBuilder.CreateSphere('gunShot', { diameter: 0.35, segments: 6 }, this.scene);
    mesh.material = glowMaterial(this.scene, '#ffe14d');
    mesh.parent = this.root;
    mesh.position.copyFrom(from);
    this.gunShots.push({ mesh, v: to.subtract(from).normalize().scale(GUN_SHOT_SPEED), life: 0.8 });
  }

  // Bullets fly straight; one that gets to a zombie knocks it flying.
  moveGunShots(s) {
    for (const b of this.gunShots) {
      b.mesh.position.addInPlace(b.v.scale(s));
      b.life -= s;
      const p = b.mesh.position;
      const z = this.zombies.find((q) => !q.onBridge && Math.hypot(q.x - p.x, q.z - p.z) < 0.9 && p.y > q.y - 0.3 && p.y < q.y + 2.4);
      if (z) {
        this.runOver(z);
        b.life = 0;
      }
    }
    for (const b of this.gunShots) if (b.life <= 0) b.mesh.dispose();
    this.gunShots = this.gunShots.filter((b) => b.life > 0);
  }

  // ---------- Chickens 🐔 ----------

  makeChickens() {
    const red = this.mat('#e0302a');
    const beak = this.mat('#ffb21f');
    const eye = this.mat('#111111');
    this.chickens = CHICKENS.map((C, i) => ({
      i, x: 0, y: 0, z: 0, ra: 0, off: 0, face: 0, vy: 0, ground: true,
      dir: 1, flying: false, moving: false, job: null, inTrailer: true, phase: Math.random() * 10,
      model: this.makeChickenModel(this.mat(C.body), red, beak, eye),
    }));
    this.chickensIn();
    this.nextCluck = 0;
    this.nextFlap = 0;
    this.nextCoinLook = 0;
  }

  // Everybody back in the trailer (no coin hunting).
  chickensIn() {
    for (const ch of this.chickens) {
      if (ch.job) ch.job.hen = null;
      ch.job = null;
      ch.inTrailer = true;
      ch.flying = false;
      this.sitInTrailer(ch, 0);
    }
  }

  // Where chicken ch's seat in the trailer is.
  seat(ch) {
    const t = this.trailer;
    const [sx, sz] = SEATS[ch.i % SEATS.length];
    const f = { x: Math.cos(t.yaw), z: -Math.sin(t.yaw) };
    const side = { x: Math.sin(t.yaw), z: Math.cos(t.yaw) };
    return new BABYLON.Vector3(t.x + f.x * sx + side.x * sz, t.y + 0.9 + Math.tan(t.pitch) * sx, t.z + f.z * sx + side.z * sz);
  }

  // Sitting in the trailer: looking about, now and then pecking at the straw.
  sitInTrailer(ch, now) {
    const p = this.seat(ch);
    ch.x = p.x;
    ch.y = p.y;
    ch.z = p.z;
    ch.moving = false;
    ch.face = this.trailer.yaw + (ch.i % 2 ? 0.5 : -0.5) + Math.sin(now / 1700 + ch.phase) * 0.6;
    this.placeChicken(ch, p, ch.face, now);
  }

  // A new bridge, and the jeep's waiting at it with nobody in: a chicken hops
  // from the trailer into the jeep, drives it over the bridge (to you, on the
  // other side), and hops back into the trailer.
  startChickenDrive(g) {
    const c = this.cart;
    const ch = this.chickens.find((q) => q.inTrailer && !q.job) || this.chickens[0];
    if (ch.job) {
      ch.job.hen = null;
      ch.job = null;
    }
    ch.inTrailer = false;
    const mid = (g.a0 + g.a1) / 2;
    this.chickenDrive = { g, ch, phase: 'in', t0: performance.now(), from: new BABYLON.Vector3(ch.x, ch.y, ch.z), dir: Math.sign(mid - c.ra) || 1 };
    bawk(0.3, 1);
    this.banner('🌉 Bridge built!', '🐔 Bawk! A chicken drives the jeep across!');
    // Anyone standing where the jeep's going (on the bridge, or just past it,
    // where it stops): the jetpack hops them on up the road, out of its way.
    const P = this.P;
    const R = pathR(P, g.a1);
    const far = this.chickenDrive.dir > 0 ? g.a1 : g.a0;
    for (const r of this.runners) {
      if (this.driving(r) || Math.abs(baseY(P, r.ra) - g.y) > 3) continue;
      const along = (r.ra - far) * this.chickenDrive.dir * R; // (how far past the far end)
      if (along < -(g.a1 - g.a0) * R - 2 || along > CHICKEN_PARK + 5) continue;
      const a = far + this.chickenDrive.dir * (CHICKEN_PARK + 9) / R;
      const [o0, o1] = offRange(P, a);
      const off = clamp(r.off, o0, o1);
      const p = roadSpot(P, a, off);
      Object.assign(r, { running: false, goal: null, hopped: false, aim: { a, off, x: p.x, y: p.y, z: p.z, across: null, hop: true } });
    }
  }

  // Where a chicken sits to drive the jeep: in the driver's seat.
  jeepSeat() {
    return this.cart.jeep.seatWorld();
  }

  // Every frame of the chicken's drive: hop in, drive over the bridge, stop
  // the other side, hop out. Returns where the jeep should go (or null: stopped).
  chickenDriving(here, now) {
    const D = this.chickenDrive;
    const { ch, g } = D;
    const c = this.cart;
    const P = this.P;
    const hop = (from, to, t) => {
      const p = BABYLON.Vector3.Lerp(from, to, t);
      p.y += Math.sin(Math.PI * t) * 1.6;
      ch.flying = t < 1;
      ch.moving = true;
      this.placeChicken(ch, p, faceAlong(to.subtract(from)), now);
      Object.assign(ch, { x: p.x, y: p.y, z: p.z });
    };
    const sitInJeep = () => {
      const p = this.jeepSeat();
      ch.flying = false;
      ch.moving = false;
      this.placeChicken(ch, p, c.yaw, now);
      Object.assign(ch, { x: p.x, y: p.y, z: p.z });
    };
    const t = (now - D.t0) / CHICKEN_HOP_MS;
    if (D.phase === 'in') {
      hop(D.from, this.jeepSeat(), Math.min(1, t));
      if (t >= 1) {
        D.phase = 'drive';
        cluck(0.3, 1.3);
      }
      return null;
    }
    if (D.phase === 'drive') {
      sitInJeep();
      const past = (D.dir > 0 ? c.ra - g.a1 : g.a0 - c.ra) * pathR(P, c.ra);
      if (past < CHICKEN_PARK) return follow(P, here, D.dir, 0, JEEP_LOOK, JEEP_EDGE);
      D.phase = 'stop';
      return null;
    }
    if (D.phase === 'stop') {
      sitInJeep();
      if (Math.abs(c.speed) < 0.3) Object.assign(D, { phase: 'out', t0: now, from: this.jeepSeat() });
      return null;
    }
    // Out it hops, back to its seat in the trailer.
    hop(D.from, this.seat(ch), Math.min(1, t));
    if (t >= 1) {
      ch.inTrailer = true;
      ch.flying = false;
      this.chickenDrive = null;
      c.waitGap = null;
      cluck(0.25, 1.1);
    }
    return null;
  }

  // A little chicken, built facing +x (like the climbers).
  makeChickenModel(feathers, red, beak, eye) {
    const { scene } = this;
    const node = new BABYLON.TransformNode('chicken', scene);
    node.parent = this.root;
    const part = (mesh, mat, parent, x, y, z) => { mesh.material = mat; mesh.parent = parent; mesh.position.set(x, y, z); return mesh; };
    const pivot = (parent, x, y, z) => { const p = new BABYLON.TransformNode('hinge', scene); p.parent = parent; p.position.set(x, y, z); return p; };
    const body = pivot(node, 0, 0, 0); // (tips forward when flying)
    node.body = body;
    part(BABYLON.MeshBuilder.CreateSphere('hen', { diameter: 0.7, segments: 10 }, scene), feathers, body, 0, 0.62, 0).scaling.set(1.15, 0.9, 0.85);
    const tail = part(BABYLON.MeshBuilder.CreateSphere('tail', { diameter: 0.4, segments: 6 }, scene), feathers, body, -0.38, 0.82, 0);
    tail.scaling.set(0.6, 1.1, 0.5);
    tail.rotation.z = 0.5;
    // Head (it pecks), with a red comb, a beak and eyes.
    const head = pivot(body, 0.3, 0.84, 0);
    node.head = head;
    part(BABYLON.MeshBuilder.CreateSphere('head', { diameter: 0.36, segments: 8 }, scene), feathers, head, 0.06, 0.14, 0);
    part(BABYLON.MeshBuilder.CreateBox('comb', { width: 0.18, height: 0.13, depth: 0.05 }, scene), red, head, 0.06, 0.34, 0);
    part(BABYLON.MeshBuilder.CreateSphere('wattle', { diameter: 0.09, segments: 4 }, scene), red, head, 0.2, 0.02, 0);
    const b = part(BABYLON.MeshBuilder.CreateCylinder('beak', { diameterTop: 0, diameterBottom: 0.11, height: 0.17, tessellation: 6 }, scene), beak, head, 0.27, 0.12, 0);
    b.rotation.z = -Math.PI / 2;
    for (const z of [-0.12, 0.12]) part(BABYLON.MeshBuilder.CreateSphere('eye', { diameter: 0.06, segments: 4 }, scene), eye, head, 0.17, 0.19, z);
    // Wings (they flap) and legs (they run).
    node.wings = [-1, 1].map((side) => {
      const w = pivot(body, 0, 0.72, side * 0.27);
      const m = part(BABYLON.MeshBuilder.CreateSphere('wing', { diameter: 0.5, segments: 6 }, scene), feathers, w, -0.03, -0.06, side * 0.05);
      m.scaling.set(1, 0.55, 0.22);
      w.side = side;
      return w;
    });
    node.legs = [-0.1, 0.1].map((z) => {
      const leg = pivot(node, 0, 0.34, z);
      part(BABYLON.MeshBuilder.CreateCylinder('leg', { diameter: 0.06, height: 0.34, tessellation: 5 }, scene), beak, leg, 0, -0.17, 0);
      part(BABYLON.MeshBuilder.CreateBox('foot', { width: 0.18, height: 0.03, depth: 0.1 }, scene), beak, leg, 0.05, -0.33, 0);
      return leg;
    });
    node.scaling.setAll(0.9);
    return node;
  }

  // Every frame: the chickens ride in the trailer. A coin or a star the
  // trailer has gone a good way past? A chicken
  // squawks, hops out and runs (or flies) to get it, then back to the
  // trailer and in it hops.
  moveChickens(s, now) {
    const P = this.P;
    const t = this.trailer;
    // (how far the back of the trailer has gone past it)
    const back = { x: t.x - Math.cos(t.yaw) * 1.25, z: t.z + Math.sin(t.yaw) * 1.25 };
    const passed = (it) => -((it.pos.x - back.x) * Math.cos(t.yaw) - (it.pos.z - back.z) * Math.sin(t.yaw));
    if (this.atFarm()) {
      this.moveFarmChickens(s, now);
      return;
    }
    if (now >= this.nextCoinLook) {
      this.nextCoinLook = now + 250;
      for (const c of [...P.coins, ...P.gems]) {
        if (c.got || c.hen || passed(c) < FETCH_BEHIND) continue; // (wait till the trailer's a good way past it)
        if (Math.hypot(c.pos.x - t.x, c.pos.z - t.z) > COIN_SEEN || Math.abs(c.pos.y - c.lift - t.y) > 3) continue;
        const ch = this.chickens.find((q) => q.inTrailer && !q.job);
        if (!ch) break;
        ch.job = c;
        c.hen = ch;
        bawk(0.3, 0.9 + ch.i * 0.06);
        this.pop(c.star ? '🐔 Bawk! A star!' : '🐔 Bawk! A coin!', '#ffd84d');
      }
    }
    const lead = this.henLeader();
    for (const ch of this.chickens) {
      const c = ch.job;
      if (this.chickenDrive?.ch === ch) continue; // (driving the jeep! see chickenDriving)
      if (lead && !c) {
        // You're off on foot: out they hop and come with you.
        if (ch.inTrailer) {
          ch.inTrailer = false;
          ch.flying = true;
          cluck(0.16, 1.2);
        }
        this.moveChicken(ch, this.followSpot(lead, ch, ch.i), s, now);
        continue;
      }
      if (ch.inTrailer && !c) {
        this.sitInTrailer(ch, now);
        continue;
      }
      if (ch.inTrailer) {
        // Out it hops (and flutters down).
        ch.inTrailer = false;
        ch.flying = true;
        cluck(0.16, 1.2);
      }
      // (someone else got it - or the trailer's gone so far it gives up and comes back)
      if (c && (c.got || Math.hypot(ch.x - t.x, ch.z - t.z) > 40)) { ch.job = null; c.hen = null; }
      let T;
      if (ch.job) {
        T = { a: c.a, off: c.off, x: c.pos.x, z: c.pos.z, y: c.pos.y - c.lift, rush: true };
      } else {
        // Back to the trailer (flying, if it's far).
        const rc = roadAt(P, t.x, t.z, t.y);
        T = { a: rc.a, off: rc.off, x: t.x, z: t.z, y: t.y, rush: true, fly: Math.hypot(ch.x - t.x, ch.z - t.z) > 10 };
        if (Math.hypot(ch.x - t.x, ch.z - t.z) < 1.8 && Math.abs(ch.y - t.y) < 2.5) {
          ch.inTrailer = true; // (in it hops)
          ch.flying = false;
          cluck(0.2, 1.1);
          this.sitInTrailer(ch, now);
          continue;
        }
      }
      if (T.fly && !ch.flying) ch.flying = true;
      this.moveChicken(ch, T, s, now);
      // Got there? Peck it up!
      if (ch.job && Math.hypot(ch.x - c.pos.x, ch.z - c.pos.z) < 1 && Math.abs(ch.y + c.lift - c.pos.y) < 1.8) {
        c.got = true;
        c.m.setEnabled(false);
        c.hen = null;
        ch.job = null;
        cluck(0.28, 1.15);
        if (c.star) {
          this.collected += 1;
          stars.add(1);
          this.pop('🐔 +1 ⭐', '#ffd84d');
        } else {
          this.coins += 1;
          this.pop('🐔 +1 🪙', '#ffd84d');
        }
      }
    }
    // Now and then one of them clucks to itself (and wings make a noise).
    if (now >= this.nextCluck) {
      this.nextCluck = now + 2200 + Math.random() * 4000;
      const ch = this.chickens[Math.floor(Math.random() * this.chickens.length)];
      cluck(0.14, 0.9 + ch.i * 0.07);
    }
    if (this.chickens.some((ch) => ch.flying) && now >= this.nextFlap) {
      this.nextFlap = now + 260;
      flap(0.1);
    }
  }

  moveFarmChickens(s, now) {
    const F = this.farm;
    const t = this.trailer;
    const P = this.P;
    for (const ch of this.chickens) {
      if (ch.inTrailer) {
        this.sitInTrailer(ch, now);
        continue;
      }
      if (F.loading && Math.hypot(ch.x - t.x, ch.z - t.z) < 1.5 && Math.abs(ch.y - t.y) < 2) {
        ch.inTrailer = true;
        ch.flying = false;
        this.sitInTrailer(ch, now);
        cluck(0.2, 1.1);
        continue;
      }
      let p = F.loading ? t : F.course[ch.farmGoal];
      if (!F.loading && Math.hypot(ch.x - p.x, ch.z - p.z) < 0.8) {
        ch.farmGoal = (ch.farmGoal + 1) % F.course.length;
        p = F.course[ch.farmGoal];
      }
      const { a, off } = roadAt(P, p.x, p.z, p.y);
      this.moveChicken(ch, { x: p.x, y: p.y, z: p.z, a, off, rush: F.loading }, s, now);
    }
    if (!F.loading || !this.chickens.every((ch) => ch.inTrailer)) return;
    F.got = true;
    if (this.stopForFarmHitch()) F.hook = { t0: now, x: t.x, z: t.z, yaw: t.yaw };
    else t.noHitchUntil = 0;
  }

  // Walk along the road towards T (a spot on it) - or fly, if there's a gap
  // in the way or T is up or down on another loop.
  moveChicken(ch, T, s, now) {
    const P = this.P;
    const here = roadAt(P, ch.x, ch.z, ch.y);
    ch.ra = here.a;
    ch.off = here.off;
    const dist = Math.abs(T.a - here.a) * pathR(P, here.a);
    const fx = ch.x;
    const fz = ch.z;
    if (!ch.flying) {
      const speed = T.rush ? HEN_RUN : Math.min(HEN_RUN, Math.max(0, dist - 0.3) * 2.5); // (slows down as it catches up)
      const want = dist < 2.5 ? T : follow(P, here, Math.sign(T.a - here.a) || 1, T.off, 2);
      let fly = Math.abs(T.y - ch.y) > 3;
      if (!fly && speed > 0.01) {
        const l = Math.hypot(want.x - ch.x, want.z - ch.z) || 1;
        fly = groundAt(P, ch.x + (want.x - ch.x) / l * 1.2, ch.z + (want.z - ch.z) / l * 1.2, ch.y + 0.5) < ch.y - 1.5; // (a gap!)
      }
      if (fly) {
        ch.flying = true; // (up, up and away!)
        cluck(0.16, 1.2);
      } else {
        walk(P, ch, want.x, want.z, speed * s);
        const g = groundAt(P, ch.x, ch.z, ch.y + 0.5);
        if (g < ch.y - 0.8) ch.flying = true;
        else ch.y = g;
      }
    }
    if (ch.flying) {
      // Fly a little above the spot (over anything in the way), then drop down onto it.
      const flat = Math.hypot(T.x - ch.x, T.z - ch.z);
      const ty = T.y + (flat > 2 ? 1.4 : 0.1);
      const step = Math.min(flat, HEN_FLY * s);
      if (flat > 1e-3) {
        ch.x += (T.x - ch.x) / flat * step;
        ch.z += (T.z - ch.z) / flat * step;
      }
      ch.y += clamp((ty - ch.y) * 3.5, -9, 9) * s;
      const g = groundAt(P, ch.x, ch.z, ch.y + 0.5);
      if (ch.y < g) ch.y = g;
      if (flat < 1.2 && Math.abs(T.y - ch.y) < 2 && ch.y - g < 2.5) {
        ch.y = g;
        ch.flying = false;
      }
    }
    const moved = Math.hypot(ch.x - fx, ch.z - fz);
    ch.moving = moved > 1e-4 || ch.flying;
    if (moved > 1e-4) {
      ch.face = faceAlong({ x: ch.x - fx, z: ch.z - fz });
    } else if (!ch.flying) {
      const lead = this.runners[0]; // (look at you)
      ch.face = faceAlong({ x: lead.x - ch.x, z: lead.z - ch.z });
    }
    this.placeChicken(ch, new BABYLON.Vector3(ch.x, ch.y, ch.z), ch.face, now);
  }

  placeChicken(ch, pos, face, now) {
    const m = ch.model;
    const t = now / 1000 + ch.phase;
    m.position.copyFrom(pos);
    m.rotation.y = face;
    const run = ch.moving && !ch.flying;
    m.position.y += run ? Math.abs(Math.sin(t * 16)) * 0.08 : 0;
    const swing = run ? Math.sin(t * 16) * 0.7 : 0;
    m.legs[0].rotation.z = ch.flying ? -0.9 : swing;
    m.legs[1].rotation.z = ch.flying ? -0.9 : -swing;
    const flapA = ch.flying ? 0.4 + Math.sin(t * 32) * 0.9 : (ch.job ? 0.3 + Math.sin(t * 20) * 0.3 : 0); // (wings out when it's excited)
    for (const w of m.wings) w.rotation.x = -w.side * flapA;
    m.body.rotation.z = ch.flying ? -0.3 : 0;
    // Head: bobs when it runs, and now and then pecks at the ground.
    const peck = !ch.moving && Math.sin(t * 1.3) > 0.85 ? Math.sin(t * 14) * 0.5 - 0.6 : 0;
    m.head.rotation.z = run ? Math.sin(t * 16) * 0.15 : peck;
  }

  // Building a bridge over a gap: walk up to its edge (on foot) and the first
  // posts go in; then get over to the other side (fly!) and the finish posts
  // go in - and the bridge builds. Glowing see-through posts show where to go.
  checkGaps(now) {
    const P = this.P;
    let show = null;
    for (const g of P.gaps) {
      if (g.built || g.building) continue;
      for (const r of this.runners) {
        if (this.driving(r) || Math.abs(baseY(P, r.ra) - g.y) > 1.8) continue;
        const R = pathR(P, r.ra);
        const d = [Math.abs(r.ra - g.a0) * R, Math.abs(r.ra - g.a1) * R];
        // (which side of the gap: below its lower end, or above its upper one)
        const side = r.ra < g.a0 + 0.2 / R ? 0 : r.ra > g.a1 - 0.2 / R ? 1 : -1;
        const end = g.first == null ? (d[0] < d[1] ? 0 : 1) : 1 - g.first;
        if (g.first == null && d[end] > 14) continue;
        if (!show || g.first != null) show = { g, end };
        if (!r.ground || side !== end || d[end] > NEAR_GAP + 0.8) continue;
        // (the posts cost coins)
        if (this.coins < POST_COST) {
          if (now > (g.hintAt || 0)) {
            g.hintAt = now + 4000;
            this.pop(`Need ${POST_COST} 🪙 for the posts`, '#ffd84d');
          }
          break;
        }
        this.coins -= POST_COST;
        this.pop(`-${POST_COST} 🪙`, '#ffae1f');
        this.placePosts(P, g, end);
        if (g.first == null) {
          g.first = end;
          this.banner('🌉 First posts in!', 'Now fly over to the other side 🎒');
        } else {
          this.buildGapBridge(P, g, g.first);
        }
        break;
      }
    }
    // The glowing posts: at the end of the gap to go to next.
    const G = this.ghostPosts();
    G.setEnabled(!!show);
    if (show) {
      const [p0, p1] = this.postSpots(P, show.g, show.end);
      G.posts[0].position.copyFrom(p0);
      G.posts[1].position.copyFrom(p1);
      G.ring.position.set((p0.x + p1.x) / 2, p0.y - 1.1, (p0.z + p1.z) / 2);
      G.ring.scaling.setAll(1 + 0.08 * Math.sin(now / 150));
    }
  }

  moveRunner(r, s, now) {
    const P = this.P;
    // In the jeep: you go where it goes (moveCart drives it).
    if (this.driving(r)) {
      const c = this.cart;
      Object.assign(r, { x: c.x, y: c.y, z: c.z, ra: c.ra, off: c.off, vy: 0, ground: true, fallFrom: c.y, moving: Math.abs(c.speed) > 0.1, face: c.yaw });
      r.fuel = Math.min(1, r.fuel + REFILL * s);
      r.model.setEnabled(false);
      return;
    }
    const here = roadAt(P, r.x, r.z, r.y);
    r.ra = here.a;
    r.off = here.off;
    // Where to: knocked back by a zombie; flying straight at a bit of road on
    // another loop that you tapped; along the road (auto run); or to the spot
    // you tapped (point & go).
    if (r.aim && r.ground && ((r.aim.across == null && !r.aim.hop && Math.abs(baseY(P, r.aim.a) - baseY(P, here.a)) < 3)
      || (r.aim.across != null && (Math.sign(here.a - r.aim.across) === Math.sign(r.aim.a - r.aim.across) || r.y < r.aim.y - 3))
      || (Math.hypot(r.aim.x - r.x, r.aim.z - r.z) < 2.5 && Math.abs(r.aim.y - r.y) < 2))) r.aim = null; // (made it there - or fell in)
    let want = null;
    if (now < (r.knockUntil || 0)) {
      want = { x: r.x + r.knock.x, z: r.z + r.knock.z };
    } else if (r.aim && (!r.ground || r.aim.y < r.y - 2 || r.fuel > 0.3)) {
      // Straight there: up with the jetpack (see below), or off the edge and down.
      want = r.aim;
    } else if (r.running) {
      want = follow(P, here, r.dir, r.wantOff, LOOK);
    } else if (r.goal) {
      const G = r.goal;
      const sameLoop = Math.abs(baseY(P, G.a) - baseY(P, here.a)) < 3;
      if (sameLoop && Math.hypot(G.x - r.x, G.z - r.z) < 0.25) {
        r.goal = null;
      } else {
        if (Math.abs(G.a - here.a) > 1e-3) r.dir = Math.sign(G.a - here.a);
        want = sameLoop && Math.abs(G.a - here.a) * pathR(P, here.a) < LOOK ? G : follow(P, here, r.dir, G.off, LOOK);
      }
    }
    const fx = r.x;
    const fz = r.z;
    if (want) walk(P, r, want.x, want.z, (want === r.aim && r.aim.hop ? HOP_SPEED : RUN) * s); // (hopping out of the jeep's way: quick!)
    // (not back past where the road starts)
    if ((r.x !== fx || r.z !== fz) && roadAt(P, r.x, r.z, r.y).a < P.pathStart) {
      r.x = fx;
      r.z = fz;
      r.running = false;
      r.goal = null;
    }
    r.moving = r.x !== fx || r.z !== fz;
    if (r.moving) r.face = faceAlong({ x: r.x - fx, z: r.z - fz });
    // Jetpack: push up while JETPACK is held and there's fuel
    // - or by itself, to get up to a higher bit of road you tapped.
    const up = r.aim && r.aim.y > r.y - 1 && r.y < r.aim.y + 2.5 && (!r.ground || r.fuel > 0.3);
    if (up && r.fuel <= 0) r.aim = null; // (out of fuel: down you come, and that's that)
    // Hopping down to a lower bit of road: a puff of the jetpack right at the
    // edge (a little hop off it), then down, then another puff just before
    // the ground (to land gently).
    let brake = false;
    if (r.ground && !r.aim) r.hopped = false;
    if (r.aim && r.aim.y < r.y - 1.5) {
      if (r.ground && !r.hopped) {
        const l = Math.hypot(r.aim.x - r.x, r.aim.z - r.z) || 1;
        const ahead = groundAt(P, r.x + (r.aim.x - r.x) / l * 0.9, r.z + (r.aim.z - r.z) / l * 0.9, r.y + 0.5);
        if (ahead < r.y - 1.5) {
          r.hopped = true;
          r.hopUntil = now + HOP_MS;
        }
      } else if (!r.ground) {
        // (start just high enough up to slow down to a gentle speed by the ground)
        const above = r.y - r.aim.y; // (how high above where you will land - not the cliff you are falling past)
        const need = Math.max(0, (r.vy * r.vy - LAND_SPEED * LAND_SPEED) / (2 * (LAND_PUSH - GRAVITY)));
        brake = r.vy < -LAND_SPEED && above > 0.2 && above < need + 1.5;
      }
    }
    const hop = now < (r.hopUntil || 0);
    const jet = (r.boosting || up || hop || brake) && r.fuel > 0;
    if (jet) {
      r.vy += (brake ? LAND_PUSH : BOOST_UP) * s;
      r.fuel = Math.max(0, r.fuel - s / FUEL_SECS);
    }
    fall(P, r, s);
    // Fell right off the bottom of the road (on a later peak)? Back to where the bridge came in.
    if (this.cur > 0 && r.y < P.startY - 12) {
      this.putOnRoad(r, P.startA, 0, 0.5);
      Object.assign(r, { vy: 0, ground: false, running: false, goal: null, aim: null });
      this.pop('Oops! Back to the bridge', r.color);
    }
    if (r.ground) r.fuel = Math.min(1, r.fuel + REFILL * s);
    this.placeModel(r, new BABYLON.Vector3(r.x, r.y, r.z), r.face, jet, now);
    r.model.setEnabled(!(now < (r.safeUntil || 0) && Math.floor(now / 110) % 2)); // (blink after a bump)
  }

  // Put a climber's model at `pos`, facing `face`, legs going if they're moving.
  placeModel(r, pos, face, jet, now) {
    const m = r.model;
    m.position.copyFrom(pos);
    m.rotation.y = face;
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
    const s = Math.min(0.05, dt / 1000);
    const P = this.P;
    if (this.lost || !this.started || this.leaving || this.arriving) {
      // (waiting to start, or the zombies got the cart: everything stands still)
      for (const z of this.zombies) bobZombieArms(z.model, z.kind);
      this.moveCamera(s);
      this.drawHud();
      return;
    }
    if (!this.P.caves) this.makeCaves(this.P); // (each peak's caves, the first time you're on it)
    this.holdToGo(now);
    if (this.crossing) this.walkBridge(s, now);
    else {
      if (this.farm?.hook) this.hookAtFarm(now);
      else {
        this.moveCart(s, now);
        this.moveTrailer(now);
      }
      for (const r of this.runners) this.moveRunner(r, s, now);
      this.checkFarm(now);
      this.moveChickens(s, now);
      this.checkGaps(now);
      if (this.zombiesOn) this.zombieTime(s, now);
    }
    this.moveGunner(s, now);
    for (const c of this.clouds) {
      c.angle += c.speed * s;
      const d = P.baseR + 25 + c.spread * 60;
      c.position.set(P.cx + Math.sin(c.angle) * d, 4 + c.lift * P.peak * 0.85, P.cz - Math.cos(c.angle) * d);
      c.rotation.y = -c.angle;
    }
    // Stars: spin, and get picked up.
    const near = (r, p, d) => Math.hypot(r.x - p.x, r.z - p.z) < d && Math.abs(r.y + 1 - p.y) < 1.6;
    for (const g of P.gems) {
      if (g.got) continue;
      g.m.rotation.y = now / 400;
      if (this.crossing) continue;
      for (const r of this.runners) {
        if (near(r, g.pos, 1.3)) {
          g.got = true;
          g.m.setEnabled(false);
          this.collected += 1;
          stars.add(1);
          this.pop('+1 ⭐', r.color);
          break;
        }
      }
    }
    // Coins: spin, and get picked up (a bit wider in the jeep).
    for (const c of P.coins) {
      if (c.got) continue;
      c.m.rotation.y = now / 300;
      if (this.crossing) continue;
      for (const r of this.runners) {
        if (near(r, c.pos, this.driving(r) ? 2.2 : 1.3)) {
          c.got = true;
          c.m.setEnabled(false);
          this.coins += 1;
          this.pop('+1 🪙', r.color);
          break;
        }
      }
    }
    for (const Q of this.peaks) if (Q?.flag) Q.flag.rotation.y = Math.sin(now / 300) * 0.25;
    // Walked into the spaceship: off to space!
    if (this.updateShip(now)) {
      this.moveCamera(s);
      return;
    }
    // Made it to the top (with the cart): across the bridge to the next peak!
    // (this.P, not P: you might have just stepped off a bridge onto the next peak)
    const top = this.P;
    if (!this.crossing && this.runners.some((r) => r.ground && r.ra >= top.aTop - 0.02 && r.y > top.summitY - 0.8)) {
      if (this.cart.held) this.startCrossing();
      else if (now > (this.cartHintAt || 0)) {
        this.cartHintAt = now + 5000;
        this.banner('🚙 Bring the jeep!', 'It has to come to the top with you');
      }
    }
    this.moveCamera(s);
    // Clouds right by the camera would fill the screen: hide those.
    for (const c of this.clouds) c.setEnabled(BABYLON.Vector3.Distance(c.position, this.camera.position) > 22);
    this.drawHud();
  }

  // ---------- The rope bridge ----------

  // Top of a peak: a cheer, stars, then everyone walks across together.
  startCrossing() {
    const P = this.P;
    const next = this.peaks[this.cur + 1];
    stars.add(15);
    this.banner(`${P.theme.icon} ${P.theme.name}! +15 ⭐`, `You brought the jeep! Next: ${next.theme.icon} ${next.theme.name}`);
    const B = P.bridge;
    // Each climber: from where they are (a climber left behind gets a lift)
    // to the start of the bridge, then across it.
    this.crossing = {
      t: 0,
      speed: Math.max(CROSS, (B.len + 20) / 6), // (long bridges: quicker, so it never takes long)
      runners: this.runners.map((r, i) => {
        const here = new BABYLON.Vector3(r.x, r.y, r.z);
        const start = B.from.add(new BABYLON.Vector3(0, 0, 0));
        const lead = BABYLON.Vector3.Distance(here, start);
        return { r, here, start, lead, delay: i * 0.35 };
      }),
    };
    // The jeep drives across (its driver in it, so it goes when they go).
    const c = this.cart;
    const cartHere = c.pos.clone();
    const driver = this.crossing.runners.find((w) => w.r === c.held);
    this.crossing.cart = { here: cartHere, start: B.from, lead: BABYLON.Vector3.Distance(cartHere, B.from), delay: driver ? driver.delay : this.runners.length * 0.35 + 0.15 };
    // ...towing the trailer, with all the chickens in it.
    if (!this.trailer.hitched) {
      this.trailer.hitched = true; // (left it behind? the jeep fetches it)
      if (this.farm) this.farm.got = true;
      this.trailerBehind();
    }
    this.chickensIn();
    bawk(0.25, 1);
    for (const r of this.runners) {
      r.running = false;
      r.goal = null;
      r.boosting = false;
    }
  }

  walkBridge(s, now) {
    const C = this.crossing;
    const B = this.P.bridge;
    C.t += s;
    let done = true;
    for (const w of C.runners) {
      const r = w.r;
      const d = Math.max(0, (C.t - w.delay) * C.speed);
      let pos;
      let face;
      let flying = false;
      if (d < w.lead) {
        // Getting to the bridge (flying up if they were behind).
        const t = d / w.lead;
        pos = BABYLON.Vector3.Lerp(w.here, w.start, t);
        flying = w.start.y - w.here.y > 2;
        if (flying) pos.y += Math.sin(Math.PI * t) * 3;
        face = faceAlong(w.start.subtract(w.here));
        done = false;
      } else {
        const t = Math.min(1, (d - w.lead) / B.len);
        pos = B.at(t);
        face = faceAlong(B.to.subtract(B.from));
        if (t < 1) done = false;
      }
      r.ground = !flying;
      r.moving = true;
      r.pos = pos;
      // (side by side on the bridge, not on top of each other)
      const sideways = new BABYLON.Vector3(B.to.z - B.from.z, 0, B.from.x - B.to.x).normalize().scale((r.i - 0.5) * 1.4 * (this.runners.length > 1 ? 1 : 0));
      this.placeModel(r, pos.add(sideways), face, flying, now);
      r.model.setEnabled(!this.driving(r)); // (the driver's in the jeep)
    }
    // The jeep, driving across.
    const w = C.cart;
    const d = Math.max(0, (C.t - w.delay) * C.speed);
    let cpos;
    if (d < w.lead) {
      cpos = BABYLON.Vector3.Lerp(w.here, w.start, d / w.lead);
      done = false;
    } else {
      const t = Math.min(1, (d - w.lead) / B.len);
      cpos = B.at(t);
      if (t < 1) done = false;
    }
    this.placeCart(cpos, faceAlong(B.to.subtract(B.from)));
    // The trailer behind it, the chickens riding in it.
    this.moveTrailer(now);
    for (const ch of this.chickens) this.sitInTrailer(ch, now);
    if (done) this.arrive();
  }

  // Off the bridge onto the next peak: its road starts right here.
  arrive() {
    this.cur += 1;
    const P = this.P;
    this.crossing = null;
    // The jeep first (driven by Blue), then the others just ahead of it.
    this.cart.held = this.runners[0];
    this.parkCart(P.startA + 0.03, 0, 1);
    const R = pathR(P, P.startA);
    this.runners.forEach((r, i) => {
      this.putOnRoad(r, P.startA + 0.03 + (i ? (TRAIL + 1) / R : 0), i ? 1.5 : 0);
      Object.assign(r, { vy: 0, ground: true, dir: 1, fuel: 1, running: false, goal: null, aim: null, wantOff: 0 });
    });
    // (the trailer came across behind the jeep, the chickens in it)
    this.chickensIn();
    // Keep the camera where it is, just measured from the new peak.
    const c = this.camera.position;
    this.camAngle = Math.atan2(c.x - P.cx, -(c.z - P.cz));
    this.backdrop.position.set(P.cx, 0, P.cz);
    // The horde on the old peak comes after you over the bridge (new ones
    // start walking across it in a moment).
    this.clearZombies();
    this.clearSwarm();
    this.clearBridgeCrowd();
    this.zClock = 0;
    this.nextZombie = ZOMBIES_FOLLOW;
    // Get the one after ready, and throw away the one before last.
    this.makePeak(this.cur + 1);
    const gone = this.peaks[this.cur - 2];
    if (gone) this.dropPeak(gone);
  }

  banner(title, sub) {
    const { W, H } = this.world;
    const b = el('div', 'climb-banner');
    b.innerHTML = `<div>${title}</div><div class="climb-banner-sub">${sub}</div>`;
    Object.assign(b.style, { left: `${W / 2}px`, top: `${H * 0.32}px` });
    this.ui.append(b);
    setTimeout(() => b.remove(), 3200);
  }

  // ---------- Camera ----------

  // The camera sits out from the mountain behind the climbers (the middle of
  // two), a little above, and swings round the mountain with them. Zoomed
  // right out, it looks at the whole mountain. On a bridge, it watches from
  // the side.
  moveCamera(s) {
    const P = this.P;
    const rs = this.runners;
    const k = 1 - Math.pow(0.03, s);
    if (this.roadCameraBlend) {
      this.camera.fov += (0.8 - this.camera.fov) * k;
      this.scene.fogStart += (300 - this.scene.fogStart) * k;
      this.scene.fogEnd += (1300 - this.scene.fogEnd) * k;
      if (Math.abs(this.scene.fogEnd - 1300) < 1) this.roadCameraBlend = false;
    }
    const far = Math.max(210, P.peak * 2.6);
    let dist = Math.min(this.zoom, far);
    const Z = this.zoomOverride;
    if (Z) {
      if (performance.now() < Z.until) dist = Math.min(far, Z.dist);
      else this.zoomOverride = null;
    }
    this.darken(s);
    let want;
    let dir;
    if (this.crossing) {
      const mid = rs.reduce((t, r) => t.add(r.pos || BABYLON.Vector3.Zero()), BABYLON.Vector3.Zero()).scale(1 / rs.length);
      want = mid.add(new BABYLON.Vector3(0, 1.5, 0));
      const B = P.bridge;
      const along = B.to.subtract(B.from).normalize();
      dir = new BABYLON.Vector3(along.z, 0.5, -along.x).add(along.scale(-0.35)).normalize();
      dist = Math.max(dist, 30);
    } else {
      // Average angle (the short way round) and height. (A chicken driving
      // the jeep over a bridge: watch the jeep, then glide back to you.)
      const who = this.chickenDrive ? [this.cart] : rs;
      const ang = (r) => Math.atan2(r.x - P.cx, -(r.z - P.cz));
      const a = Math.atan2(who.reduce((t, r) => t + Math.sin(ang(r)), 0), who.reduce((t, r) => t + Math.cos(ang(r)), 0));
      const y = who.reduce((t, r) => t + r.y, 0) / who.length;
      // (the zoom-out moment: from the far side, away from the next mountain)
      const aim = this.zoomOverride ? P.outA + Math.PI : a;
      this.camAngle += turn(aim - this.camAngle) * (this.zoomOverride ? 1 - Math.pow(0.3, s) : k);
      if (who.length > 1) {
        dist = Math.max(dist, Math.hypot(rs[0].x - rs[1].x, rs[0].y - rs[1].y, rs[0].z - rs[1].z) * 1.3 + 12);
      }
      const t = Math.min(1, Math.max(0, ((this.camDist ?? dist) - ZOOM.start) / (far - ZOOM.start)));
      const near = this.chickenDrive ? new BABYLON.Vector3(this.cart.x, this.cart.y + 1.5, this.cart.z) : spot(P, this.camAngle, y + 1.5);
      const whole = new BABYLON.Vector3(P.cx, P.peak * 0.42, P.cz);
      want = BABYLON.Vector3.Lerp(near, whole, t * t);
      const ca = this.camAngle - 0.18;
      dir = new BABYLON.Vector3(Math.sin(ca), 0.42, -Math.cos(ca)).normalize();
    }
    this.camDist = (this.camDist ?? dist) + (dist - (this.camDist ?? dist)) * k;
    if (!this.look) this.look = want.clone();
    this.look.addInPlace(want.subtract(this.look).scale(k));
    this.camDir = this.camDir ? BABYLON.Vector3.Lerp(this.camDir, dir, k).normalize() : dir;
    // Never inside another mountain: the camera rises up and looks down more
    // steeply as it gets near one, so it passes over the outside of it. It
    // starts rising early (before it gets close) and glides, so there are no
    // jumps. Only if rising all the way isn't enough does it come in closer.
    const clear = (pos, room) => this.peaks.every((Q) => !Q || Q === P
      || Math.hypot(pos.x - Q.cx, pos.z - Q.cz) > rockAt(Q, pos.y, Math.atan2(pos.x - Q.cx, -(pos.z - Q.cz))) + room);
    const up = new BABYLON.Vector3(0, 1, 0);
    const tilt = (lift) => BABYLON.Vector3.Lerp(this.camDir, up, lift).normalize();
    let wantLift = 0;
    while (wantLift < 0.85 && !clear(this.look.add(tilt(wantLift).scale(this.camDist)), 20)) wantLift += 0.05;
    let wantD = this.camDist;
    if (wantLift >= 0.85) {
      while (wantD > 10 && !clear(this.look.add(tilt(wantLift).scale(wantD)), 8)) wantD -= 1;
    }
    const glide = 1 - Math.pow(0.08, s);
    this.lift = (this.lift ?? wantLift) + (wantLift - (this.lift ?? wantLift)) * glide;
    this.safeD = (this.safeD ?? wantD) + (wantD - (this.safeD ?? wantD)) * glide;
    this.camera.position.copyFrom(this.look.add(tilt(this.lift).scale(Math.min(this.safeD, this.camDist))));
    this.camera.setTarget(this.look);
    // The sun stays behind the camera, so the side you're looking at is lit.
    const sun = this.scene.getLightByName('sun');
    if (sun) sun.direction.set(-this.camDir.x * 0.6, -1, -this.camDir.z * 0.6);
  }

  // ---------- Touch: tap, hold, swipe, pinch ----------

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
    // Holding a finger on the screen (not zooming): that climber goes toward
    // the finger, and keeps following it as it moves (like Zombie Jeep). Let
    // go and they stop. (Worked out a few times a second, not every frame.)
    this.holdToGo = (now) => {
      if (pinch || this.crossing) return;
      for (const f of fingers.values()) {
        if (!f.r || now - (f.steered || 0) < STEER_MS) continue;
        f.steered = now;
        steerTo(f);
      }
    };
    const down = (e) => {
      const now = performance.now();
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, r: null, t: now });
      // A second finger while one is walking a climber about (on their side
      // of the screen): the jetpack, while it's down. (Otherwise: zoom.)
      const walker = [...fingers.values()].find((g) => g.r && !this.driving(g.r));
      if (fingers.size === 2 && walker && e.pointerType !== 'mouse' && this.runnerFor(e.clientX, stage, e) === walker.r) {
        const f = fingers.get(e.pointerId);
        f.jet = walker.r;
        f.swiping = true; // (not a tap)
        walker.r.boosting = true;
        return;
      }
      if (fingers.size === 2) {
        // Two fingers: zooming, not running.
        for (const f of fingers.values()) {
          if (f.r) stop(f.r);
          f.r = null;
        }
        pinch = { d: spread(), zoom: this.zoom };
        return;
      }
      // Which climber: one player - always Blue. Two players - your half of
      // the screen (left = Blue, right = Orange).
      const f = fingers.get(e.pointerId);
      f.r = this.runnerFor(e.clientX, stage, e);
      // (a finger already steering that climber hands over to this one)
      for (const g of fingers.values()) if (g !== f && g.r === f.r) g.r = null;
    };
    const stop = (r) => {
      r.running = false;
      r.goal = null;
      if (r.ground && !r.aim?.across) r.aim = null;
    };
    // Head for the spot under finger f: walk there (or drive the jeep there).
    const steerTo = (f) => {
      const r = f.r;
      const P = this.P;
      const hit = this.pickGround(f.x, f.y, canvas);
      if (!hit) return; // (the sky: keep going where you were)
      const rc = roadAt(P, hit.x, hit.z, hit.y);
      const [o0, o1] = offRange(P, rc.a);
      const off = clamp(rc.off, o0, o1);
      const p = roadSpot(P, rc.a, off);
      const G = { a: rc.a, off, x: p.x, y: p.y, z: p.z };
      // A bit of road a loop up (or down), not too far: straight there - the
      // jetpack flies you up, or you hop off the edge and down.
      const close = !this.driving(r) && Math.hypot(G.x - r.x, G.z - r.z) < 30;
      // (the other side of a gap with no bridge: fly over it too)
      const gap = Math.abs(baseY(P, rc.a) - baseY(P, r.ra)) <= 3 && P.gaps.find((g) => !g.built
        && Math.abs(g.y - baseY(P, r.ra)) < 2 && Math.min(r.ra, rc.a) < g.a1 && Math.max(r.ra, rc.a) > g.a0);
      const aim = close && (gap || Math.abs(baseY(P, rc.a) - baseY(P, r.ra)) > 3)
        ? { ...G, across: gap ? (gap.a0 + gap.a1) / 2 : null } : null;
      if (aim || !r.aim || r.ground) r.aim = aim;
      r.hopped = false;
      r.running = false;
      // In the jeep, a finger just behind it: back up to there.
      if (this.driving(r)) {
        const c = this.cart;
        const dx = G.x - c.x;
        const dz = G.z - c.z;
        if (dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw) < -1 && Math.hypot(dx, dz) < BACK_UP && Math.abs(G.y - c.y) < 3) {
          r.aim = null;
          r.goal = { ...G, back: true };
          return;
        }
      }
      if (Math.abs(rc.a - r.ra) > 1e-3) r.dir = Math.sign(rc.a - r.ra);
      r.goal = G;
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
      if (Math.hypot(f.x - f.x0, f.y - f.y0) > swipeDist() / 2) f.swiping = true; // (moving the finger: not a tap)
    };
    const up = (e) => {
      const f = fingers.get(e.pointerId);
      fingers.delete(e.pointerId);
      if (fingers.size < 2) pinch = null;
      if (!f) return;
      if (f.jet) {
        f.jet.boosting = false;
        return;
      }
      if (f.r) stop(f.r);
      // A quick tap (finger hardly moved) on the spaceship (near the top),
      // the trailer (load or unhitch it) or the jeep (get in / get out).
      if (f.swiping || performance.now() - f.t > TAP_MS) return;
      const at = this.canvasXY(f.x, f.y, canvas);
      if (this.tapShip(at)) return;
      if (f.r && !this.crossing && !this.tapTrailer(at)) this.tapCart(at, f.r);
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

  // Where on the mountain the screen spot (client x, y) is - or null (the sky).
  pickGround(cx, cy, canvas) {
    const rect = canvas.getBoundingClientRect();
    const eng = this.scene.getEngine();
    const k = eng.getHardwareScalingLevel();
    const x = (cx - rect.left) * eng.getRenderWidth() / rect.width * k;
    const y = (cy - rect.top) * eng.getRenderHeight() / rect.height * k;
    const P = this.P;
    const hit = this.scene.pick(x, y, (m) => m === P.terrain, false, this.camera);
    return hit?.hit ? hit.pickedPoint : null;
  }

  // Where climber r is on the screen, and where a step further up the road would be.
  onScreen(r) {
    const eng = this.scene.getEngine();
    const view = this.camera.viewport.toGlobal(eng.getRenderWidth(), eng.getRenderHeight());
    const m = this.scene.getTransformMatrix();
    const ahead = roadSpot(this.P, r.ra + 0.05, r.off, r.y + 1);
    return {
      here: BABYLON.Vector3.Project(new BABYLON.Vector3(r.x, r.y + 1, r.z), BABYLON.Matrix.Identity(), m, view),
      ahead: BABYLON.Vector3.Project(ahead, BABYLON.Matrix.Identity(), m, view),
    };
  }

  // Which way along the road (1 = up it) a tap at screen spot `at` is.
  sideOf(at, r) {
    const { here, ahead } = this.onScreen(r);
    return (at.x > here.x) === (ahead.x > here.x) ? 1 : -1;
  }

  // Two players: which climber a finger at screen x (client) belongs to.
  runnerFor(cx, stage, e = null) {
    if (this.runners.length < 2) return this.runners[0];
    // A friend from the other device: their touches are for their climber.
    const slot = e && window.coopSlot?.(e);
    if (slot != null) return this.runners[slot] || this.runners[0];
    const rect = stage.getBoundingClientRect();
    return cx < rect.left + rect.width / 2 ? this.runners[0] : this.runners[1];
  }

  // Two players, auto run: left part of your half = run left on the screen.
  halfSide(cx, r, stage) {
    const rect = stage.getBoundingClientRect();
    const half = rect.width / 2;
    const left = rect.left + (r.i === 0 ? 0 : half);
    const onRight = cx > left + half / 2;
    const { here, ahead } = this.onScreen(r);
    return onRight === (ahead.x > here.x) ? 1 : -1;
  }

  setZoom(z) {
    this.zoom = Math.min(Math.max(210, this.P.peak * 2.6), Math.max(ZOOM.near, z));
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
    this.coinEl = el('div', 'climb-alt');
    Object.assign(this.coinEl.style, { left: '24px', top: '150px' });
    ui.append(this.coinEl);
    this.peakEl = el('div', 'climb-alt climb-peak');
    Object.assign(this.peakEl.style, { left: '24px', top: '214px' });
    ui.append(this.peakEl);
    this.fuelEls = [];
    button(ui, W - 80, 52, '◀ Back', () => this.onBack(), { width: 130, height: 60, fontSize: 24 });
    this.controls = [];
    this.layoutControls();
    this.joinBtn = button(ui, W / 2, H - 70, '+ Player 2', () => this.addPlayer2(),
      { width: 220, height: 64, fontSize: 28, color: PLAYERS[1].color });
  }

  // At the start: zombies or no zombies? (The last choice is remembered.)
  askZombies() {
    const { W, H } = this.world;
    let pick = true;
    try { pick = localStorage.getItem('donovan-mountain-zombies') !== 'off'; } catch { /* fine */ }
    const box = el('div', 'climb-start tap');
    Object.assign(box.style, { left: `${W / 2}px`, top: `${H * 0.45}px` });
    box.innerHTML = '<div class="climb-start-title">⛰️ Mountain Climb</div>'
      + '<div class="climb-start-sub">Drive the jeep 🚙 to the top of every peak!</div>';
    const row = box.appendChild(el('div', 'climb-start-row'));
    for (const [on, label, note] of [[true, '🧟 Zombies', 'They chase you up the mountain'], [false, '🙂 No zombies', 'Just climbing']]) {
      const b = row.appendChild(el('div', `climb-choice${on === pick ? ' on' : ''}`));
      b.innerHTML = `<div>${label}</div><div class="climb-choice-note">${note}</div>`;
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        try { localStorage.setItem('donovan-mountain-zombies', on ? 'on' : 'off'); } catch { /* fine */ }
        this.zombiesOn = on;
        this.started = true;
        box.remove();
        this.showHint();
      });
    }
    box.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.ui.append(box);
  }

  showHint() {
    const { W, H } = this.world;
    const hint = el('div', 'climb-hint');
    hint.innerHTML = (this.atFarm() ? '🐔 At the farm, tap the parked trailer to call the chickens!<br>' : '') + '👆 Hold your finger where to go, let go to stop (a ledge up: the jetpack flies you) · 🚀 Hold JETPACK to fly<br>🚙 Drive the jeep to the top (tap it to get in or out) · Tap the 🐔 trailer to unhitch it, back into it to hook it on · At a gap: 🪙 buy the bridge posts, walk to one side, fly to the other'
      + (this.zombiesOn ? '<br>🧟 Don\'t let the zombies get your jeep!' : '');
    Object.assign(hint.style, { left: `${W / 2}px`, top: `${H * 0.3}px`, width: `${W * 0.88}px` });
    this.ui.append(hint);
    setTimeout(() => hint.remove(), 6000);
  }

  // The zombies got the cart: game over.
  lose() {
    if (this.lost) return;
    this.lost = true;
    for (const e of this.ui.querySelectorAll('.climb-hint, .climb-banner')) e.remove();
    for (const r of this.runners) { r.running = false; r.goal = null; r.boosting = false; }
    const { W, H } = this.world;
    const box = el('div', 'winner');
    box.style.top = `${H * 0.3}px`;
    const best = Math.max(...this.runners.map((r) => r.y));
    box.innerHTML = '<div class="winner-title" style="color:#7bd389">🧟 They got the jeep!</div>'
      + `<div class="winner-sub">You made it to ${Math.round(best * METERS)} m · ${this.P.theme.icon} Peak ${this.cur + 1}</div>`;
    this.ui.append(box);
    button(this.ui, W / 2, H * 0.3 + 150, 'Climb again', () => this.onRestart(),
      { width: 300, height: 84, fontSize: 38, color: '#2ecc71' });
  }

  // One player: GET IN bottom-left, JETPACK bottom-right. Two players (sitting
  // side by side): each gets GET IN + JETPACK in their own bottom corner.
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
      // 🚙 Get in / get out, and the jetpack (hold it) - like Zombie Jeep.
      const car = this.roundButton(jx, jy, B, 'GET IN', r.color, () => this.jeepButton(r), null);
      car.classList.add('jeep-btn');
      r.jeepBtn = car;
      const boost = this.roundButton(bx, by, B, 'JETPACK', r.color, () => { r.boosting = true; }, () => { r.boosting = false; });
      boost.classList.add('jeep-btn');
      this.controls.push(boost, car);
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
    this.putOnRoad(r, b.ra - 2 / pathR(this.P, b.ra), clamp(b.off + 1.5, -ROAD + 0.7, ROAD - 0.7));
    r.dir = b.dir;
    this.layoutControls();
  }

  // Co-op (screens.js): a friend from the other device lands here and
  // climbs as Orange, or flies off again.
  friendJoins() {
    this.addPlayer2();
  }

  friendLeaves() {
    const r = this.runners[1];
    if (!r) return;
    if (this.driving(r)) this.getOut(r);
    if (this.cart.dropped === r) this.cart.dropped = null;
    r.model.dispose();
    this.runners.splice(1, 1);
    this.layoutControls();
  }

  drawHud() {
    const best = Math.max(...this.runners.map((r) => (this.crossing ? r.pos?.y ?? r.y : r.y)));
    this.altEl.textContent = `⛰️ ${Math.round(best * METERS)} m`;
    this.starEl.textContent = `⭐ ${this.collected}`;
    this.coinEl.textContent = `🪙 ${this.coins}  ${this.cart.held ? '🚙✓' : '🚙'}`;
    this.peakEl.textContent = `${this.P.theme.icon} Peak ${this.cur + 1}`;
    this.runners.forEach((r, i) => {
      const f = this.fuelEls[i];
      if (!f) return;
      f.fill.style.width = `${Math.round(r.fuel * 100)}%`;
      f.wrap.classList.toggle('empty', r.fuel < 0.05);
      if (r.jeepBtn) {
        const inJeep = this.driving(r);
        const label = inJeep ? '🚙 GET OUT' : '🚙 GET IN';
        if (r.jeepBtn.firstChild.textContent !== label) r.jeepBtn.firstChild.textContent = label;
        r.jeepBtn.classList.toggle('on', inJeep);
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
}

// ---------- Helpers ----------

// One mesh made of simple coloured parts (for thin instances: drawn many
// times at once). parts: [kind 'box'|'cyl'|'sph', options, x, y, colour].
function coloredMesh(scene, parts) {
  const meshes = parts.map(([kind, opt, x, y, color]) => {
    const o = { ...opt };
    const z = o.z || 0;
    delete o.z;
    const m = kind === 'box' ? BABYLON.MeshBuilder.CreateBox('p', o, scene)
      : kind === 'sph' ? BABYLON.MeshBuilder.CreateSphere('p', o, scene)
        : BABYLON.MeshBuilder.CreateCylinder('p', o, scene);
    m.position.set(x, y, z);
    const c = hex(color);
    const n = m.getTotalVertices();
    const cols = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) cols.set([c.r, c.g, c.b, 1], i * 4);
    m.setVerticesData(BABYLON.VertexBuffer.ColorKind, cols);
    return m;
  });
  const one = BABYLON.Mesh.MergeMeshes(meshes, true, true);
  const mat = new BABYLON.StandardMaterial('parts', scene);
  mat.specularColor = new BABYLON.Color3(0.05, 0.05, 0.05);
  one.material = mat;
  one.alwaysSelectAsActiveMesh = true; // (its copies are spread all over)
  return one;
}

function shadeHex(color, k) {
  return hex(color).scale(k).toHexString();
}

// Join lots of little pieces into one mesh per paint (much faster to draw).
function merge(meshes, parent) {
  const byMat = new Map();
  for (const m of meshes) {
    if (!byMat.has(m.material)) byMat.set(m.material, []);
    byMat.get(m.material).push(m);
  }
  for (const list of byMat.values()) {
    for (const m of list) m.computeWorldMatrix(true);
    const one = BABYLON.Mesh.MergeMeshes(list, true, true);
    if (one) one.parent = parent;
  }
}

// Which way a model (built facing +x) should turn to face along `v`.
function faceAlong(v) {
  return Math.atan2(-v.z, v.x);
}

// Rock: blotches of the peak's colour, lighter and darker (stretched over the mountain).
function rockTexture(scene, color, seed) {
  const t = new BABYLON.DynamicTexture('rock', { width: 256, height: 256 }, scene, true);
  const ctx = t.getContext();
  const base = hex(color);
  const shade = (k) => base.scale(k).toHexString();
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 256, 256);
  const rand = seeded(seed);
  const tones = [shade(0.9), shade(1.12), shade(0.82), shade(1.2), shade(0.74)];
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = tones[Math.floor(rand() * tones.length)];
    const x = rand() * 256;
    const y = rand() * 256;
    ctx.beginPath();
    ctx.ellipse(x, y, (12 + rand() * 30) / 2, (8 + rand() * 18) / 2, rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(30, 20, 10, 0.3)';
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

// The same "random" numbers every time (so the mountains are always the same).
function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// (for testing from the browser console)
export const ground = { groundAt, terrainH, roadAt, roadW, roadY, baseY, cr };
