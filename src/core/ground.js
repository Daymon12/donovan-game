// The ground's rules on a place (S242, S243, S405, S407): digging only cuts, and he needs no tool for it (S616). Its tip is tan or brown
// (the save's, so it goes with him, S255). The ground's layers, top to bottom, are grass, dark brown dirt, then tan; a tip cuts one
// layer down a time, never past its own layer. There is no grey ground and nothing lays grass (grass comes from a seed, S408). What
// was cut is the place's own (kit/site/terrain.js). A rock he broke stays broken and leaves RULES.rocksPerRock rocks, like a tree's logs.
import { RULES } from './rules.js';
import { mayAct } from './members.js';
import { looseOf } from './home.js';

export const TIPS = ['tan', 'brown'];
export const LAYERS = ['green', 'brown', 'tan'];
// The colour a point of colour becomes under tip, or null when it does not change (only ever one layer down, never past tip's).
export function cutTo(colour, tip) {
  const depth = LAYERS.indexOf(tip), at = LAYERS.indexOf(colour);
  return depth >= 1 && at >= 0 && at < depth ? LAYERS[at + 1] : null;
}
const canAct = (save, station) => mayAct(station, save.player) && !save.trip;
export const brokenOf = station => (station.broken ??= []);
export const shovelTip = save => (TIPS.includes(save.shovelTip) ? save.shovelTip : TIPS[0]);
// The tip turns colour (one of TIPS); false for any other.
export const chooseTip = (save, colour) => TIPS.includes(colour) && !!(save.shovelTip = colour);

// The land a capsule's board has (S707): grass all over but for what was dug, { cuts: { 'i,j': layers } } by its squares, kept in the
// capsule and, while it is open, at station.land; null when the board has none.
export const landOf = station => station.land ?? null;
export const layerAt = (station, key) => {
  const land = station.land;
  if (!land) return null;
  if (land.cuts[key] === -1) return null;
  if (land.sparse && !Object.hasOwn(land.cuts, key)) return null;
  return LAYERS[land.cuts[key] ?? 0];
};
// Square key goes one layer down under tip (starts as green on a sparse blank board; removes tan on a board): true when it did.
export function digLand(save, station, key, tip) {
  if (!canAct(save, station) || !landOf(station)) return false;
  if (station.land.sparse && !Object.hasOwn(station.land.cuts, key)) {
    station.land.cuts[key] = 0; // (lays down green)
    return true;
  }
  const cur = layerAt(station, key);
  if (cur === 'tan') {
    if (station.land.sparse) delete station.land.cuts[key];
    else station.land.cuts[key] = -1; // (removed back to the board floor)
    return true;
  }
  if (!cutTo(cur, tip)) return false;
  station.land.cuts[key] = (station.land.cuts[key] ?? 0) + 1;
  return true;
}

// Directly sets square key on a board to targetLayer ('green', 'brown', 'tan', or 'blank'). True when it changed.
export function paintLand(save, station, key, targetLayer) {
  if (!canAct(save, station) || !landOf(station)) return false;
  if (targetLayer === 'blank') {
    if (layerAt(station, key) === null) return false;
    if (station.land.sparse) delete station.land.cuts[key];
    else station.land.cuts[key] = -1;
    return true;
  }
  const idx = LAYERS.indexOf(targetLayer);
  if (idx < 0 || layerAt(station, key) === targetLayer) return false;
  station.land.cuts[key] = idx;
  return true;
}

// Rock key is broken: its rocks drop at the given spots ({ x, z } each). False when it was broken already.
export function breakRock(save, station, key, spots) {
  if (!canAct(save, station) || brokenOf(station).includes(key)) return false;
  brokenOf(station).push(key);
  for (const { x, z } of spots.slice(0, RULES.rocksPerRock)) looseOf(station).push({ item: 'rock', count: 1, x, z, single: true });
  return true;
}
