// The garage and the small ship. Where he is, the small ship is: as he beams to the other deck its orb goes there by itself, from the
// little holder by the helipad's stairs to the stand before the garage's screen or back, and the ship forms on that deck's helipad; he never
// waits for it. The bottom deck's floors of light, and the vehicles on them, are there only while he is. One vehicle at a time can be in the
// small ship (station.garage.aboard), beamed in and out on the garage's screen, and goes up and down inside; on the top deck a tap on it, or on the ramp,
// and he walks to it, gets in and it backs out down the ramp (vehicles.js, which also says how they are driven).
// createGarage(scene, { station (the file's header), K, floors, root (the site's), ship (the model's node, in metres), site, rides, level() (his
// deck), here(x, z) (is there a board out there, or none to be) }, kept (the garage's record)) gives { holder(part's name) (the node it hangs on,
// or undefined), fit(mesh), go(level), pick(kind, deck), aboard, kinds, level, vehicles, away(on), load(on), emptied(), filled(kind), clear(board),
// hides(kind), gesture(g) (true: taken), update(dtMs, view) }.
import { glow } from '../../kit/paint.js';
import { createForming } from './forming.js';
import { KINDS } from './store.js';
import { TUNING } from './tuning.js';

const F = TUNING.form, G = TUNING.garage;

// The small ship and its orb, each hung so that it forms from its own foot, and moves as one.
function createMoving(scene, { station, ship }, paint) {
  const [di, dj, dy] = station.ship.down, { square } = station.floors, { lower, upper } = station.orb, top = TUNING.helipad;
  const down = [top[0] + di * square, top[1] + dy / 100, top[2] + dj * square];
  const hung = (name, foot, places, size) => {
    const node = new BABYLON.TransformNode(name, scene);
    node.parent = ship;
    node.position.set(...places.upper);
    return { node, foot, places, forming: createForming(scene, node, size, paint) };
  };
  return { shuttle: hung('station-shuttle', top, { upper: top, lower: down }, F.ship), orb: hung('station-orb', lower, { upper, lower }, F.orb) };
}

