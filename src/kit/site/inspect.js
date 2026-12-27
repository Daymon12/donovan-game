// What the hologram panel (kit/controls/hologram.js, S430) says about an animal the scanner locks onto, in words, as the owner picked:
// a chicken is named by what it is (a chick, or by its job) with its rank, job, school and age; a zombie by its kind, with its health
// and how dangerous it is; anything else the scanner can lock (the jeep, the ship, a crate, S431) by its name, its type (its group)
// and what it can do (its group's standards). Each gives { title, rows: [[label, value]] }.
import { chickenRank } from '../../core/chickens.js';
import { groupOf, standardsOf } from '../../core/groups.js';

const NAMES = Object.freeze({ ship: 'SPACESHIP', pen: 'CHICKEN PEN', slot: 'CARGO', 'backpack-ring': 'CAPSULE', 'parking-pad': 'PARKING SPOT',
  'walking-hen': 'CHICKEN', 'jeep-hen': 'CHICKEN' });
const ABLE = Object.freeze({ lift: 'FORCE LIFT', rotate: 'TURNS', parks: 'PARKS', slides: 'SLIDES', boosts: 'BOOST', dirt: 'STANDS ON DIRT',
  damage: 'CAN BREAK', store: 'STORES', shoots: 'SHOOTS', plant: 'PLANTS', grow: 'GROWS' });
const words = kind => String(kind).replace(/-/g, ' ').toUpperCase();

const ZOMBIES = Object.freeze({
  'zombie-normal': { title: 'ZOMBIE', danger: 'LOW' },
  'zombie-fast': { title: 'FAST ZOMBIE', danger: 'MEDIUM' },
  'zombie-farmer': { title: 'FARMER ZOMBIE', danger: 'LOW' },
  'zombie-medium': { title: 'BIG ZOMBIE', danger: 'HIGH' },
  'zombie-boss': { title: 'ZOMBIE BOSS', danger: 'EXTREME' },
});

export function chickenFacts(hen) {
  const grown = (hen.age ?? 1) >= 1, job = hen.soldier ? 'SOLDIER' : hen.farmer ? 'FARMER' : 'NONE';
  const title = !grown ? 'CHICK' : job === 'NONE' ? 'CHICKEN' : `${job} CHICKEN`;
  return { title, rows: [['RANK', '★'.repeat(chickenRank(hen))], ['JOB', job], ['SCHOOL', hen.schooled ? 'DONE' : 'NOT YET'],
    ['AGE', grown ? 'GROWN' : 'CHICK'],
    ...(hen.crew ? [['SQUAD', hen.crew === hen.id ? 'LEADER' : 'FOLLOWER']] : [])] };
}

// hp and maxHp: the hits it has left and started with; its health shows as a bar of ten.
export function zombieFacts({ kind, hp, maxHp }) {
  const look = ZOMBIES[kind] ?? ZOMBIES['zombie-normal'], full = Math.round(10 * Math.max(0, hp) / (maxHp || 1));
  return { title: look.title, rows: [['HEALTH', '█'.repeat(full) + '░'.repeat(10 - full)], ['DANGER', look.danger]] };
}

// Anything else: node is the locked thing ({ kind, item?, count? }); a loose item or one in a crate is named by what it is (a crate's
// item may be its whole slot, { item, count }).
export function thingFacts({ kind, item: what = null, count: many = null }) {
  const box = what && typeof what === 'object' ? what : null; // (a crate's node carries its whole slot: { item, count })
  const item = box ? box.item ?? null : what, count = box ? box.count ?? many : many;
  const named = item ?? kind, group = groupOf(item ?? kind) ?? groupOf(kind);
  const able = standardsOf(item ?? kind).map(s => ABLE[s]).filter(Boolean);
  const rows = [['TYPE', group ? words(group) : 'THING']];
  if (able.length) rows.push(['CAN', able.slice(0, 3).join(' · ')]);
  if (count != null) rows.push(['COUNT', String(count)]);
  return { title: NAMES[named] ?? words(named), rows };
}
