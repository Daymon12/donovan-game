// What the player's scanner knows (S446): the Force lifts only kinds of thing that have been scanned. Scanning one of a kind teaches
// the whole kind (the owner's answer, 2026-12-13). A new save knows RULES.knownAtFirst (crates, so the ship's cargo slots and
// loose crates move, and the pen); some kinds can never be scanned (RULES.unscannable, such as the boss zombie, S443). The save keeps the
// list in save.known; an old save without one starts from RULES.knownAtFirst.
import { RULES } from './rules.js';

export const knownOf = save => (save.known ??= [...RULES.knownAtFirst]);
export const knows = (save, kind) => !kind || knownOf(save).includes(kind);
export const scannable = kind => !!kind && !RULES.unscannable.includes(kind);

// Learns kind from a finished scan: true when it is new.
export function learn(save, kind) {
  if (!scannable(kind) || knows(save, kind)) return false;
  knownOf(save).push(kind);
  return true;
}

// The kind a thing the Force or the scanner takes hold of counts as, or null for what needs no scan (a backpack ring, a
// blueprint, a parking pad: the player's own tools and plans). source is the Force's { kind, id, node }; box is what a cargo
// slot or trailer box holds, when it is one.
const OWN = new Set(['backpack-ring', 'backpack-colour', 'backpack-fence', 'blueprint', 'ship-blueprint', 'parking-pad', 'job',
  'ship-ring', 'ship-weapon', 'ship-empty-slot', 'ship-socket', 'ship-jet', 'ship-thruster']);
const HENS = new Set(['chicken', 'walking-hen', 'jeep-hen']);
const PARTS = Object.freeze({ pail: 'pen' }); // (a part of a thing counts as that thing: the pen's pail)
export function kindOf({ kind, id, node } = {}, box = null) {
  if (!kind || OWN.has(kind)) return null;
  if (kind === 'building') return id ?? null;
  if (HENS.has(kind)) return 'chicken';
  if (PARTS[kind]) return PARTS[kind];
  const hen = box?.who || node?.who || node?.getChildren?.().some(c => c.who);
  if (['slot', 'trailer-box', 'crate-item'].includes(kind)) return hen ? 'chicken' : 'crate';
  if (kind === 'loose-item') return node?.item ?? 'crate';
  return kind;
}