export function createGarage(scene, parts, kept) {
  const { station, K, floors, site, rides } = parts, paint = glow(scene, F.color);
  paint.alpha = F.seen;
  paint.backFaceCulling = false;
  const { root } = parts, state = () => kept, moving = createMoving(scene, parts, paint), lights = [];
  const size = { wide: F.vehicle.wide / K, high: F.vehicle.high / K }, { shuttle } = moving;
  const vehicles = rides.list.map(v => Object.assign(v, { forming: createForming(scene, v.node, size, paint, root, v.own) }));
  let level = 'upper', gone = false, seen = 1, loaded = false;
  const inHold = () => {
    const [x, y, z] = shuttle.places[level].map((v, i) => v - shuttle.foot[i] + [G.hold.x, G.hold.y, G.hold.z][i]);
    return { x: x / K, y: y / K - floors.base / K, z: z / K };
  };
  const riding = v => v.node.parent && v.node.parent !== root && v.node.parent !== shuttle.node; // (towed, or the tractor in the trailer)
  // Not to be seen: below while he is up, on a board that is put away, or in the small ship when that is out of sight.
  const hides = ({ kind, node }) => {
    if (state().aboard === kind) return gone || seen <= 0.5;
    const { x, z } = node.position;
    return rides.deck(kind) === 'lower' ? level !== 'lower' : !riding({ node }) && !parts.here(x, z);
  };
  const place = v => {
    if (!riding(v)) v.node.setEnabled(!hides(v));
    if (state().aboard !== v.kind) return;
    const at = inHold(), [x, y, z] = [G.hold.x, G.hold.y, G.hold.z].map((n, i) => n - shuttle.foot[i]);
    v.node.parent = loaded ? shuttle.node : root;
    if (v.forming.done()) v.node.scaling.setAll(v.own * (loaded ? K : 1));
    if (loaded) v.node.position.set(x, y, z);
    else v.node.position.set(at.x, at.y, at.z);
    v.node.rotation.set(0, G.hold.turn, 0);
  };
  // Is a finger on the one in the small ship: on itself, on the ramp or through the open back?
  const finds = (v, g) => {
    let thing = site.actions.find(g);
    while (thing && thing !== v.node) thing = thing.parent;
    const at = !thing && level === 'upper' && scene.pick(g.x, g.y)?.pickedPoint, [x, y, z] = shuttle.places.upper, B = G.back;
    return !!thing || (!!at && at.x * K - x > B.x[0] && at.x * K - x < B.x[1] && Math.abs(at.z * K - z) < B.z && at.y * K + floors.base - y < B.high);
  };
  const settle = () => {
    for (const { node, places } of Object.values(moving)) node.position.set(...places[level]);
    floors.shipAt(level);
    lights.forEach(m => m.setEnabled(level === 'lower'));
    vehicles.forEach(place);
  };
  // A clear place for it on the bottom deck, its own if that is free; on the top one, behind the small ship.
  const room = (v, deck) => {
    if (deck === 'upper') return { deck, x: (shuttle.places.upper[0] + G.ramp.out) / K, z: shuttle.places.upper[2] / K, turn: Math.PI / 2 };
    const taken = ({ x, z }) => vehicles.some(w => w !== v && state().aboard !== w.kind && rides.deck(w.kind) === 'lower'
      && Math.hypot(w.node.position.x - x, w.node.position.z - z) * K < G.apart);
    const { spot, turn } = [v, ...vehicles].find(w => !taken(w.spot)) ?? v;
    return { deck, ...spot, turn };
  };
  const out = (v, deck = 'lower') => {
    if (!rides.move(v.kind, room(v, deck))) return false;
    v.node.parent = root;
    v.node.scaling.setAll(v.own);
    v.node.rotation.x = v.node.position.y = 0; // (its height over its floor: kit/site/stand.js lifts it)
    return true;
  };
  // The small ship never stands before his eyes: see-through while the camera is in it, he before the garage's screen mostly.
  const clear = (dtMs, view) => {
    const C = TUNING.clear, [x, y, z] = shuttle.places[level], up = view ? view.y * K + floors.base - y : 0;
    const near = view && Math.abs(view.x * K - x) < C.x && Math.abs(view.z * K - z) < C.z && up > -1 && up < C.y, want = near ? C.seen : 1;
    if (seen === want) return;
    seen = want < seen ? Math.max(want, seen - dtMs / C.ms) : Math.min(want, seen + dtMs / C.ms);
    for (const mesh of shuttle.node.getChildMeshes?.() ?? []) Object.assign(mesh,
      { visibility: seen, isPickable: seen === 1 && !!(mesh.isGround || mesh.sheet) });
  };
  settle();
  return {
    kinds: KINDS, vehicles, moving, hides: kind => hides(vehicles.find(v => v.kind === kind)),
    get level() { return level; },
    get aboard() { return state().aboard; },
    holder: name => ({ shuttle: moving.shuttle, orb: moving.orb })[name]?.node,
    fit(mesh) {
      const hung = Object.values(moving).find(m => m.node === mesh.parent);
      if (hung) mesh.position.set(...hung.foot.map(v => -v));
      if (mesh.name === 'projection-lower') { lights.push(mesh); mesh.setEnabled(level === 'lower'); }
    },
    go(to) {
      if (to === level) return;
      level = to;
      settle();
      Object.values(moving).forEach(m => m.forming.start());
      vehicles.filter(v => v.node.isEnabled()).forEach(v => v.forming.start());
    },
    // While the big ship flies there is no helipad: the small ship goes with what is in it, and forms again after.
    away(on) {
      if (gone === on) return;
      gone = on;
      if (!on) shuttle.node.setEnabled(true);
      shuttle.forming[on ? 'leave' : 'start']();
      const inside = vehicles.find(v => v.kind === state().aboard);
      if (!inside) return;
      place(inside);
      if (!on) inside.forming.start();
    },
    // What is in the small ship goes with it while it flies, and is put back in its place aboard after.
    load(on) {
      loaded = on;
      vehicles.forEach(place);
    },
    // The one in the small ship drives out, or one has driven in.
    emptied() {
      const v = vehicles.find(w => w.kind === state().aboard);
      state().aboard = null;
      v.node.parent = root;
      v.node.position.y = 0;
    },
    filled(kind) {
      const v = vehicles.find(w => w.kind === kind);
      rides.move(kind, room(v, 'lower')); // (its place below is kept for it)
      state().aboard = kind;
      place(v);
    },
    // Into the small ship, and what was in it to its place; the one in it again: out.
    pick(kind, deck = 'lower') {
      const v = vehicles.find(w => w.kind === kind), was = vehicles.find(w => w.kind === state().aboard);
      if (!v || loaded || rides.busy || rides.driving === kind || site.force?.active) return false;
      if (v === was) {
        state().aboard = null;
        if (!out(v, deck)) { state().aboard = kind; return false; }
      } else {
        if (!out(v)) return false;
        state().aboard = kind;
        if (was) out(was);
      }
      for (const one of [v, was]) if (one) { place(one); one.forming.start(); }
      return true;
    },
    // A board is put away: what stood on it is beamed down to the garage.
    clear({ x0, x1, z0, z1 }) {
      for (const v of vehicles) {
        const { x, z } = v.node.position;
        if (state().aboard !== v.kind && !riding(v) && rides.deck(v.kind) === 'upper' && x > x0 && x < x1 && z > z0 && z < z1) out(v);
      }
    },
    // A tap on the one in the small ship: up here he walks to the ramp, gets in and backs it out (the trailer is only set down there); below it
    // is beamed back to its place.
    gesture(g) {
      if (rides.busy) return true;
      const v = vehicles.find(w => w.kind === state().aboard);
      if (!v || loaded || rides.driving || !['tap', 'doubleTap', 'hold'].includes(g.type)) return false;
      if (!finds(v, g)) return false;
      if (g.type === 'hold') return true;
      if (level === 'lower' || v.kind === 'trailer') this.pick(v.kind, level);
      else {
        const at = ([x, z]) => ({ x: (shuttle.places.upper[0] + x) / K, z: (shuttle.places.upper[2] + z) / K });
        site.walker.goTo(at(TUNING.small.ramp), () => state().aboard === v.kind && rides.getIn(v.kind), [at(TUNING.small.stairs)]);
      }
      return true;
    },
    // view: where the camera is, in units.
    update(dtMs, view = null) {
      clear(dtMs, view);
      vehicles.forEach(place);
      for (const { forming } of [...Object.values(moving), ...vehicles]) forming.update(dtMs);
    },
  };
}
