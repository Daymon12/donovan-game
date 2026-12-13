// Inventory (guardrails G13, G9): a container is a row of slots (your ship, the station floor, later any vehicle). A
// slot holds one kind of item up to its stack size. Chicken cargo keeps each chicken's identity (who and companions).
// Nothing leaves a container without an event: put, dropped (the wiggle-delete, S79, never for a
// chicken), moved, taken, emptied (the ship exploded). Containers are plain data, so they save as they are.
import { chickenRank, LEADER_RANK } from './chickens.js';
import { RULES } from './rules.js';

export const chickenIds = slot => slot?.who ? [slot.who, ...(slot.companions ?? [])] : [];
// A chicken in a capsule (core/capsule.js) is aboard too, so a lost ship loses it by name (G9).
const capsuled = slot => (slot?.item === 'capsule' && slot.holds?.kind === 'chicken' ? [slot.holds.who] : []);
const aboardIn = slot => [...chickenIds(slot), ...capsuled(slot)];
export const aboardChickenIds = ship => [...ship.slots.flatMap(aboardIn), ...(ship.jeep?.crew ?? []), ...(ship.trailer?.slots.flatMap(aboardIn) ?? [])];

// into: the slot to put it in when it holds chickens with room (its own box, S216); emptySlot: an empty slot to start a new box in.
export function putChicken(box, lists, chickens, who, { emptySlot = null, into = null } = {}) {
  const rank = id => chickenRank(chickens.find(c => c.id === id));
  const aboard = aboardChickenIds(box);
  const leader = rank(who) === LEADER_RANK;
  const limit = leader ? (RULES.shipLeaderLimit) : RULES.shipOtherChickenLimit;
  if (aboard.includes(who) || aboard.filter(id => (rank(id) === LEADER_RANK) === leader).length >= limit) return false;
  if (emptySlot !== null) {
    if (box.slots[emptySlot] !== null) return false;
    box.slots[emptySlot] = { item: 'chicken', count: 1, who };
    return true;
  }
  const room = s => s?.who && s.count < RULES.shipChickenPerSlot;
  const slot = room(box.slots[into]) ? box.slots[into] : box.slots.find(room);
  if (!slot) return put(box, lists, 'chicken', 1, { who }) === 0;
  (slot.companions ??= []).push(who);
  slot.count++;
  return true;
}

export function takeChicken(box, i, selected = null) {
  const slot = box.slots[i], ids = chickenIds(slot), who = selected ?? ids[0];
  if (!ids.includes(who)) return null;
  const remaining = ids.filter(id => id !== who);
  box.slots[i] = remaining.length ? { item: slot.item, count: remaining.length, who: remaining[0], companions: remaining.slice(1) } : null;
  return { item: slot.item, count: 1, who };
}

export function makeContainer(slots) {
  return { slots: Array.from({ length: slots }, () => null) };
}

// Puts up to n of an item in, filling stacks first, then empty slots. Returns how many did not fit.
// who: the chicken's id (chickens only); holds: what a capsule holds (core/capsule.js); events: a function that receives every change.
export function put(box, lists, item, n = 1, { who = null, single = false, holds = null, events = () => {} } = {}) {
  const entry = lists.get('items', item);
  if (entry.stack === 1 && n !== 1) throw Error(`${item} goes in one at a time`);
  if (item === 'chicken' && !who) throw Error('a chicken is someone: put it in with who');
  if (single && (n !== 1 || who)) throw Error('an individual item occupies one slot');
  let left = n;
  for (const slot of box.slots) {
    if (!left) break;
    if (!single && slot && slot.item === item && !slot.who && !slot.single && slot.count < entry.stack) {
      const add = Math.min(left, entry.stack - slot.count);
      slot.count += add;
      left -= add;
    }
  }
  for (let i = 0; i < box.slots.length && left; i++) {
    if (box.slots[i]) continue;
    const add = Math.min(left, entry.stack);
    box.slots[i] = who ? { item, count: 1, who } : { item, count: add, ...(single ? { single: true } : {}), ...(holds ? { holds } : {}) };
    left -= add;
  }
  if (n - left) events({ type: 'put', item, count: n - left, who });
  return left;
}

// The wiggle-delete: empties one slot for good. Refused for anything not deletable (chickens). Returns true if done.
export function drop(box, lists, i, { events = () => {} } = {}) {
  const slot = box.slots[i];
  if (!slot || !lists.get('items', slot.item).deletable) return false;
  box.slots[i] = null;
  events({ type: 'dropped', item: slot.item, count: slot.count, who: slot.who || null });
  return true;
}

// Drag a slot onto another: they swap (or the item moves into an empty slot).
export function move(box, from, to, { events = () => {} } = {}) {
  if (from === to || !box.slots[from]) return false;
  [box.slots[from], box.slots[to]] = [box.slots[to], box.slots[from]];
  events({ type: 'moved', from, to });
  return true;
}

// Takes a whole slot out (to carry it as a crate, or a chicken in your arms). Returns what was in it.
export function take(box, i, { events = () => {} } = {}) {
  const slot = box.slots[i];
  if (!slot) return null;
  box.slots[i] = null;
  events({ type: 'taken', item: slot.item, count: slot.count, who: slot.who || null });
  return slot;
}

// Everything is lost at once (the ship exploded, S36). Returns what was lost.
export function empty(box, { events = () => {}, why = 'exploded' } = {}) {
  const lost = box.slots.filter(Boolean);
  box.slots = box.slots.map(() => null);
  for (const slot of lost) {
    if (!slot.who) events({ type: 'lost', why, item: slot.item, count: slot.count, who: null });
    else for (const who of chickenIds(slot)) events({ type: 'lost', why, item: slot.item, count: 1, who });
  }
  return lost;
}

export const isFull = box => box.slots.every(Boolean);
export const count = (box, item) => box.slots.reduce((n, s) => n + (s && s.item === item ? s.count : 0), 0);
