// The station's numbers: where each room sits on the floor (ground units, the player is about 60 tall), how the slot
// row sits in front of the ship, and how the pen's chickens wander. Change the layout here, never in the code.

export const TUNING = Object.freeze({
  // The room, and its walls: the back and side walls stand tall so it feels like looking into a room of the station; the
  // front is a low lip so you can see in (S113). Pinch zooms out to the farthest distance to see the whole room.
  room: { width: 1500, depth: 1100, wall: 70, tall: 420 },
  camera: { distance: 900, farthest: 1900 },
  start: { x: 0, z: -120 },
  // (nose: how far in front of the ship's middle he stands to climb in at its front, S129)
  // (cell: a grid square of the ship, 88 so a jeep fits inside its cargo bay, S137)
  ship: { x: 520, z: 220, y: 30, cell: 88, nose: 190 },
  // The ship's slots (S132): pads in an arc round its back (r from its middle, gap apart along the arc, one grid square each), where
  // the cargo bin opens; stand: how far beyond a pad he stands to use it.
  // (ramp: how far the cargo ramp reaches behind the tail; the arc starts beyond it so the ramp never clips a pad; fit: how big
  // a crate or hen is on a pad, so it sits inside the circle)
  slots: { r: 110, gap: 50, pad: 44, stand: 50, ramp: 80, fit: 0.75 },
  // The second story (S125): a metal platform deck along the back wall, higher than the jetpack reaches from the floor, with a
  // railing round it and a gap at each of its two ladders (ladders at +-ladder x, climbing the deck's front face).
  deck: { z: 465, w: 660, d: 150, y: 260, rail: 40, ladder: 250, entry: 44, leg: 10 },
  pen: { x: -440, z: 160, width: 380, depth: 300 },
  // Floor spots (the station's slots, S52): a grid of pads.
  // Beside the ship, so the carry from a slot to a spot is all in one view (S94).
  spots: { x: 60, z: -70, cols: 4, gap: 60, pad: 44, stand: 50, crateR: 20, fit: 0.75 },
  changing: { x: -20, z: 420 },
  // The jeep (S139): how big a solid it is, how far from it he climbs out, how fast it drives into and out of the ship, and its
  // parking square behind the ship (how wide and long, how far past the circles, how near it snaps to it when moved with the force).
  jeep: { solid: 48, exit: 70, speed: 130, spotW: 74, spotD: 124, spotGap: 90, snap: 130 },
  // The co-op dock: where it sits, how wide, and its turn (radians) so the gate faces into the room.
  dock: { x: -430, z: -300, size: 260, turn: -Math.PI / 2, gate: { near: 150, speed: 2.5 } }, // (gate: opens within near, opens per second)
  // What stops the player (S104): fences are low (he can jet over), the booth and walls are not. Gaps are the open fronts.
  solid: { fence: 12, fenceH: 34, crateH: 34, ship: { r: 110, h: 110 }, rail: 8, boothH: 110, penGap: 100, margin: 30 },
  // What he carries: out in front of his chest (height and distance from his middle) at this size.
  hands: { y: 18, z: 28, scale: 0.7 },
  // The placement grid (S130): how wide its squares are.
  grid: { size: 50 },
  stars: 70,
  // Shake: a move that cannot happen shakes the thing that refused it, this far and this fast.
  feel: { shake: 0.12, shakeMs: 400 },
  // What the station adds to the kit's force (S111): how near a spot a crate snaps, how near the ship counts as over it,
  // and how big a floating thing looks. (How it floats and follows is the kit's: kit/controls/force.js.)
  force: { snap: 38, shipReach: 50, scale: 0.9, lift: 55, follow: 0.012, drag: 14 },
  hen: { speed: 0.05, restMs: 2500, reach: 4 },
});
