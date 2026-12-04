// The Force's measure (S249, S247): a bar, full at 1, that runs down while the Force holds something up, still or moving, and fills
// again on its own when it holds nothing. What it costs depends on the thing's weight (RULES.forceWeights, for the ship, a building, a
// storage, painting with the shovel or laying fences, anything small); empty, the Force lets go. Not stamina: the Force's own measure.
import { RULES } from './rules.js';

export const FULL = 1;
export const WEIGHTS = Object.keys(RULES.forceWeights);

// How much of a full bar holding a thing of this weight for dtMs uses up (an unknown weight counts as small).
export const forceCost = (weight, dtMs) =>
  dtMs * (RULES.forceWeights[weight] ?? RULES.forceWeights.small) / (RULES.forceSeconds * 1000);

// The bar after holding a thing of this weight for dtMs, never below empty.
export const drainForce = (bar, weight, dtMs) => {
  const left = bar - forceCost(weight, dtMs);
  return left > 1e-9 ? left : 0; // (a hair above empty is empty)
};

// The bar after dtMs holding nothing, never past full: RULES.forceRefillSlower times slower than a building runs it down.
export const refillForce = (bar, dtMs) => Math.min(FULL, bar + dtMs / (RULES.forceSeconds * 1000 * RULES.forceRefillSlower));
