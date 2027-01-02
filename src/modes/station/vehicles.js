// The garage's vehicles: the site's own jeep (the UTV), hover bike, tractor and trailer (kit/site), which he gets in, drives, gets off, hitches
// and lifts here just as anywhere, on both decks: on their floors, up and down the stairs, never over an edge, through a wall or under a roof.
// Each stays where it is left, on the deck it is on (parked.decks). On the top deck the one in the small ship is driven out backwards down
// its ramp by itself when he gets in, and one driven up to the ramp drives itself in, when the hold is empty; then he stands at its foot.
// createVehicles(s (the station's parts), K, kept (the station's record of the garage)) gives { list ({ kind, node, own (its scale), spot,
// turn, floor() }), deck(kind), move(kind, { deck, x, z, turn }) (false: not now), free(kind) (let go of what it is hitched to), driving (the kind he
// is in, or null), busy (one drives itself), getIn(kind) (he is at the ramp: in, and out it backs), before(), after(dtMs) (round the site's own
// update), room(x, z, heading, box) }. s.garage.aboard is the one in the small ship.
import { STEP } from '../../kit/collide.js';
import { SIZE } from '../../kit/jeep.js';
import { placeCruiser } from '../../core/cruiser.js';
import { placeJeep } from '../../core/home.js';
import { outOfTrailer, placeTractor, tractorIn } from '../../core/tractor.js';
import { placeTrailer } from '../../core/trailer.js';
import { KINDS } from './store.js';
import { TUNING } from './tuning.js';

