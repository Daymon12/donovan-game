// Loading and unloading the ship (S144, S145, S149): a tap on the back of the ship runs it like a packing truck. Shutting the back: the
// jeep drives in first if it is on its square, all the way to the front of the hold, then what is on the cargo circles floats up the
// ramp one after another and stacks at the back of the hold (chickens near the door), and the bay shuts. Opening
// the back is the other way round: the bay opens, the stack floats back out to the circles it came from, then the jeep drives out. Driving the jeep in
// (a tap on the ship while he drives it) is the same, and then he takes his seat in the ship and it lifts off a little, as if
// leaving (the ship hovers while he is aboard, in update). What is in the ship is still just the save's slots (core/home.js): this
// only draws the move. The stack lives in the ship's own frame, so it goes with the ship.
import { thing, padCargo } from './cargo.js';
import { scoopLoose } from '../../core/home.js';
import { chickenIds } from '../../core/inventory.js';
import { leadsFlock } from '../../core/chickens.js';
import { CRATE_SIZE, STACK_WIDE } from '../../core/shuttle.js';
import { BAY } from '../ship/hangar.js';
import { swing } from '../person.js';
import { TUNING } from './tuning.js';

const ease = t => t * t * (3 - 2 * t);

export function createLoading({ scene, s, game }) {
  const { lists, save } = game, H = TUNING.hold, L = s.layout, k = () => TUNING.ship.cell / 40;
  let mode = null, time = 0, moving = [], held = [];
  const boardedFrom = new Map();
  const size = () => CRATE_SIZE * TUNING.slots.fit;
  const tail = () => -s.ship.size.h / 2;
  const floor = () => BAY.floor * k(); // (the hold's floor, in the ship's frame)
  const ground = () => -TUNING.ship.y; // (the station floor, in the ship's frame)
  // Crates load first, stacked at the very back of the hold, by the door and behind the trailer (S204).
  const cargo = () => {
    const crates = [], hens = [];
    save.ship.slots.forEach((slot, i) => {
      if (!slot) return;
      // (a box of chickens goes in as its crate, S216; chickens that walked in from the floor walk up the ramp on their own)
      const walked = chickenIds(slot).filter(who => boardedFrom.has(who));
      if (!walked.length) crates.push({ slot, i, key: i, stack: stackAt(crates.length) });
      else for (const who of chickenIds(slot)) hens.push({ slot: { ...slot, who }, i, key: who, stack: henAt(hens.length), hen: true });
    });
    return [...crates, ...hens];
  };
  const stackAt = n => ({
    x: ((n % STACK_WIDE) - (STACK_WIDE - 1) / 2) * (size() + 2),
    y: floor() + Math.floor(n / STACK_WIDE) * size(),
    z: tail() + size() / 2 + 1,
  });
  const henAt = n => ({ x: (n % H.henColumns - (H.henColumns - 1) / 2) * H.henGap, y: floor(),
    z: tail() + size() + 5 + Math.floor(n / H.henColumns) * H.henGap });
  const make = ({ slot, i, key }) => {
    const node = slot.who && key === i ? padCargo(scene, lists, save, slot) : thing(scene, lists, save, slot);
    node.parent = s.ship;
    node.scaling.setAll(slot.who && key !== i ? H.henScale : TUNING.slots.fit);
    node.kind = null;
    node.slot = i;
    node.cargoKey = key;
    return node;
  };
  // The way a crate floats between its circle and its place on the stack, in the ship's frame: up off the floor, along to the foot
  // of the ramp, up it and over the hold to above the stack, then down onto it.
  const route = one => {
    const c = L.slotLocal(one.i), lift = H.float, at = ground() + size() / 2 + 3, top = floor() + size() / 2;
    if (one.hen) return [{ ...(one.origin ?? c), y: ground() }, { x: 0, y: ground(), z: tail() - TUNING.slots.ramp + 4 },
      { x: 0, y: floor(), z: tail() }, one.stack];
    return [{ x: c.x, y: at, z: c.z }, { x: c.x, y: at + lift, z: c.z }, { x: 0, y: at + lift, z: tail() - TUNING.slots.ramp + 4 },
      { x: 0, y: top + lift, z: tail() }, { x: one.stack.x, y: top + lift + 6, z: one.stack.z }, one.stack];
  };
  const at = (path, t) => {
    if (t >= 1) return path.at(-1);
    const lengths = path.slice(1).map((p, j) => Math.hypot(p.x - path[j].x, p.y - path[j].y, p.z - path[j].z));
    let left = ease(Math.min(1, Math.max(0, t))) * lengths.reduce((a, b) => a + b, 0), j = 0;
    while (j < lengths.length - 1 && left > lengths[j]) left -= lengths[j++];
    const f = lengths[j] ? Math.min(1, left / lengths[j]) : 1, a = path[j], b = path[j + 1];
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f };
  };
  const start = (list, back) => {
    list.forEach((one, n) => {
      const node = back ? held.find(h => h.cargoKey === one.key) : make(one), path = route(one);
      if (back) path.reverse();
      moving.push({ node, path, from: n * H.stagger, i: one.i, back });
      if (!back) held.push(node);
    });
    time = 0;
  };
  const clearHeld = () => { held.forEach(n => n.dispose()); held = []; };
  let board = false; // (he is driving the jeep in: when all is loaded he takes his seat in the ship)
  let walkPath = [], walkMs = 0;
  const finishExit = () => {
    mode = null;
    s.exiting = false;
    s.boardedInJeep = false;
  };
  const walkOut = () => {
    const threshold = L.rampPoint('hinge'), foot = L.rampPoint('foot'), inBay = L.inFrame('ship', threshold);
    const start = { ...L.local('ship', [0, inBay.z + 35]), y: TUNING.ship.y + floor() };
    walkPath = [start, { ...threshold, y: TUNING.ship.y + BAY.hinge * k() }, { ...foot, y: 0 }];
    walkMs = 1000 * (35 + TUNING.slots.ramp) / 120;
    time = 0;
    mode = 'walk-out';
    s.player.position.set(start.x, start.y, start.z);
    s.player.rotation.y = L.get('ship').turn + Math.PI;
    s.player.setEnabled(true);
  };
  // Landed at its dock (S177, S178): he always climbs out of the cockpit onto the scaffold beside it (the jeep, if he came in
  // driving it, drives out on its own) and is free to move at once, while the unloading plays out behind him; he sets off
  // along the scaffold to the top of its ladder. (Somewhere with no dock he walks out down the ramp instead: walkOut.)
  const ontoScaffold = () => {
    const p = s.scaffold.boardingPoint(-1); // (the ladder's side)
    s.player.position.set(p.x, TUNING.scaffold.height, p.z);
    s.player.setEnabled(true);
    s.exiting = false;
    s.boardedInJeep = false;
    cockpitAway = false; // (he is at the cockpit now: walking back to it only counts once he has left it)
    s.walker?.goTo(s.scaffold.ladder.ladder.top);
  };
  const finish = () => {
    mode = null;
    moving = [];
    const fromJeep = board && s.jeepKit.driving;
    if (fromJeep) s.jeepKit.leave(s.jeepKit.jeep.position);
    if (board) s.climbInto(true, fromJeep);
    board = false;
    if (s.exiting) {
      if (s.jeepKit.driving) finishExit();
      else walkOut();
    }
  };
  // Everything on its way has landed.
  const landed = () => {
    const unloaded = mode !== 'load';
    if (mode === 'load') {
      s.ship.bay.set(false);
      s.cargo.refresh();
      finish();
    } else if (s.jeepKit.park.inside) { // (the cargo is out: the jeep follows)
      mode = 'jeep-out';
      clearHeld();
      s.cargo.refresh();
      if (s.exiting && s.boardedInJeep) s.jeepKit.board();
      s.jeepKit.park.driveOut({ quiet: true, then: finish });
    } else {
      clearHeld();
      s.cargo.refresh();
      finish();
    }
    if (unloaded) s.hatch?.out(); // (unloaded on a planet: the chickens hop out of their boxes, S216)
  };
  // The jeep is in (or there is none): now the cargo goes in over it.
  const stow = () => {
    mode = 'load';
    s.cargo.refresh();
    const list = cargo().map(one => ({ ...one, origin: boardedFrom.get(one.key) }));
    boardedFrom.clear();
    list.forEach(one => s.cargo.showItem(one.i, false));
    if (list.length) start(list, false);
    else landed();
  };

  function collectFlock() {
    const riderIDs = s.jeepKit.driving ? s.jeepFlock.riding() : [];
    const { x, z } = s.player.position;
    const onFoot = s.followers.nodes().filter(n => Math.hypot(n.position.x - x, n.position.z - z) < TUNING.follow.boardReach);
    const saveByID = who => save.chickens.find(c => c.id === who);
    const leaders = new Set([...riderIDs, ...onFoot.map(n => n.who)].filter(who => leadsFlock(saveByID(who))));
    const walkers = onFoot.filter(n => leaders.has(n.who) || leaders.has(saveByID(n.who)?.roam?.leader));
    const candidates = new Map([...riderIDs.map(who => [who, s.jeepKit.jeep.position]), ...walkers.map(n => [n.who, n.position])]);
    for (const [who, from] of candidates) {
      if (s.jeepFlock.boardShip(who)) boardedFrom.set(who, L.inFrame('ship', from));
      else if (riderIDs.includes(who)) s.jeepFlock.leaveBehind(who);
    }
    if (boardedFrom.size || riderIDs.length) game.keep();
  }
  const floatOut = () => {
    mode = 'unload';
    const list = cargo();
    s.cargo.refresh();
    list.forEach(one => s.cargo.showItem(one.i, false));
    if (!list.length) return landed();
    return start(list, true);
  };
  const openToUnload = () => {
    s.ship.bay.set(true);
    clearHeld();
    for (const one of cargo()) {
      const node = make(one);
      node.position.set(one.stack.x, one.stack.y, one.stack.z);
      held.push(node);
    }
    mode = 'door-opening';
  };
  // The jeep drives in first (when it is on its square or he is driving it), then the cargo.
  const load = (options = {}) => {
    const park = s.jeepKit.park;
    if (s.hatch?.away() && !options.hensIn) { // (on a planet the chickens come home to their boxes first, S216)
      mode = 'hens';
      s.hatch.home(() => { mode = null; load({ ...options, hensIn: true }); });
      return true;
    }
    const loadJeep = !options.withoutJeep && !park.inside && (park.onSquare || s.jeepKit.driving);
    const staged = (loadJeep || park.inside) && s.trailer.onShipSquare();
    if (loadJeep && !s.jeepFlock.fitsShip(staged)) { s.feel.shake(s.trailer.node); return false; }
    if (staged && !s.trailer.hitchForLoad()) return false;
    board = !!options.board;
    if ((options.flock || options.board) && !(s.jeepKit.driving && s.trailer.towing())) collectFlock();
    if (board && !s.jeepKit.driving) park.leaveAtStation();
    // Crates lying loose on the floor round the ship are swept up into its free slots first.
    const around = L.box('ship');
    const scooped = scoopLoose(save, lists, (x, z) => Math.abs(x - around.x) <= around.w / 2 && Math.abs(z - around.z) <= around.d / 2, s.station);
    if (scooped) game.keep?.();
    if (loadJeep) {
      mode = 'jeep';
      park.driveIn({ quiet: true, keepOpen: true, then: stow, fromRamp: options.fromRamp, backIn: options.backIn });
    } else {
      if (staged) s.jeepFlock.stowRig();
      stow();
    }
  };
  // Walking up the ramp into the hold on foot is getting in (S173): the cargo on the circles packs in and he takes his seat; the
  // jeep stays out. It counts only when he comes in from outside (so walking out after a landing never sends him back in).
  let outside = true, cockpitAway = true;
  const inHold = p => {
    const k = TUNING.ship.cell / 40, q = L.inFrame('ship', p);
    const low = Math.abs(p.y - (s.ship.position.y + BAY.floor * k)) < 8; // (standing on the hold's floor: not jetting over it or on the roof)
    return low && Math.abs(q.x / k) < BAY.w / 2 && q.z / k > -BAY.d + 4 && q.z / k < -4;
  };
  // Walking up the scaffold to the cockpit is getting in too (S178): the same as tapping the ship.
  const atCockpit = p => !!s.scaffold && Math.abs(p.y - TUNING.scaffold.height) < 8
    && [-1, 1].some(side => { const g = s.scaffold.boardingPoint(side); return Math.hypot(p.x - g.x, p.z - g.z) < 16; });
  const walkedIn = () => {
    if (s.ship.parts?.length || s.aboard || s.exiting || s.jeepKit.driving || s.flight?.active || s.force?.active) return void (outside = true);
    const there = atCockpit(s.player.position);
    if (there && cockpitAway && !mode && !s.jeepKit.park.busy) api.launch();
    cockpitAway = !there;
    const inside = inHold(s.player.position);
    if (inside && outside && !mode && !s.jeepKit.park.busy && s.ship.bay.open && !save.hands) load({ board: true, withoutJeep: true });
    outside = !inside;
  };
  const api = {
    get busy() {
      return mode !== null;
    },
    nodes: () => held,
    load,
    rampEntry(backIn = false) {
      if (mode || s.aboard || !s.jeepKit.driving || s.jeepKit.park.busy) return;
      load({ board: true, fromRamp: true, backIn });
    },
    exitShip() {
      if (mode || !s.aboard) return;
      s.aboard = false;
      s.exiting = true;
      s.ship.canopy.set(true);
      mode = 'landing';
    },
    // Tap the ship: everything loads and he takes his seat. Already loaded (the jeep is in and the bay is shut), he just takes it.
    launch() {
      const park = s.jeepKit.park;
      if (mode || (park.busy && !(park.parkingAtStation && !s.jeepKit.driving))) return true;
      if (!s.ship.bay.open && park.inside) return s.climbInto(true);
      if (!s.ship.bay.open) s.ship.bay.set(true); // (shut with no jeep inside: open it so the cargo can go in)
      if (s.jeepKit.driving) return load({ board: true }); // (driving, he rides the jeep in and takes his seat after)
      // On foot (S179): he takes his seat at once while the hold loads beside him; it lifts off when both are done.
      park.leaveAtStation();
      load({ flock: true });
      return s.climbInto(true);
    },
    // The door: shut with cargo and the jeep outside, it all goes in; shut, it all comes out.
    door({ withoutJeep = false } = {}) {
      if (mode || s.jeepKit.park.busy || (!withoutJeep && s.jeepKit.driving)) return true;
      if (s.ship.bay.open) {
        load({ withoutJeep });
      } else openToUnload();
      return true;
    },
    update(dtMs) {
      walkedIn();
      if (!mode && held.length && s.ship.bay.open) clearHeld(); // (opened some other way: nothing is stacked any more)
      const ready = !!s.aboard && !mode; // (seated and the hold loaded: only then does it lift off, S179)
      s.ship.jets?.set(ready); // (the engines are on once it is ready to go)
      // Aboard, the ship lifts off a little as if leaving; out of his seat it settles back down (unless it is held by the force).
      const hover = TUNING.ship.y + (ready ? TUNING.ship.lift : 0);
      if (!s.force?.active && !s.flight?.active) s.ship.position.y += (hover - s.ship.position.y) * Math.min(1, dtMs * 0.004);
      if (mode === 'landing' && s.ship.position.y <= TUNING.ship.y + 1) {
        s.ship.position.y = TUNING.ship.y;
        if (s.scaffold) ontoScaffold(); // (at a dock he always gets out by the cockpit, even if he came in driving the jeep)
        openToUnload();
      }
      if (mode === 'door-opening' && s.ship.bay.amount === 1) floatOut();
      if (mode === 'walk-out') {
        time += dtMs;
        const p = at(walkPath, time / walkMs);
        s.player.position.set(p.x, p.y, p.z);
        swing(s.player, time * 0.12);
        if (time >= walkMs) {
          swing(s.player, 0);
          finishExit();
        }
        return;
      }
      if (!moving.length) return;
      time += dtMs;
      for (const m of moving) {
        const p = at(m.path, (time - m.from) / H.dur);
        if (m.node.animateHen && time > m.from && time < m.from + H.dur) {
          m.node.rotation.y = Math.atan2(p.x - m.node.position.x, p.z - m.node.position.z);
          m.node.animateHen(dtMs, true);
        } else m.node.animateHen?.(dtMs);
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
