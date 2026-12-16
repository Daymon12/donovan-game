// Buildings can be damaged (S289, S307; the building group's standard 'damage', core/groups.js): each has a life set by its size,
// which an enemy's weapons take down (a zombie's hands: 1 life every HIT_MS); at none it is wrecked: it blows up and nothing is left,
// what was inside included. A building's life is kept on its saved entry (entry.life), full until it is first hit.
import { can } from './groups.js';
import { docksOf } from './docks.js';
import { storagesOf, placedOf } from './storage.js';

// Life by size (S289: a crate 20, a storage 50, a barn 200; a dock is barn-sized). Every member of the building group has one.
export const LIFE = Object.freeze({ scaffold: 200, dock: 200, barn: 200, pen: 100, school: 80, military: 80, 'changing-room': 50, storage: 50 });
export const HIT_MS = 900;

export const lifeOf = (entry, kind) => entry.life ?? LIFE[kind];

// Where each kind of building that stands on a place's land is kept in its save (the station's own room pieces are not on land).
const LISTS = Object.freeze({ scaffold: docksOf, storage: storagesOf });
export const damageable = kind => can(kind, 'damage');

// The buildings on a place that can be hit: { kind, entry } for each built dock and storage, and each placed building (the barn and
// what it builds, kept together in the place's placed list, each entry naming its kind).
export const buildingsOf = station => [...Object.entries(LISTS).flatMap(([kind, list]) => list(station).map(entry => ({ kind, entry }))),
  ...(station.buildings ?? []).map(entry => ({ kind: entry.kind, entry }))];

// n hits on a building: it loses that much life; at none it is wrecked and taken off the place. True when wrecked.
export function hurt(station, kind, entry, n = 1) {
  if (!damageable(kind)) return false;
  entry.life = Math.max(0, lifeOf(entry, kind) - n);
  if (entry.life > 0) return false;
  const list = LISTS[kind]?.(station) ?? placedOf(station), i = list.indexOf(entry);
  if (i >= 0) list.splice(i, 1);
  return true;
}