const G = TUNING.garage;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export function createVehicles(s, K, kept) {
  const { site, floors, player } = s, { station, save, jeepKit, cruiser, tractor, trailer } = site, { decks } = kept;
  const kits = { jeep: jeepKit, cruiser, tractor }, nodes = { jeep: jeepKit.jeep, cruiser: cruiser.node, tractor: tractor.node, trailer: trailer.node };
  const own = jeepKit.jeep.scaling.x;
  const list = KINDS.map(kind => {
    const { x, z, turn } = G.spots[kind], spot = { x: x / K, z: z / K };
    return { kind, node: nodes[kind], own: kind === 'cruiser' ? cruiser.node.scaling.x : own, spot, turn, floor: () => s.standAt('lower', spot.x, spot.z) };
  });
  const inTrailer = () => !!tractorIn(station.trailer);
  const deck = kind => (kind === 'trailer' && trailer.towing() ? decks.jeep : kind === 'tractor' && inTrailer() ? deck('trailer') : decks[kind]);
  const driving = () => Object.keys(kits).find(kind => kits[kind].driving) ?? null;
  const write = { jeep: at => placeJeep(save, { at: 'floor', ...at }, station), cruiser: at => placeCruiser(save, station, at),
    tractor: at => placeTractor(save, station, at), trailer: at => placeTrailer(save, station, { hitched: false, at }) };
  let was = null, path = null, leaving = null; // (was: what he drove before this frame; path: one drives itself; leaving: it is in, he gets off)
  const free = kind => {
    if ((kind === 'jeep' || kind === 'trailer') && trailer.towing()) trailer.hitch();
    if (kind === 'tractor' && inTrailer()) outOfTrailer(save, station, { ...list[2].spot, turn: list[2].turn });
  };
  const move = (kind, { deck: to, x, z, turn }) => {
    if (driving() === kind || (kind === 'trailer' && driving() === 'tractor' && inTrailer())) return false;
    free(kind);
    decks[kind] = to;
    write[kind]({ x, z, turn });
    if (kind === 'jeep') {
      jeepKit.park.leaveSquare();
      jeepKit.drive.place(x, z, turn);
    }
    return true;
  };
  // Nothing of it over an edge, in the small ship or under a roof: from its middle to each corner no step is too high for him either.
  const room = (x, z, heading, { half, front, rear }) => {
    if (path || leaving) return true;
    const c = Math.cos(heading), t = Math.sin(heading), { level } = s, n = Math.ceil(Math.hypot(half, front, rear) * K / 0.2);
    return [[-half, -rear], [half, -rear], [-half, front], [half, front], [0, front], [0, -rear]].every(([u, v]) => {
      let y = null;
      for (let i = 0; i <= n; i++) {
        const k = i / n, px = x + (c * u + t * v) * k, pz = z + (c * v - t * u) * k, q = floors.at(level, px, pz);
        if (!q || q.solid || floors.inShip(level, px, pz) || floors.roofed(level, px, pz)) return false;
        if (level === 'upper' && s.boards.spotAt(px, pz) >= 0 && !s.boards.at(px, pz)) return false; // (no board out there)
        const h = s.standAt(level, px, pz);
        if (y !== null && Math.abs(h - y) > STEP) return false;
        y = h;
      }
      return true;
    });
  };
  const ship = () => s.garage.moving.shuttle.places.upper;
  const along = x => ({ x: (ship()[0] + x) / K, z: ship()[2] / K }); // (on the line through the small ship and its ramp)
  const start = (kind, to, done) => { path = { kind, to, done }; kits[kind].drive.halt(); };
  // Driven to the foot of the ramp, its nose to it: it goes in by itself.
  const atRamp = kind => {
    const { x, z } = nodes[kind].position, { near, aside, straight } = G.ramp, d = (x - along(0).x) * K;
    return !path && !leaving && s.level === 'upper' && s.garage.aboard === null && s.small.state === 'parked' && !trailer.towing()
      && d > near[0] && d < near[1] && Math.abs(z - along(0).z) * K < aside && Math.abs(wrap(nodes[kind].rotation.y - Math.PI / 2)) < straight;
  };
  const follow = dtMs => {
    const { kind, to, done } = path, node = nodes[kind], { drive } = kits[kind], { x, z } = node.position;
    const dx = to.x - x, dz = to.z - z, far = Math.hypot(dx, dz), step = Math.min(far, G.ramp.speed / K * dtMs / 1000);
    const left = wrap(Math.PI / 2 - node.rotation.y);
    const turn = node.rotation.y + Math.sign(left) * Math.min(Math.abs(left), dtMs / 600);
    if (far > step) return void drive.place(x + dx / far * step, z + dz / far * step, turn);
    drive.place(to.x, to.z, Math.PI / 2);
    path = null;
    done();
  };
  const foot = () => {
    const { x, z } = along(TUNING.small.ramp[0]);
    player.position.set(x, s.standAt('upper', x, z), z);
    player.rotation.y = -Math.PI / 2;
  };
  const save1 = kind => { // (he got off: it stays there)
    const { position: { x, z }, rotation } = nodes[kind];
    decks[kind] = s.level;
    write[kind]({ x, z, turn: rotation.y });
    site.sound?.drum?.(true, 0.2);
    s.kept();
  };
  // On stairs it stands on what is under its front and its back, and tips with them.
  const heights = new Map();
  const ends = kind => {
    const { position: { x, z }, rotation: { y } } = nodes[kind], on = deck(kind), r = G.ends / K, sin = Math.sin(y) * r, cos = Math.cos(y) * r;
    return [s.standAt(on, x + sin, z + cos), s.standAt(on, x - sin, z - cos)];
  };
  const stands = kind => () => heights.get(kind) ?? s.standAt(deck(kind), nodes[kind].position.x, nodes[kind].position.z);
  const ride = (kind, dtMs) => {
    const [front, rear] = ends(kind), want = (front + rear) / 2, now = heights.get(kind) ?? want, most = G.climb / K * dtMs / 1000;
    const y = Math.abs(want - now) > 2 / K ? want : now + Math.max(-most, Math.min(most, want - now)); // (beamed to the other deck: at once)
    heights.set(kind, y);
    if (kind === 'jeep' && !trailer.towing()) {
      const tip = -Math.atan2(front - rear, 2 * G.ends / K), tilt = nodes.jeep.rotation;
      tilt.x += Math.max(-dtMs / 400, Math.min(dtMs / 400, tip - tilt.x));
    }
  };
  for (const { kind, node } of list) node.stands = stands(kind);
  player.stands = () => stands(driving() ?? 'jeep')(); // (only asked while he rides the bike)
  return {
    list, deck, move, free, room,
    get driving() { return driving(); },
    get busy() { return !!path || !!leaving; },
    get passing() { return !!leaving; }, // (he gets off in the hold, where there is no room to)
    get under() { return !!was || !!driving(); },
    getIn(kind) {
      const kit = kits[kind];
      if (!kit || path) return false;
      decks[kind] = 'upper';
      const at = along(G.ramp.hold);
      kit.drive.place(at.x, at.z, Math.PI / 2);
      if (kit.board() === false) return false;
      s.garage.emptied();
      start(kind, along(G.ramp.out), () => {});
      return true;
    },
    before() {
      was = driving();
      if (was) decks[was] = s.level;
      if (was && atRamp(was)) start(was, along(G.ramp.hold), () => { leaving = was; });
    },
    after(dtMs) {
      if (path) follow(dtMs);
      for (const { kind } of list) ride(kind, dtMs);
      if (trailer.towing()) decks.trailer = decks.jeep;
      const now = driving();
      if (leaving && now) return void kits[leaving].leave();
      if (leaving) {
        s.garage.filled(leaving);
        foot();
        leaving = null;
        s.kept();
      } else if (was && !now && !(was === 'tractor' && inTrailer())) save1(was);
      if (was && !now) player.position.y = s.standAt(s.level, player.position.x, player.position.z);
    },
  };
}
