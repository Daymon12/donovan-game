// Rank-five hens ride in the jeep or its trailer; their younger flock chases the trailer on foot.
import { chickenRank, LEADER_RANK } from '../../core/chickens.js';
import { boardShipChicken, letChickenRoam } from '../../core/home.js';
import { JEEP_CHICKEN } from '../../core/save.js';
import { makeHen } from '../../kit/hen.js';
import { placeJeepChicken, SIZE } from '../../kit/jeep.js';
import { modelRoot, place } from '../../kit/paint.js';
import { TUNING } from './tuning.js';

const T = TUNING.trailer, OWN = JEEP_CHICKEN.id;
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const seatID = who => who === OWN ? 'hen' : who;

function makeTrailer(scene, jeep) {
  const node = modelRoot('chicken-trailer', scene), M = BABYLON.MeshBuilder;
  node.parent = jeep;
  node.position.z = -SIZE.rear / jeep.scaling.z - T.offset;
  const wood = node.material('#a98354'), metal = node.material('#626e58'), tyre = node.material('#292b27');
  const box = (name, w, h, d, mat, x, y, z) => place(M.CreateBox(name, { width: w, height: h, depth: d }, scene), mat, node, x, y, z);
  box('trailer-bed', 57, 4, 62, wood, 0, 12, 0);
  box('drawbar', 7, 4, 27, metal, 0, 10, 40);
  for (const x of [-28, 28]) box('trailer-side', 3, 16, 62, metal, x, 20, 0);
  for (const z of [-30, 30]) box('trailer-end', 56, 12, 3, metal, 0, 18, z);
  const wheels = [-31, 31].map(x => {
    const wheel = M.CreateCylinder('trailer-wheel', { diameter: 22, height: 8, tessellation: 12 }, scene);
    place(wheel, tyre, node, x, 11, 0).rotation.z = Math.PI / 2;
    return wheel;
  });
  return { node, wheels };
}

