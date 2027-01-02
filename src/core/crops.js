// Crops on a place's land (the crop group, core/groups.js; S313, S314): each is kept in the place's save by its square ('i,j'): what
// it is, whether it has been watered and how long it has grown. It is planted only on dirt (the place says which squares), grows only
// once watered, turns ripe after its kind's growMs, and cut it leaves what it gives lying on the ground and its square is bare dirt
// again. Seed bags are free from the barn; a hay bundle carried to a pen fills its food trough.
import { mayAct } from './members.js';
import { looseOf } from './home.js';

const canAct = (save, station) => mayAct(station, save.player) && !save.trip;
// Each kind of crop: how long it takes to ripen once watered and what cutting it gives.
export const CROPS = Object.freeze({ 'chicken-hay': Object.freeze({ growMs: 30000, gives: 'hay' }) });
// Which crop each seed bag plants (one kind of seed so far: chicken hay, S312).
export const SEEDS = Object.freeze({ 'seed-bag': 'chicken-hay' });

export const cropsOf = station => (station.crops ??= {});
export const ripe = crop => !!crop && crop.ms >= CROPS[crop.kind].growMs;

// Plants kind on square key: false when something grows there already (the place has said it is dirt).
export function plant(save, station, key, kind) {
  if (!canAct(save, station) || !CROPS[kind] || cropsOf(station)[key]) return false;
  cropsOf(station)[key] = { kind, wet: false, ms: 0 };
  return true;
}

// Waters the crop on square key: false when there is none, or it is watered already.
export function water(station, key) {
  const crop = cropsOf(station)[key];
  if (!crop || crop.wet) return false;
  crop.wet = true;
  return true;
}

// dtMs of growing: every watered crop grows (where(key): only those, if told); gives the squares that turned ripe in this step.
export function grow(station, dtMs, where = null) {
  const turned = [];
  for (const [key, crop] of Object.entries(station.crops ?? {})) {
    if (!crop.wet || ripe(crop) || (where && !where(key))) continue;
    crop.ms = Math.min(CROPS[crop.kind].growMs, crop.ms + dtMs);
    if (ripe(crop)) turned.push(key);
  }
  return turned;
}

// Reaps the ripe crop on square key for a farmer chicken, who carries what it gives straight off (S323): that thing, or null.
export function reap(station, key) {
  const crop = cropsOf(station)[key];
  if (!ripe(crop)) return null;
  delete cropsOf(station)[key];
  return CROPS[crop.kind].gives;
}

// Cuts the ripe crop on square key: what it gives lies at { x, z } and the square is bare dirt. False when it is not ripe.
export function cut(save, station, key, at) {
  const crop = cropsOf(station)[key];
  if (!canAct(save, station) || !ripe(crop)) return false;
  delete cropsOf(station)[key];
  looseOf(station).push({ item: CROPS[crop.kind].gives, count: 1, x: at.x, z: at.z, single: true });
  return true;
}

// A free thing from the barn into his empty hands (a seed bag, S313).
export function fromBarn(save, station, item) {
  if (!canAct(save, station) || save.hands) return false;
  save.hands = { item, count: 1, single: true };
  return true;
}

// The hay bundle he carries goes into a pen's food trough, which is then full (sips meals).
export function fillTrough(save, station, pen, sips) {
  if (!canAct(save, station) || save.hands?.item !== 'hay') return false;
  save.hands = null;
  pen.food = sips;
  return true;
}
