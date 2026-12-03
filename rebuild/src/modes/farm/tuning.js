// Chicken planet's numbers (S211): the land, ported from the old src/chickenfarm.js (TILE, the yard, the stream, the thick forest
// with rocks in it, tileRandom). Change the land here, never in the code. Sizes are the old farm's, in ground units.
export const TUNING = Object.freeze({
  tile: 60, // (the land is squares this big: the yard is dirt squares, the forest one tree a square)
  yard: { cols: 17, rows: 15 }, // (the open dirt yard you start with, its middle at 0, 0: deep enough for the dock, S212)
  // The dock on the yard (S212): where the ship parks (its nose to the back, near the right side), where the jeep's and trailer's
  // own white squares stand, and where the ship is flying when he arrives (high over the yard's front). He brings his own ship (S217).
  dock: { ship: { x: 310, z: 150, turn: 0 }, jeep: { x: -40, z: -150, turn: 0 }, trailer: { x: 80, z: -300, turn: 0 }, arrive: { x: -200, z: -250 } },
  dockId: 'chicken-planet-dock', // (the dock's name in the save, S217)
  // Its floor spots, where crates are stored and stay (S217): where the first one is, left of the ship on the yard.
  spots: { x: -330, z: 160 },
  stream: { gap: 30, width: 80, bank: 12, ripples: 14, flow: 0.04 }, // (down the yard's left side, flowing towards you)
  // How many squares of forest stand round the yard each way (the old farm's land went on past the right and below the screen),
  // and how many of those you can walk into (none: the forest is thick; edge: squares past the last tree that are still land).
  forest: { left: 7, right: 22, back: 6, front: 16 },
  trees: { bare: 0.07, rock: 0.07, size: 95, grow: 55, nudge: 20, solid: 24, tall: 400 },
  rocks: { size: 14, solid: 11 },
  look: { sky: '#bfe3f5', grass: '#7cb850', dirt: '#c9a46b', water: '#3b8fd4', ripple: '#d8f1ff', bank: '#7a6a52', trunk: '#6b4a2b',
    rock: '#8d939c', greens: ['#3f7d3a', '#2f6a35', '#4f9045', '#26592e', '#5a9440', '#3a7a55'] },
  // (Depth bias for the flat things lying just above the grass, the dirt and the stream: a unit apart, the depth buffer can't
  // tell which is in front from far off, so they flickered. Negative is drawn over.)
  overGrass: -2,
});
