// The station's numbers: where each room sits on the floor (ground units, the player is about 60 tall), how the slot
// row sits in front of the ship, and how the pen's chickens wander. Change the layout here, never in the code.

export const TUNING = Object.freeze({
  room: { width: 1500, depth: 1100, wall: 70 },
  start: { x: 0, z: -120 },
  ship: { x: 380, z: 220, y: 30, cell: 40 },
  // The ship's slots: a row of pads in front of it, always in view.
  // Where to go next lights up, steady, while you carry something: this colour at this strength (0 to 1, S109).
  glow: { color: '#7fe3ff', strength: 0.5 },
  slots: { z: -150, gap: 70, pad: 56, stand: 50 },
  pen: { x: -440, z: 230, width: 380, depth: 300 },
  // Floor spots (the station's slots, S52): a grid of pads.
  // Beside the ship, so the carry from a slot to a spot is all in one view (S94).
  spots: { x: 130, z: -40, cols: 4, gap: 100, pad: 70, stand: 58, crateR: 30 },
  changing: { x: -20, z: 420 },
  // The co-op dock: where it sits, how wide, and its turn (radians) so the gate faces into the room.
  dock: { x: -430, z: -300, size: 260, turn: -Math.PI / 2, gate: { near: 150, speed: 2.5 } }, // (gate: opens within near, opens per second)
  // What stops the player (S104): fences are low (he can jet over), the booth and walls are not. Gaps are the open fronts.
  solid: { fence: 12, fenceH: 34, crateH: 34, ship: { r: 55, h: 70 }, boothH: 110, penGap: 100, margin: 30 },
  // What he carries: out in front of his chest (height and distance from his middle) at this size.
  hands: { y: 18, z: 28, scale: 0.7 },
  stars: 70,
  // Wiggle (held slot, ready to throw away) and shake (a move that cannot happen): how far and how fast.
  feel: { wiggle: 0.18, wiggleMs: 260, shake: 0.12, shakeMs: 400 },
  hen: { speed: 0.05, restMs: 2500, reach: 4 },
});
