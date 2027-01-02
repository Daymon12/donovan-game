// The new station's numbers, in metres (its file: assets/station/station.bin, made by tools/blender/export-station.py).
export const TUNING = Object.freeze({
  tall: 1.65, // (the player: what makes its size real)
  drop: 12, // (how far under the lowest floor a fall would end)
  // Where it hangs over the planet: how far the planet is moved from where the big ship has it.
  planet: { x: 0, y: -12, z: 0 },
  stars: 520, starsAway: 1300,
  // Flying it (kit/world-flight.js), the numbers the old big ship's (orbit/tuning.js; a test fails when they differ).
  flight: { turn: 0.00035, fullTurn: 1.2, least: 0.5, speedUpMs: 2600, slowMs: 3200, swingMs: 900 },
  lap: 200000, drift: 5000000, start: 0.02, clouds: 1.04,
  // The cockpit (metres): where he is in it, how long till he sits (ms), the chair and how high its cushion is, how far over it his hips
  // are, how his legs and arms go there (turns), how long he takes to get into it, and where he stands outside its door when he gets out.
  // The view from behind: where from, how far back, what it looks at, and how long it takes.
  // (near: how close to the chair he comes before he sits down, comeMs: how long he may take; dash: where a tap is on it, from low over the
  // floor, and the sign over it)
  cockpit: { near: 2.05, comeMs: 4000, dash: { x: [-29.3, -26.5], z: 1.5, low: 0.4, sign: [-28.2, 15.75, 0], wide: 0.34, slow: 2200, color: '#7fe9ff' },
    chair: { x: -27.3, y: 14.36, z: 0 }, hips: 0.29, legs: -1.3, arms: -1, sitMs: 320, out: { x: -26.2, z: 4.9 },
    view: { alpha: 0, beta: 1.2, back: 74, at: [-1, 5, 0], ms: 1100 } },
  // The small ship (metres; ramp, stairs and hold from its helipad's middle): the ramp's foot where he gets in and out, the top of the
  // stairs there on the way, how near he has to come, where in its hold he is taken as got in and how long after (ms); how far round its
  // middle a tap is its own; how high it lifts and how long that takes; how near it parks by itself, and how long that and the shield take.
  small: { ramp: [-8.3, 0], stairs: [-11.2, 0], reach: 1.6, hold: { x: [-4.3, -0.5], z: 1.5 }, waitMs: 120, pad: 7.5, up: 6, liftMs: 2200,
    dock: 14, dockMs: 2600, shieldMs: 900,
    view: { alpha: Math.PI, beta: 1.2, back: 19, up: 2, ms: 1400 }, over: { alpha: -Math.PI / 2, beta: 0.02, back: 5.4, ms: 700 } },
  // The cabin's camera (metres): where it is and what it looks at, how wide it sees, the room it shows, and how far out of that he is out.
  // aside, under: how far from straight ahead he may be to a side and below (radians) before it turns after him, and how softly it does (ms).
  cabin: { eye: [-24.5, 16.5, 0], at: [-27.6, 14.5, 0], fov: 1.35, near: 0.05, aside: 0.5, under: 0.35, turnMs: 250,
    x: [-29.6, -24.3], z: [-2.7, 2.7], more: 0.3 },
  // The engine: how long it takes to form, first its light and then what is solid, and how bright its light is at rest.
  engine: { ms: 1500, light: 0.45, solid: 0.3, rest: 0.6, slow: 2600, deep: 0.08 },
  perFrame: 4, // (parts made each frame while it loads)
  // The beam pads: how near the middle he is on one, how far off it he has to step before it takes him again, and how long it waits (ms).
  // Come to the other deck he forms (ms, and the light's size), starts walking when this much of it is done, and walks this far out of the
  // tower's door; less, but at least that, where something stands in the way. same: how far the thumb may slide and still be the push from before.
  beam: { on: 0.8, off: 1.3, waitMs: 150, form: { ms: 380, wide: 1, high: 1.9 }, starts: 0.55, out: 3.8, least: 1.6, step: 0.2, same: 0.8 },
  // How high what stands on a deck stops him when he is up in build mode; how high the rooms under a roof are, and the bottom deck's air;
  // how far off a clear spot is looked for when he comes down where there is none, and how fast he is brought there (metres a second).
  stands: 3, room: 2.5, low: 5, far: 24, back: 60,
  roofs: [{ x: [-29.6, -22.7], z: [-3.7, 3.7] }, { x: [-24.1, -15.3], z: [-3.1, 3.1] }], // (the cabin, and the tower over the deck)
  // A top board: how many there are to choose from, how many squares each way, how wide its border is, how much of its light a spot with no
  // board on it has, and how long that takes to change (ms).
  board: { count: 6, cells: 17, rim: 0.34, blank: 0.3, ms: 450 },
  // The line between two boards: how thick, high and see-through its wall of light is, how near it he gets (solid), and how long it takes to
  // open (ms).
  line: { thick: 0.12, tall: 1.15, solid: 0.3, seen: 0.45, ms: 700, color: '#58e6f2' },
  // Its button on the deck (where the owner's model has it): how high, and the ring round it: teal shut, amber open.
  button: { x: -8.01, left: 5.47, right: -5.47, y: 1.0, wide: 1.25, ring: 0.06, touch: 1.7, high: 0.5, ms: 350, shut: '#58e6f2', open: '#ffc14d' },
  // The pause button beside it (metres): where, how wide and high it is, how high it lies, its ring and what a finger finds; how long it and
  // the ice take (ms), how bright it is with no board out there; the ice on a stopped board: how deep, how much seen.
  pause: { x: -5.9, left: 5.47, right: -5.47, y: 0.88, wide: 0.95, high: 0.09, ring: 0.06, touch: 1.5, ms: 350, rest: 0.35,
    base: '#dfe6ea', ink: '#123247', on: '#58e6f2', off: '#ffc14d', ice: '#a9dcff', deep: 0.42, seen: 0.42 },
  // What stands on the first board at first, from its middle (the site's units, as all buildings).
  stood: { pen: { x: -165, z: -130, turn: 0 }, barn: { x: 190, z: 270, turn: 0 }, storage: { x: 110, z: -60, turn: 0 },
    logs: [{ x: 90, z: 130 }, { x: 150, z: 130 }, { x: 210, z: 130 }, { x: 270, z: 130 }] },
  // (no vehicle has a place up here: the garage is the bottom deck)
  unparked: ['jeep', 'trailer', 'tractor', 'cruiser'],
  // The beam between the decks: how long the small ship and its orb take to form (ms), the light they form in (how wide and high), and the
  // middle of the top helipad's floor.
  form: { ms: 650, ship: { wide: 8.5, high: 9 }, orb: { wide: 0.16, high: 0.5 }, vehicle: { wide: 3.4, high: 4 }, color: '#58e6f2', seen: 0.5 },
  helipad: [24.62, 12.72, 0],
  // While the view is in the small ship or close to it (half its length, width and how high, in metres) it is see-through, this much there,
  // and a tap goes through it.
  clear: { x: 6.6, z: 5.2, y: 5.6, seen: 0.14, ms: 180 },
  // The garage: where each vehicle stands on the bottom deck (and which way its nose points), where the one in the small ship stands while
  // that is on the top helipad.
  garage: { spots: { jeep: { x: 2, z: 11.5, turn: 2.6 }, cruiser: { x: 8, z: 11.5, turn: 2.6 }, tractor: { x: 2, z: -11.5, turn: 0.55 },
    trailer: { x: 8, z: -11.5, turn: 0.55 } }, hold: { x: 22.1, y: 13.78, z: 0, turn: Math.PI / 2 },
    // Driving in and out of the small ship (metres, from its middle; its ramp is behind it): where in the hold it stands, how far out it
    // backs, from where to where a driven one goes in by itself, how far aside and how crooked (radians) it may be; and how fast that goes.
    ramp: { hold: -2.52, out: -14.2, near: [-12.6, -9.2], aside: 1.5, straight: 0.5, speed: 4.5 },
    back: { x: [-8.9, -0.3], z: 1.75, high: 3.2 }, // (the ramp and the hold: a finger there is on the vehicle in it)
    apart: 3, // (how near another may be to a place on the bottom deck, to take that)
    ends: 1.6, climb: 3 }, // (from a vehicle's middle to where its ends stand on stairs, and how fast it goes up and down them: metres, a second)
  // The big screens: how fine they are drawn, and how far before the model's own screen they are (metres).
  screen: { wide: 1152, high: 768, off: 0.03, look: { back: '#06263b', tile: '#0c4160', bright: '#2b8fb5', deck: '#47658c', edge: '#2aa9cf',
    on: '#ffc14d', ink: '#eafcff' },
    land: { green: '#58b234', brown: '#6b4526', tan: '#d2a765' }, everyMs: 250,
    boards: ['#ff6b5e', '#ffc14d', '#8fd14f', '#4fd1c5', '#6aa8ff', '#c58bff'] },
  // The top deck's edge: how wide a slit to a board he steps over (squares), how much lower that is at least, and how far down he rolls off it (metres).
  slit: 3, edge: 0.4, rollDrop: 1.2,
  // The view going up to a big screen: how near the spot right before its console he has to come (step, metres: the one number for how
  // easily it starts), how much farther he is away again; how straight he has to face it (1: just so); how steeply it looks;
  // the edge left round the screen (metres); its pace (ms for
  // all of the way); and the window's size where there is none.
  zoom: { step: 0.5, slack: 0.25, faces: 0.7, beta: 1.33, rim: 0.6, ms: 900, view: [1000, 750] },
  // The boards filmed from straight above for that screen: from how high and how far under their floor (metres), nothing wider than this; how
  // often one is filmed while he is at the screen, and the one shown large; their pictures' size (pixels), and the size and
  // quality of the one kept of a board put away; how smooth their edges are; and how long after a change a second one is taken, for what loads.
  overhead: { high: 12, under: 1.5, most: 80, everyMs: 300, largeMs: 80, size: 320, large: 1280, kept: 256, quality: 0.7,
    samples: 4, settleMs: 2500 },
  // The catalog: its picture's squares (pixels) and how many in a row, and how many chickens the boards can have at most.
  catalog: { cell: 192, across: 5, hens: 50 },
  // His favourites: how many circles (two rows), the middle of them on the deck and how far apart (metres), how wide each is, how much of it its
  // model fills and which way that looks; how near a finger has to be (of its width); how bright each is; and the flash when all are full.
  // most: how many he can hold at once.
  favorites: { count: 8, most: 5, x: -1, z: 2.1, apart: 3.5, wide: 1.9, ring: 0.09, fills: 0.72, turn: 0.5, reach: 1.25, color: '#58e6f2', lit: '#ffc14d',
    seen: { empty: 0.12, full: 0.22, lit: 0.5 }, blinkMs: 160, blinks: 3 },
  // A model dragged by a finger: how high over the deck (units), how far off in the empty air (metres), and how far a swipe is (pixels).
  placing: { lift: 14, far: 9, swipe: 40 },
  // The bin in build mode: how wide (units), its colours, and how near where it stood a thing is found again (units).
  bin: { wide: 62, red: '#e5483d', pale: '#eef3f6', near: 8 },
  // The view: the site's own camera's, from where and how near and far: the big ship's (orbit/tuning.js; a test fails when the two differ).
  view: { alpha: -2.056, beta: 1.12, distance: 20, near: 6.2, far: 50, fov: 0.895, sees: 2000 },
});
