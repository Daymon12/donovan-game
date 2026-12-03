// Loading and unloading the ship (S144): a tap on the back of the ship runs it like a packing truck. Shutting the back: what is
// on the cargo circles floats up the ramp one after another and stacks against the back wall of the hold (crates, then the
// chickens), then the jeep drives in if it is on its square, and the bay shuts. Opening the back is the other way round: the bay
// opens, the jeep drives out first, then the stack floats back out to the circles it came from. What is in the ship is still
// just the save's slots (core/home.js): this only draws the move. The stack lives in the ship's own frame, so it goes with the ship.
import { thing } from './cargo.js';
import { TUNING } from './tuning.js';

const ease = t => t * t * (3 - 2 * t);

export function createLoading({ scene, s, game }) {
  const { lists, save } = game, H = TUNING.hold, L = s.layout, k = () => TUNING.ship.cell / 40;
  let mode = null, time = 0, moving = [], held = [];
  const size = () => 34 * TUNING.slots.fit; // (a crate on the stack)
  const tail = () => -s.ship.size.h / 2;
  const floor = () => -5 * k(); // (the hold's floor, in the ship's frame)
  const ground = () => -TUNING.ship.y; // (the station floor, in the ship's frame)
  // The things in the slots, crates first, then the chickens, each with its place on the stack against the back wall.
  const cargo = () => save.ship.slots.map((slot, i) => (slot ? { slot, i } : null)).filter(Boolean)
    .sort((a, b) => Boolean(a.slot.who) - Boolean(b.slot.who)).map((one, n) => ({ ...one, stack: stackAt(n) }));
  const stackAt = n => ({
    x: ((n % H.columns) - (H.columns - 1) / 2) * (size() + 3),
    y: floor() + size() / 2 + Math.floor(n / H.columns) * size(),
    z: -18 * k() - size() / 2 - 1,
  });
  const make = ({ slot, i }) => {
    const node = thing(scene, lists, save, slot);
    node.parent = s.ship;
    node.scaling.setAll(TUNING.slots.fit);
    node.kind = null;
    node.slot = i;
    return node;
  };
  // The way a crate floats between its circle and its place on the stack, in the ship's frame: up off the floor, along to the foot
  // of the ramp, up it and over the hold to above the stack, then down onto it.
  const route = one => {
    const c = L.slotLocal(one.i), lift = H.float, at = ground() + size() / 2 + 3, top = floor() + size() / 2;
    return [{ x: c.x, y: at, z: c.z }, { x: c.x, y: at + lift, z: c.z }, { x: 0, y: at + lift, z: tail() - TUNING.slots.ramp + 4 },
      { x: 0, y: top + lift, z: tail() }, { x: one.stack.x, y: top + lift + 6, z: one.stack.z }, one.stack];
  };
  const at = (path, t) => {
    const lengths = path.slice(1).map((p, j) => Math.hypot(p.x - path[j].x, p.y - path[j].y, p.z - path[j].z));
    let left = ease(Math.min(1, Math.max(0, t))) * lengths.reduce((a, b) => a + b, 0), j = 0;
    while (j < lengths.length - 1 && left > lengths[j]) left -= lengths[j++];
    const f = lengths[j] ? Math.min(1, left / lengths[j]) : 1, a = path[j], b = path[j + 1];
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f };
  };
  const start = (list, back) => {
    list.forEach((one, n) => {
      const node = back ? held.find(h => h.slot === one.i) : make(one), path = route(one);
      if (back) path.reverse();
      moving.push({ node, path, from: n * H.stagger, i: one.i, back });
      if (!back) held.push(node);
    });
    time = 0;
  };
  const clearHeld = () => { held.forEach(n => n.dispose()); held = []; };
  const finish = () => { mode = null; moving = []; };
  // Everything on its way has landed.
  const landed = () => {
    if (mode === 'load') {
      const shut = () => { s.ship.bay.set(false); s.cargo.refresh(); finish(); };
      if (s.jeepKit.park.onSquare && !s.jeepKit.park.inside) {
        mode = 'jeep';
        s.jeepKit.park.driveIn({ quiet: true, then: () => { s.cargo.refresh(); finish(); } });
      } else shut();
    } else {
      clearHeld();
      s.cargo.refresh();
      finish();
    }
  };
  const floatOut = () => {
    mode = 'unload';
    const list = cargo();
    s.cargo.refresh();
    list.forEach(one => s.cargo.showItem(one.i, false));
    if (!list.length) return landed();
    return start(list, true);
  };
  const api = {
    get busy() {
      return mode !== null;
    },
    nodes: () => held,
    // The door: shut with cargo and the jeep outside, it all goes in; shut, it all comes out.
    door() {
      if (mode || s.jeepKit.park.busy || s.jeepKit.driving) return true;
      if (s.ship.bay.open) {
        mode = 'load';
        s.cargo.refresh();
        const list = cargo();
        list.forEach(one => s.cargo.showItem(one.i, false));
        if (list.length) start(list, false);
        else landed();
      } else {
        s.ship.bay.set(true);
        clearHeld();
        cargo().forEach(one => {
          const node = make(one);
          node.position.set(one.stack.x, one.stack.y, one.stack.z);
          held.push(node);
        });
        mode = 'jeep-out';
        if (s.jeepKit.park.inside) s.jeepKit.park.driveOut({ quiet: true, then: floatOut });
        else floatOut();
      }
      return true;
    },
    update(dtMs) {
      if (!mode && held.length && s.ship.bay.open) clearHeld(); // (opened some other way: nothing is stacked any more)
      if (!moving.length) return;
      time += dtMs;
      for (const m of moving) {
        const p = at(m.path, (time - m.from) / H.dur);
        m.node.position.set(p.x, p.y, p.z);
      }
      if (time < moving[moving.length - 1].from + H.dur) return;
      const done = moving;
      moving = [];
      if (done[0].back) done.forEach(m => s.cargo.showItem(m.i, true));
      landed();
    },
  };
  return api;
}
