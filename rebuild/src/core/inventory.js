// Inventory (guardrails G13, G9): a container is a row of slots (your ship, the station floor, later any vehicle). A
// slot holds one kind of item up to its stack size; a chicken always fills a slot of its own, since each one is
// someone (who). Nothing leaves a container without an event: put, dropped (the wiggle-delete, S79, never for a
// chicken), moved, taken, emptied (the ship exploded). Containers are plain data, so they save as they are.

export function makeContainer(slots) {
  return { slots: Array.from({ length: slots }, () => null) };
}

// Puts up to n of an item in, filling stacks first, then empty slots. Returns how many did not fit.
// who: the chicken's id (chickens only); events: a function that receives every change.
export function put(box, lists, item, n = 1, { who = null, events = () => {} } = {}) {
  const entry = lists.get('items', item);
  if (entry.stack === 1 && n !== 1) throw Error(`${item} goes in one at a time`);
  if (item === 'chicken' && !who) throw Error('a chicken is someone: put it in with who');
  let left = n;
  for (const slot of box.slots) {
    if (!left) break;
    if (slot && slot.item === item && !slot.who && slot.count < entry.stack) {
      const add = Math.min(left, entry.stack - slot.count);
      slot.count += add;
      left -= add;
    }
  }
  for (let i = 0; i < box.slots.length && left; i++) {
    if (box.slots[i]) continue;
    const add = Math.min(left, entry.stack);
    box.slots[i] = who ? { item, count: 1, who } : { item, count: add };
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
  for (const slot of lost) events({ type: 'lost', why, item: slot.item, count: slot.count, who: slot.who || null });
  return lost;
}

export const isFull = box => box.slots.every(Boolean);
export const count = (box, item) => box.slots.reduce((n, s) => n + (s && s.item === item ? s.count : 0), 0);
