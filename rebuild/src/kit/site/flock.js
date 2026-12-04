// The station adapts Chicken Planet's flocks: rank-five hens lead up to five young chickens, even when carried.
import { FLOCK_LIMIT, joinsFlock, leadsFlock } from '../../core/chickens.js';
import { letChickenRoam, penWalkingChicken, returnJeepChicken, takeWalkingChicken } from '../../core/home.js';
import { escapePoint, inPen } from './solids.js';
import { TUNING } from './tuning.js';

const T = TUNING.follow;
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const point = ({ x, z }) => ({ x, z });

function shortOf(from, target, gap) {
  const length = distance(from, target);
  if (length <= gap) return null;
  return { x: target.x + (from.x - target.x) * gap / length, z: target.z + (from.z - target.z) * gap / length };
}

export function createFlock(s, game, rand = Math.random) {
  const { save, station, player, followers, pen, layout } = s;
  const rests = new Map();
  let previous = point(player.position), standing = T.settleMs, walking = 0, time = 0;
  const hen = who => save.chickens.find(c => c.id === who);
  const loose = () => save.chickens.filter(c => c.at === 'station' && c.roam?.station === station.id);
  for (const c of loose()) if (!c.roam.inside) followers.add(c.id, c.roam); // (one inside a building, at school, is not seen)

  const wander = (who, from, anchor = from) => {
    if ((rests.get(who) ?? 0) > time) return;
    rests.set(who, time + T.roamMs * (0.65 + rand()));
    const angle = rand() * 2 * Math.PI, radius = T.roamR * (0.35 + rand() * 0.65);
    const at = { x: anchor.x + Math.sin(angle) * radius, z: anchor.z + Math.cos(angle) * radius };
    const safe = inPen(at, layout) === inPen(from, layout) && !s.blockers.blocked(at.x, at.z);
    followers.guide(who, safe ? at : null, { pace: TUNING.hen.speed });
  };

  const home = (who, at) => {
    if (!penWalkingChicken(save, who, station)) return false;
    followers.remove(who);
    pen.sync(station.pen, at);
    s.jeepKit.settle();
    game.keep();
    return true;
  };

  function recruit(leader, at, young) {
    const candidates = pen.nodes().filter(n => joinsFlock(hen(n.who)) && distance(n.position, at) <= T.recruit)
      .sort((a, b) => distance(a.position, at) - distance(b.position, at));
    const before = young.length;
    for (const node of candidates.slice(0, FLOCK_LIMIT - young.length)) {
      const from = point(node.position);
      if (!letChickenRoam(save, from, { who: node.who, leader, station })) continue;
      followers.add(node.who, from);
      young.push(hen(node.who));
    }
    if (young.length === before) return;
    pen.sync(station.pen);
    game.keep();
  }

  function guideYoung(young, lead, index) {
    const from = followers.node(young.id)?.position, at = lead.at;
    if (!from) return;
    const ready = lead.suspended || walking >= T.lagMs + index * T.staggerMs;
    if (lead.pen && inPen(from, layout) && home(young.id, from)) return;
    if (!at || (!lead.suspended && !lead.pen && standing >= T.settleMs)) return wander(young.id, from, at ?? from);
    if (!lead.pen && !ready) return followers.guide(young.id, null);
    rests.delete(young.id);
    const near = distance(from, player.position);
    const scared = lead.held && near < T.shy;
    const gap = T.gap + (scared ? T.spread : 0) + index * T.spread;
    let to = shortOf(from, at, lead.pen ? 0 : gap);
    if (scared && !to && near > 0 && !inPen(from, layout)) {
      const d = T.shy + T.spread;
      to = { x: at.x + (from.x - player.position.x) * d / near, z: at.z + (from.z - player.position.z) * d / near };
    }
    if (to && s.blockers.blocked(to.x, to.z)) to = shortOf(from, at, gap);
    followers.guide(young.id, to, { scared, pace: scared || lead.suspended ? T.run : T.catchUp });
  }

  function guideLeader(who, lead) {
    const { at, held, pen: inCoop } = lead;
    if (!at || inCoop) return;
    if (held || lead.suspended || s.aboard || s.jeepKit.driving || s.cargo.forcing || followers.sent(who)) return;
    if (inPen(at, layout) && inPen(player.position, layout) && home(who, at)) return;
    if (standing >= T.settleMs && distance(at, player.position) <= T.roamR + T.gap) return wander(who, at, player.position); // (caught up, B52)
    rests.delete(who);
    const coop = inPen(at, layout) !== inPen(player.position, layout);
    followers.guide(who, coop ? player.position : shortOf(at, player.position, T.gap));
  }

  function update(dt) {
    time += dt;
    const moving = distance(previous, player.position) > 0.01 && !s.aboard && !s.jeepKit.driving && !s.cargo.forcing;
    previous = point(player.position);
    const stopped = !moving && standing < T.settleMs && standing + dt >= T.settleMs;
    if (moving) { walking += dt; standing = 0; }
    else if ((standing += dt) >= T.settleMs) walking = 0;

    const active = new Map();
    for (const c of save.chickens.filter(c => leadsFlock(c) && !c.roam?.pen)) {
      const carries = c.id === save.hands?.who && !s.aboard && !s.jeepKit.driving;
      const floating = carries && s.cargo.forcing ? s.cargo.nodes().find(n => n.kind === 'held') : null;
      const held = carries && !floating;
      const walkingHen = followers.node(c.id), penHen = pen.nodes().find(n => n.who === c.id);
      const at = floating?.position ?? (held ? player.position : walkingHen?.position ?? penHen?.position);
      active.set(c.id, { held, suspended: !!floating, pen: !!penHen, at });
    }
    const roaming = loose();
    for (const [who, lead] of active) {
      const young = roaming.filter(c => c.roam.leader === who);
      if (lead.at && !lead.pen && (moving || lead.suspended) && young.length < FLOCK_LIMIT) recruit(who, lead.at, young);
      guideLeader(who, lead);
      young.forEach((c, i) => guideYoung(c, lead, i));
    }
    for (const c of loose()) {
      const at = followers.node(c.id)?.position;
      if (!at) continue;
      if (!c.roam.pen && !active.has(c.id) && !active.has(c.roam.leader)) wander(c.id, at); // (a planet's pen guides its own, S316)
      Object.assign(c.roam, point(at));
    }
    if (stopped && roaming.length) game.keep();
  }

  const putDown = (at, leader) => {
    const who = save.hands?.who;
    if (!letChickenRoam(save, at, { leader, station })) return false;
    followers.add(who, at);
    return true;
  };

  return {
    update,
    putDown,
    scare(who) {
      if (pen.scare(who, player.position)) return;
      const node = followers.node(who);
      if (!node) return;
      const at = node.position;
      const next = escapePoint(at, player.position, T.shy, p => !s.blockers.blocked(p.x, p.z));
      followers.sendTo(who, next, null, { pace: T.run, scared: true });
    },
    take(who) {
      const onGun = s.jeepKit.jeep.hen?.who === who && s.jeepKit.jeep.henSeat && !s.jeepKit.driving && !s.jeepKit.park.busy;
      if (!(followers.has(who) || onGun) || !takeWalkingChicken(save, who, station)) return false;
      followers.remove(who);
      s.jeepKit.settle();
      return true;
    },
    release() {
      const who = save.hands?.who, at = player.position;
      return leadsFlock(hen(who)) && !inPen(at, layout) && !s.blockers.blocked(at.x, at.z) && putDown(at);
    },
    returnToJeep(at = null) {
      const who = save.hands?.who;
      if (!returnJeepChicken(save, station)) return false;
      if (at) followers.add(who, at);
      s.jeepKit.settle();
      return true;
    },
  };
}
