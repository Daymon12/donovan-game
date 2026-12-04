// Painted ground and broken rock on a place (S242, S243, S246): the land is squares, each one of TIPS' colours; what he painted is the
// place's own, { 'i,j': colour } (a square not in it keeps its land's colour), and stays there. His shovel's tip is one of the colours
// (the save's, so it goes with him): the colour he last held in his backpack to paint with (S255).
// A rock broken with the pickaxe stays broken and leaves RULES.rocksPerRock rocks, like a tree's logs.
import { RULES } from './rules.js';
import { mayAct } from './members.js';
import { looseOf } from './home.js';

export const TIPS = ['tan', 'brown', 'grey', 'green']; // (the order the colours show in his backpack, S254)
const canAct = (save, station) => mayAct(station, save.player) && !save.trip;
export const paintOf = station => (station.paint ??= {});
export const brokenOf = station => (station.broken ??= []);
export const shovelTip = save => save.shovelTip ?? TIPS[0];
// The shovel's tip turns colour (one of TIPS); false for any other.
export const chooseTip = (save, colour) => TIPS.includes(colour) && !!(save.shovelTip = colour);

// Square key is painted colour (one of TIPS). False when it already is, or he may not.
export function paintSquare(save, station, key, colour) {
  if (!canAct(save, station) || !TIPS.includes(colour) || paintOf(station)[key] === colour) return false;
  paintOf(station)[key] = colour;
  return true;
}

// Rock key is broken: its rocks drop at the given spots ({ x, z } each). False when it was broken already.
export function breakRock(save, station, key, spots) {
  if (!canAct(save, station) || brokenOf(station).includes(key)) return false;
  brokenOf(station).push(key);
  for (const { x, z } of spots.slice(0, RULES.rocksPerRock)) looseOf(station).push({ item: 'rock', count: 1, x, z, single: true });
  return true;
}
