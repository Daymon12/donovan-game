// Rank-five hens ride in the jeep or its trailer; their younger flock chases the trailer on foot.
import { chickenRank, LEADER_RANK } from '../../core/chickens.js';
import { boardShipChicken, letChickenRoam, returnJeepChicken } from '../../core/home.js';
import { stowTrailerRig, trailerFitsShip, unloadTrailerRig } from '../../core/trailer.js';
import { JEEP_CHICKEN } from '../../core/save.js';
import { makeHen } from '../../kit/hen.js';
import { placeJeepChicken } from '../../kit/jeep.js';
import { TUNING } from './tuning.js';
import { escapePoint } from './solids.js';

const T = TUNING.trailer, OWN = JEEP_CHICKEN.id;
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const seatID = who => who === OWN ? 'hen' : who;

export function createJeepFlock(scene, s, game) {
  const { jeep, seats } = s.jeepKit, { save, followers, station } = s;
  const trailer = s.trailer;
  const riding = new Map(), behind = new Map();
  const stowed = new Map();
  let previous = { x: jeep.position.x, z: jeep.position.z }, driven = 0;
  const hen = who => save.chickens.find(c => c.id === who);
  const veteran = who => chickenRank(hen(who)) === LEADER_RANK;
  const tail = () => trailer.towPoint(21);
  const trailerIDs = () => [...riding].filter(([, r]) => r.trailer).map(([who]) => who);
  const riders = () => [...riding.keys(), ...(seats.seatOf('hen') && !riding.has(OWN) ? [OWN] : [])];
  const seatedVeterans = () => ['gunner', 'passenger', 'driver'].map(seat => seats.rider(seat))
    .filter(r => r?.kind === 'chicken' && r.rank === LEADER_RANK).map(r => r.who === 'hen' ? OWN : r.who);

  function board(who, inTrailer) {
    if (inTrailer && !trailer.towing()) return false;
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

  // He gets in holding a chicken: it jumps in too, onto the gun when that is free, else the passenger seat (S202).
  function rideHeld() {
    const who = save.hands?.who;
    if (!who) return;
    if (who === OWN) {
      if (!returnJeepChicken(save, station)) return;
      s.jeepKit.settle();
    } else {
      if (!letChickenRoam(save, jeep.position, { station })) return;
      const c = hen(who);
      if (seats.board(who, { kind: 'chicken', trained: c.soldier, rank: chickenRank(c), gun: true })) board(who, false);
      else if (!board(who, true)) followers.add(who, tail());
      pose(0);
    }
    s.cargo.refresh();
    game.keep();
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
    if (gap < T.hopReach && !moving && trailer.hopIn(c.id)) { followers.remove(c.id); return; }
    const time = moving && gap > T.far ? (behind.get(c.id) ?? 0) + dt : 0;
    behind.set(c.id, time);
    if (time >= T.giveUpMs) {
      delete c.roam.leader;
      behind.delete(c.id);
      const escape = escapePoint(node.position, at, T.far, p => !s.blockers.blocked(p.x, p.z));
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

  function poseStowed() {
    const crew = save.ship.jeep?.crew ?? [];
    crew.forEach((who, i) => {
      if (!stowed.has(who)) {
        const node = makeHen(scene, hen(who));
        node.kind = null;
        stowed.set(who, node);
      }
      placeJeepChicken(jeep, stowed.get(who), i === 0 ? 'gunner' : 'passenger');
    });
  }

  return {
    rideHeld,
    inTrailer: who => riding.get(who)?.trailer === true || trailer.hasChicken(who),
    riding: riders,
    overflow(rider) {
      const who = rider.who === 'hen' ? OWN : rider.who;
      return veteran(who) && board(who, true);
    },
    update(dt) {
      const travel = distance(previous, jeep.position), at = tail(), moving = dt > 0 && travel / dt > T.boardSpeed;
      previous = { x: jeep.position.x, z: jeep.position.z };
      if (save.ship.trailer) return poseStowed();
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
    fitsShip: staged => (!staged && !trailer.towing()) || trailerFitsShip(save, station, seatedVeterans(), staged),
    stowRig() {
      const crew = seatedVeterans();
      if (!stowTrailerRig(save, station, crew)) return;
      for (const who of crew) remove(who);
      driven = 0;
    },
    prepareRig() {
      if (trailer.towing()) for (const who of trailerIDs()) this.leaveBehind(who);
    },
    rollOut() {
      const crew = unloadTrailerRig(save, station);
      for (const node of stowed.values()) node.dispose();
      stowed.clear();
      for (const who of crew) {
        if (who === OWN) hen(who).at = 'jeep';
        else {
          const p = tail();
          Object.assign(hen(who), { at: 'station', roam: { station: station.id, ...p } });
          followers.add(who, p);
        }
      }
      s.jeepKit.settle();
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
