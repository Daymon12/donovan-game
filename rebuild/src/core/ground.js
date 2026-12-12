// The ground's rules on a place (S242, S243, S405, S407): the shovel only cuts. Its tip is tan or brown (the save's, so it goes with
// him): the colour he last held in his backpack (S255). The ground's layers, top to bottom, are grass, dark brown dirt, then tan;
// a tip cuts one layer down a time, never past its own layer. There is no grey ground and nothing lays grass (grass comes from
// a seed, S408). What was cut is the place's own (kit/site/terrain.js). A rock broken with the pickaxe stays broken and leaves
// RULES.rocksPerRock rocks, like a tree's logs.
import { RULES } from './rules.js';
import { mayAct } from './members.js';
import { looseOf } from './home.js';

export const TIPS = ['tan', 'brown']; // (the order the colours show in his backpack, S254)
export const LAYERS = ['green', 'brown', 'tan'];
// The colour a point of colour becomes under tip, or null when it does not change (only ever one layer down, never past tip's).
export function cutTo(colour, tip) {
  const depth = LAYERS.indexOf(tip), at = LAYERS.indexOf(colour);
  return depth >= 1 && at >= 0 && at < depth ? LAYERS[at + 1] : null;
}
const canAct = (save, station) => mayAct(station, save.player) && !save.trip;
// The painted squares' ground (until the farm stands on its map, S397): what he cut is the place's own, { 'i,j': colour }.
export const paintOf = station => (station.paint ??= {});
// Square key is cut to colour (tan or brown, LAYERS). False when it already is, or he may not.
export function paintSquare(save, station, key, colour) {
  if (!canAct(save, station) || !LAYERS.includes(colour) || paintOf(station)[key] === colour) return false;
  paintOf(station)[key] = colour;
  return true;
}
export const brokenOf = station => (station.broken ??= []);
export const shovelTip = save => (TIPS.includes(save.shovelTip) ? save.shovelTip : TIPS[0]);
// The shovel's tip turns colour (one of TIPS); false for any other.
export const chooseTip = (save, colour) => TIPS.includes(colour) && !!(save.shovelTip = colour);

// Rock key is broken: its rocks drop at the given spots ({ x, z } each). False when it was broken already.
export function breakRock(save, station, key, spots) {
  if (!canAct(save, station) || brokenOf(station).includes(key)) return false;
  brokenOf(station).push(key);
  for (const { x, z } of spots.slice(0, RULES.rocksPerRock)) looseOf(station).push({ item: 'rock', count: 1, x, z, single: true });
  return true;
}
