// Starter shuttle dimensions, in hull model units unless otherwise noted.
export const SHUTTLE_CELL = 88;
export const BAY_WIDTH = 36;
export const BAY_DEPTH = 102;
export const POD_EDGE = 45;
export const CRATE_SIZE = 34;
// A crate is the same size everywhere as it is in his arms (S203).
export const CARGO_SCALE = 0.7;
export const SIDE_CARGO = Object.freeze({ inner: BAY_WIDTH / 2, outer: POD_EDGE - 2, back: -BAY_DEPTH + 3, front: -43 });
// The starter ship holds six boxes (S204): three circles on each side, stacked two wide and three high at the back of the hold.
export const CRATES_PER_SIDE = 3;
export const STACK_WIDE = 2;
