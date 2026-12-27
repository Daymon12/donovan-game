// Chicken planet's numbers (S211): the land (the yard, the stream, the thick forest with rocks in it). Change the
// land here, never in the code. Sizes are in ground units.

export const TUNING = Object.freeze({
  tile: 60, // (the land is squares this big: the yard is dirt squares, the forest one tree a square)
  yard: { cols: 17, rows: 15 }, // (the open dirt yard you start with, its middle at 0, 0: deep enough for the dock, S212)
  // The dock on the yard (S212): where the ship parks (its nose to the back, near the right side), where the jeep's and trailer's
  // own white squares stand, and where the ship is flying when he arrives (high over the yard's front). He brings his own ship (S217).
  dock: { ship: { x: 310, z: 150, turn: 0 }, jeep: { x: 530, z: -190, turn: 0 }, trailer: { x: 530, z: -320, turn: 0 }, arrive: { x: -200, z: -250 } },
  // (where those two squares stood when pens were smaller: one still there makes way for the pen, arrival.js)
  dockBefore: { jeep: { x: -40, z: -150 }, trailer: { x: 80, z: -300 } },
  dockId: 'chicken-planet-dock', // (the dock's name in the save, S217)
  stream: { gap: 30, width: 80, bank: 12, ripples: 14, flow: 0.04 }, // (down the yard's left side, flowing towards you)
  // How many squares of forest stand round the yard each way,
  // and how many of those you can walk into (none: the forest is thick; edge: squares past the last tree that are still land).
  forest: { left: 7, right: 98, back: 6, front: 16 },
  // Round the yard (S373): this many squares of dark brown dirt, then this many of open grass, before the trees start.
  rings: { brown: 2, grass: 2 }, // (right: far enough past the zombie area for trees on its far side)
  // The valley (S372, valley.js): an open meadow this deep in front of the forest; cliffs this thick and high on the left, back and
  // right; a trail this wide along the foot of the left and back cliffs, starting this far into the meadow and rising to the cliff
  // top at the summit (a flat dirt top this wide, its middle at x on the back cliff). The cliffs' rock, its bands, the grass on top.
  valley: { meadow: 2400, cliff: 520, high: 480, trail: 90, startIn: 300, summit: { x: 5200, w: 840 }, pines: 160, meadowRocks: 40,
    look: { rock: '#6f7378', band: '#9a6a45', top: '#6fae48', ledge: '#7b7f86', trail: '#d9a35a' } },
  // keepOff: how far the jeep keeps off a tree's branches (S337); the woods are solid square by square (woods.js, S338).
  // (closed: how many of the 8 squares round an empty one wooded make it woods too, S338)
  trees: { bare: 0.07, rock: 0.07, size: 95, grow: 55, nudge: 20, tall: 400, keepOff: 6, closed: 5 },
  rocks: { size: 14, solid: 11 },
  look: { sky: '#bfe3f5', grass: '#7cb850', dirt: '#c9a46b', water: '#3b8fd4', ripple: '#d8f1ff', bank: '#7a6a52', trunk: '#6b4a2b',
    rock: '#8d939c', greens: ['#3f7d3a', '#2f6a35', '#4f9045', '#26592e', '#5a9440', '#3a7a55'] },
  // The zombie area (S283): a clearing cut out of the forest, as big as the yard, this many feet from the yard's middle to its own,
  // off to the right, out of view (feet by the player's height, about 5.5 ft, kit/person.js).
  clearing: { feet: 500, cols: 17, rows: 15, playerFeet: 5.5 },
  // The strip (S333): this many squares wide, cleared of trees from the yard's right edge to the zombie area. On it one log lies
  // across (this far along, this thick and long) with a ramp on its yard side: drive up it fast and the jeep jumps the log (up,
  // pulled down by gravity, a full jump at the jeep's top speed); anywhere else the log stops it, and the jeep can drive round it.
  strip: { squares: 5 }, log: { along: 1500, d: 46, long: 170 }, ramp: { long: 145, width: 110 }, jump: { up: 430, gravity: 1400, full: 300, min: 60 },
  logLook: { bark: '#6e4a2a', wood: '#d9b27a', ramp: '#c99a5e' },
  // The chickens' life in a pen (S316-S318), how fast a chicken
  // gets hungry and thirsty and (grown and fed) ready to lay, a share a second; hungry or thirsty past `wants` it goes to the trough
  // or pail, past `sad` it lays no eggs; ready past `lay` it sits down in the nest; an egg hatches after eggMs and a chick grows up in
  // growMs; a full trough or pail lasts `sips` meals or drinks; the nest holds `eggs` at once and a pen holds `perPen` chickens. How
  // long each thing takes, and how long a chicken stands about between walks.
  life: { hunger: 0.014, thirst: 0.017, eggy: 0.025, wants: 0.6, sad: 0.9, lay: 0.8, eggMs: 15000, growMs: 60000, sips: 12, eggs: 3,
    perPen: 15, ms: { food: 2600, water: 2000, nest: 3600, born: 2600, tend: 2200 }, rest: [400, 2500], reach: 22,
    // School (S321, the old SCHOOL_MS): how long a chicken studies. Fences (S322, fenced.js): how often the fenced ground is worked out
    // again, how many squares it may hold before it counts as open, and how far a chicken runs off out of an open gate.
    schoolMs: 10000, groundMs: 1000, fenced: 600, runOff: 500, runPace: 0.17, walkPace: 0.022, trotPace: 0.055, stroll: 90 },
  // The fields (S313, S314, fields.js): each stage of a crop's colour and height (sown, young and tall green, ripe gold), how far from
  // a square he stands to cut it, and how often the growing green is drawn again.
  fields: { look: { sown: '#7a5a34', young: '#7ccf4e', tall: '#4fa33a', ripe: '#e3c159' }, tall: { sown: 2, young: 8, tall: 18, ripe: 26 },
    reach: 30, redrawMs: 1000 },
  // Jobs (S323, S324, jobs.js): the two job spots in front of the barn's door (how far apart, how far out, their size and the hatted
  // chicken's on them), below what share of full a farmer fills its pen's trough or pail, and how far past the stream it fetches water.
  jobs: { gap: 60, out: 40, pad: 46, model: 1.3, low: 0.5, bank: 6 },
  // The farm's buildings (S309-S325, kit/site/placed.js): the barn opens onto its seed bags (S312).
  placed: { barn: { seeds: true }, pen: {}, school: {}, military: {} },
  // What stands there from the start, since nothing is built on the planet itself (building is the big ship's board's, S617): each
  // kind's spot and turn on the yard, and a storage's.
  // (flat tan on the map's yard, clear of the ship, the parking places and the trees: tests/mode-farm-barn.tests.mjs)
  stands: { barn: { x: -235, z: 150, turn: 0 }, pen: { x: 5, z: -80, turn: 0 }, school: { x: -220, z: -190, turn: 0 },
    military: { x: -90, z: -330, turn: 0 }, storage: { x: 90, z: 250, turn: 0 } },
});
