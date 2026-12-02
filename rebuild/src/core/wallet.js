// The wallet (guardrail G14): one pile of stars for the whole game, kept in the save. Every place earns and spends
// through these two functions, so no place can keep its own copy (S44). Stars are never bought with real money.
// Ported from the old src/stars.js (its pile is imported by core/legacy.js).

export function earn(save, n) {
  if (!Number.isInteger(n) || n < 0) throw Error(`earn takes a whole number of stars, 0 or more (got ${n})`);
  save.wallet.stars += n;
  return save.wallet.stars;
}

// Spends n stars if there are enough. Returns true if it worked; nothing changes when it did not.
export function spend(save, n) {
  if (!Number.isInteger(n) || n < 0) throw Error(`spend takes a whole number of stars, 0 or more (got ${n})`);
  if (save.wallet.stars < n) return false;
  save.wallet.stars -= n;
  return true;
}

export const stars = save => save.wallet.stars;