export function createJeepFlock(scene, s, game) {
  const { jeep, seats } = s.jeepKit, { save, followers, station } = s;
  const trailer = makeTrailer(scene, jeep);
  const riding = new Map(), behind = new Map();
  let previous = { x: jeep.position.x, z: jeep.position.z }, driven = 0;
  const hen = who => save.chickens.find(c => c.id === who);
  const veteran = who => chickenRank(hen(who)) === LEADER_RANK;
  const tail = () => {
    const yaw = jeep.rotation.y, d = -trailer.node.position.z * jeep.scaling.z + 21;
    return { x: jeep.position.x - Math.sin(yaw) * d, z: jeep.position.z - Math.cos(yaw) * d };
  };
  const trailerIDs = () => [...riding].filter(([, r]) => r.trailer).map(([who]) => who);
  const riders = () => [...riding.keys(), ...(seats.seatOf('hen') && !riding.has(OWN) ? [OWN] : [])];

  function board(who, inTrailer) {
    const previous = riding.get(who);
    const loaded = trailerIDs();
    if (inTrailer && !previous?.trailer && loaded.length >= T.capacity) {
      const young = veteran(who) && loaded.find(id => !veteran(id));
      if (!young) return false;
      remove(young);
      followers.add(young, tail());
    }
    if (previous) {
      if (previous.trailer !== inTrailer) previous.hop = 0;
      previous.trailer = inTrailer;
      return true;
    }
    followers.remove(who);
    riding.set(who, { trailer: inTrailer, node: makeHen(scene, hen(who)), hop: 0 });
    return true;
  }

  function remove(who) {
    riding.get(who)?.node.dispose();
    riding.delete(who);
    behind.delete(who);
  }

  function unload() {
    const at = tail();
    for (const who of [...riding.keys()]) {
      remove(who);
      if (who !== OWN) followers.add(who, at);
    }
    behind.clear();
    s.jeepKit.settle();
  }

  function loadLeaders(at) {
    const who = save.hands?.who;
    if (veteran(who) && letChickenRoam(save, at, { station })) {
      followers.add(who, at);
      s.cargo.refresh();
      game.keep();
    }
    const nearby = followers.nodes().filter(n => veteran(n.who) && distance(n.position, at) < T.boardReach).map(n => n.who);
    for (const who of [...trailerIDs().filter(veteran), ...nearby]) {
      const c = hen(who);
      const seat = seats.board(seatID(c.id), { kind: 'chicken', rank: chickenRank(c), trained: c.soldier });
      if (!seat) board(c.id, true);
      else if (c.id === OWN) { remove(OWN); followers.remove(OWN); s.jeepKit.settle(); }
      else board(c.id, false);
    }
  }

  function chase(c, node, at, moving, dt) {
    const gap = distance(node.position, at);
    if (gap < T.hopReach && !moving && board(c.id, true)) return;
    const time = moving && gap > T.far ? (behind.get(c.id) ?? 0) + dt : 0;
    behind.set(c.id, time);
    if (time >= T.giveUpMs) {
      delete c.roam.leader;
      behind.delete(c.id);
      const away = Math.atan2(node.position.x - at.x, node.position.z - at.z);
      const escape = [0, Math.PI / 3, -Math.PI / 3, Math.PI / 2, -Math.PI / 2].map(turn => ({
        x: node.position.x + Math.sin(away + turn) * T.far, z: node.position.z + Math.cos(away + turn) * T.far,
      })).find(p => !s.blockers.blocked(p.x, p.z));
      followers.sendTo(c.id, escape, null, { pace: TUNING.follow.run, scared: true });
      game.keep();
      return;
    }
    followers.guide(c.id, gap > T.hopReach ? at : null, { pace: gap > T.far ? T.catchUp : T.trot, scared: moving });
  }

  function pose(dt) {
    for (const [who, r] of riding) {
      if (r.trailer) {
        const i = trailerIDs().indexOf(who);
        r.node.parent = trailer.node;
        r.node.scaling.setAll(0.67);
        r.node.position.set(i % 2 ? 14 : -14, 14, 20 - Math.floor(i / 2) * 18);
      } else {
        const seat = seats.seatOf(seatID(who));
        if (seat) placeJeepChicken(jeep, r.node, seat);
      }
      const c = hen(who);
      if (c.roam) Object.assign(c.roam, tail());
      r.hop = Math.min(T.hopMs, r.hop + dt);
      r.node.position.y += Math.sin(r.hop / T.hopMs * Math.PI) * T.hopHeight;
    }
  }

  return {
    inTrailer: who => riding.get(who)?.trailer === true,
    riding: riders,
    overflow(rider) {
      const who = rider.who === 'hen' ? OWN : rider.who;
      return veteran(who) && board(who, true);
    },
    update(dt) {
      const travel = distance(previous, jeep.position), at = tail(), moving = dt > 0 && travel / dt > T.boardSpeed;
      previous = { x: jeep.position.x, z: jeep.position.z };
      trailer.node.setEnabled(!s.jeepKit.park.inside && !s.jeepKit.park.busy);
      for (const wheel of trailer.wheels) wheel.rotation.x += travel / 11;
      if (!s.jeepKit.driving) { if (driven) unload(); driven = 0; return; }
      driven += dt;
      if (!moving && !s.jeepKit.park.busy && !s.loading?.busy) loadLeaders(jeep.position);
      jeep.henAt(seats.seatOf('hen'));
      const leaderRides = who => riding.has(who) || !!seats.seatOf(seatID(who));
      for (const c of save.chickens) {
        const node = followers.node(c.id);
        if (node && c.roam?.leader && leaderRides(c.roam.leader)) chase(c, node, at, moving, dt);
      }
      pose(dt);
    },
    boardShip(who) {
      if (!boardShipChicken(save, game.lists, who, station)) return false;
      followers.remove(who);
      if (seats.seatOf(seatID(who))) seats.leave(seatID(who));
      remove(who);
      s.jeepKit.settle();
      return true;
    },
    leaveBehind(who) {
      const at = tail();
      if (who === OWN) letChickenRoam(save, at, { who, fromJeep: true, station });
      if (seats.seatOf(seatID(who))) seats.leave(seatID(who));
      remove(who);
      followers.add(who, at);
      s.jeepKit.settle();
    },
  };
}
