// The Force's measure (S249, S247): a bar, full at 1, that runs down while the Force holds something up, still or moving, and fills
// again on its own when it holds nothing. What it costs depends on the thing's weight (RULES.forceWeights, for the ship, a building, a
// storage, painting with the shovel or laying fences, anything small; or a number, a bundle's own, in buildings); empty, the Force
// lets go. Not stamina: the Force's own measure. His level scales it (S264, RULES.forceLevels): at the top level it costs nothing.
import { RULES } from './rules.js';

export const FULL = 1;
export const WEIGHTS = Object.keys(RULES.forceWeights);

// His Force level (S264): the save's, or where every player starts.
export const forceLevelOf = save => save?.forceLevel ?? RULES.forceLevel;
const weighs = weight => (typeof weight === 'number' ? weight : RULES.forceWeights[weight] ?? RULES.forceWeights.small);

// How much of a full bar holding a thing of this weight for dtMs uses up at level (an unknown weight counts as small).
export const forceCost = (weight, dtMs, level = 1) =>
  dtMs * weighs(weight) * (RULES.forceLevels[level] ?? 1) / (RULES.forceSeconds * 1000);

// The bar after holding a thing of this weight for dtMs at level, never below empty.
export const drainForce = (bar, weight, dtMs, level = 1) => {
  const left = bar - forceCost(weight, dtMs, level);
  return left > 1e-9 ? left : 0; // (a hair above empty is empty)
};

// The bar after dtMs holding nothing, never past full: RULES.forceRefillSlower times slower than a building runs it down.
export const refillForce = (bar, dtMs) => Math.min(FULL, bar + dtMs / (RULES.forceSeconds * 1000 * RULES.forceRefillSlower));
