// The station's numbers: where each room sits on the floor (ground units, the player is about 60 tall), how the slot
// row sits in front of the ship, and how the pen's chickens wander. Change the layout here, never in the code.

export const TUNING = Object.freeze({
  room: { width: 1500, depth: 1100, wall: 70 },
  start: { x: 0, z: -120 },
  ship: { x: 380, z: 220, y: 30, cell: 40 },
  // The ship's slots: a row of pads in front of it, shown while the ship is open.
  slots: { z: -150, gap: 70, pad: 56 },
  pen: { x: -440, z: 230, width: 380, depth: 300 },
  // Floor spots (the station's slots, S52): a grid of pads.
  spots: { x: -520, z: -330, cols: 4, gap: 100, pad: 70 },
  changing: { x: -20, z: 420 },
  dock: { x: 430, z: -330, size: 260 },
  stars: 70,
  hen: { speed: 0.05, restMs: 2500, reach: 4 },
});
