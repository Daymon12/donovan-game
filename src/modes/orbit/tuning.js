// The orbit view's numbers. One unit is one metre here; the ship's middle is 0, and the planet's middle and size come in its file.
// The ship is drawn bigger than in the owner's file (S540, S541): as big as his figure of the player there says (its height: 1175 now),
// which tools/blender/export-orbit.py reads and writes into the ship's file; a test fails when that and this differ. The owner then
// made the ship itself 1.555 times bigger in the file (S542). The numbers here are written as the file was at first, times BIG.
export const BIG = 1.65 / 1.175 * (19984 / 12849);
const m = v => Math.round(v * BIG * 1000) / 1000;

export const TUNING = Object.freeze({
  // The view: where it looks from (as the owner's camera in Blender), and how near and far a pinch may go.
  // It looks at the player (chest: how high on him) from near by, and at target, the ship with its grid, from whole and farther.
  // On foot the site's own camera follows him from there (S592), at distance, between near and far.
  // chase: where it looks from while he flies the ship: behind it (S543). fits: the grid it shows whole from there, and how much
  // farther back each square more, across or deep, takes it. (farther than far would show past the belt of the planet in the file)
  view: { alpha: -2.056, beta: 1.12, distance: 20, near: 6.2, far: 50, target: [m(-0.6), 0, m(-5)], whole: 58, chest: 0.9, fov: 0.895,
    chase: { alpha: Math.PI, beta: 1.2 }, ease: 0.01, fits: { across: 14, deep: 8, wide: m(1.1), long: m(2.4) }, sees: 2000 },
  // (ms for one time round the planet: at the ship's top speed, and adrift, with its engines at rest: only just seen to move)
  lap: 200000, drift: 5000000,
  // Flying it (kit/world-flight.js): turn, how fast it swings round at most (radians a ms); fullTurn, how far the stick from straight ahead
  // swings it fastest; least, how much a gentle push still turns it; and how long it takes to speed up, slow down and start turning.
  flight: { turn: 0.00035, fullTurn: 1.2, least: 0.5, speedUpMs: 2600, slowMs: 3200, swingMs: 900 },
  start: 0.02, // (where round it he arrives, in radians: over the beams)
  // On board (aboard.js), in metres: tall, the player (S536, S540); start, where he stands at first and is put back when he falls; drop, how far he
  // falls first; reach, how high the things on the floors stop him; ladder, how near it he is on it; nubs, nub, front: where across
  // the projector's nubs are, how wide, and where the lower floor ends; behind, seat: where he stands to sit in the captain's chair,
  // and how high its seat is; back, how fast he is drawn back in over the board
  // (metres a second); sinks, how far under it he may be and still just land on it; from farther under he falls on it from over it.
  aboard: { behind: m(0.35), seat: m(0.3), tall: 1.65, start: [m(-2), m(-0.8), m(-1.9)], drop: 12, reach: 1.7, ladder: m(0.3),
    nubs: [m(-5.15), m(6.45)], nub: m(0.45), front: m(-2.6), climb: 1, back: 60, sinks: 1.5, over: 9 }, // (climb: S590)
  clouds: 1.04, // (how much faster than the land the clouds go by)
  air: 14, // (how high the planet's blue air reaches)
  stars: 520, starsAway: 1300,
  // The projector: how long it takes to open, how long after arriving it does, and which stretch of that each part moves in;
  // rise: how long what is shown takes to grow out of the floor;
  // (wide: the line of light to both sides, line: how deep it is, a share of the whole; deep: the grid spreading away)
  projector: { ms: 3600, first: 900, rise: 1500, nubs: [0, 0.35], wide: [0.36, 0.62], deep: [0.58, 1], line: 0.006 },
  // The pod (pod.js, the site's units): how near its middle a capsule let go is caught, how high over its foot one floats (its own foot
  // and bob come on top), how far above that it starts, how long it takes down (ms) and to switch on, and how bright it is waiting, with a
  // capsule held over it, and how much brighter it flashes; seams: the least light of the capsule's on it; solid: how far round it stops him (metres);
  // aside: how far from where he starts a thing found out in space is put.
  pod: { catches: 60, sits: 1, lift: 50, dropMs: 320, onMs: 900, idle: 0.35, near: 0.75, flash: 0.9, seams: 0.7, ease: 0.008, solid: 0.62,
    aside: 60 },
  // What stands on the board (garage.js): how long it takes to grow out of it and to shrink away (ms), and how far round each vehicle's
  // middle the board has to reach.
  garage: { riseMs: 700, goneMs: 350, round: 85 },
  // The grid (grid.js): its colours (red, green, blue, how solid), how thick it and its lines are, and the fewest squares across and
  // deep; pad, hand: the colours of the corner to drag it by (locked, lockedPad: while it is locked); swell (ms): how quickly the hand grows under the finger.
  grid: { fill: [0.15, 0.58, 0.93, 0.16], line: [0.54, 0.96, 1, 0.5], pad: [0.35, 0.85, 1, 0.55], hand: [1, 1, 1, 0.95],
    locked: [1, 0.25, 0.2, 0.95], lockedPad: [0.9, 0.2, 0.2, 0.5], // (S593)
    hologram: [0.72, 0.3, 1, 0.95], hologramPad: [0.6, 0.25, 0.95, 0.5], thick: 0.042,
    thin: 0.008, rim: 0.024, least: [6, 4], swell: 160 },
  // The land on the projector: ease, how quickly it follows the fingers; hold (ms): a pinch that began on it stays its own this long
  // between moves; faint: how much fainter the mountains get as it grows (a power of its size); every: how fine its cut sides are.
  sites: { Farmstead: { place: 'farm', name: 'Chicken Planet', color: '#77bd53' } }, // (the places with a white light: one at the start, S578)
  shuttle: { parked: -Math.PI / 2, aside: 0.5, near: 0.6, reach: 3, pad: 4.5, liftMs: 2200, up: 6, nose: Math.PI / 2, light: 0.1, chase: 16,
    dock: 14, dockMs: 2600, // (S580: the small ship)
    // How big it is drawn (S606): 7.72 m across its nacelles, a little under the 7.84 m it is designed at in the owner's file (its hold
    // made for the full-size UTV), so that with its back door down (its ramp then reaching `ramp` past its back) it still lies on the
    // helipad's top (padTop: from the pad's middle along the ship, nose to back, in metres); at: how far its middle sits from the pad's.
    designed: { wide: 7.72, ramp: 2.3 }, padTop: { front: -5.86, back: 7.47 }, at: -0.3 },
  hologram: { see: 0.55, room: 3 }, // (how see-through he is down on the land, S545; how far he walks from the middle before it slides, S570)
  land: { ease: 0.014, hold: 300, faint: 0.6, every: 0.1, earth: '#54391f' },
  // (their glow breathes, a slow swell and a small quick one; at rest it is this bright, flown hard, all of it)
  engines: { slow: 2600, fast: 900, deep: 0.1, flicker: 0.04, rest: 0.85 },
  site: { minX: -563, maxX: 563, minZ: -225, maxZ: 210 }, // (the ship's floors, in the site's units: where its layout may put things, S592)
  // Where the vehicles are parked aboard (S610): in the right lower room, the UTV and the hover bike where the owner's own stood there,
  // the UTV nose out (the site's units).
  parking: { 'station-jeep-parking': { x: 310, z: -120, turn: Math.PI }, 'station-cruiser-parking': { x: 422, z: -105, turn: 0 } },
  unparked: ['tractor', 'trailer'], // (they have no place of their own aboard: the garage capsule is it, S705)
  // The doors (door.js): where each one's foot is (metres), which way it is turned, and where it goes. Chicken planet's is on the end
  // wall of the right lower room (S617); the update door (S326) stands at the back of the left one, facing the camera.
  doors: [
    { at: { x: 14.45, y: -2.8, z: 2 }, turn: Math.PI / 2, level: 'farm', color: '#3f8f3a', mark: '🐔' },
    { at: { x: 1.9, y: -2.8, z: 4.65 }, turn: 0, level: 'update', color: '#2f6fe0', mark: '\u{1F504}' },
    { at: { x: -1.6, y: -2.8, z: 4.65 }, turn: 0, level: 'station', color: '#0e7f95', mark: '\u{1F6F0}\uFE0F' }, // (a first look at the new station)
  ],
  // The bunk bed on the bridge (S617), where he changes his look: its box as the model has it, and where he stands by it (metres).
  bed: { x: [4.2, 5.62], y: [4.05, 5.85], z: [-0.63, 1.3], stand: { x: 4.9, y: 4.1, z: -1.15 } },
  perFrame: 4, // (parts made each frame while it loads, so it never freezes)
});
