// The station adapts Chicken Planet's flocks: rank-five hens lead up to five young chickens, even while the Force holds the leader.
import { FLOCK_LIMIT, joinsFlock, leadsFlock } from '../../core/chickens.js';
import { joinLeader, letChickenRoam, returnJeepChicken, takeWalkingChicken } from '../../core/home.js';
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
  const { save, station, player, followers } = s;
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
    const safe = penAt(at) === penAt(from) && !s.blockers.blocked(at.x, at.z) && (s.stays?.(from, at) ?? true); // (s.stays: a place's own, G34)
    followers.guide(who, safe ? at : null, { pace: TUNING.hen.speed });
  };

  // A pen the place keeps (s.pens, chicken planet's, modes/farm/coop.js): the one at is inside of, or null; and who goes to live in it.
  const penAt = at => s.pens?.at(at) ?? null;
  const home = (who, pen) => {
    if (!s.pens.enter(who, pen)) return false;
    rests.delete(who);
    game.keep();
    return true;
  };

  const knows = (a, b) => s.sees?.(a, b) ?? true; // (not through a shut wall)

  // Young chickens walking loose near a leader come along with it.
  function recruit(leader, at, young) {
    const near = c => distance(followers.node(c.id)?.position ?? c.roam, at);
    const candidates = loose().filter(c => !s.still?.(c.roam.x, c.roam.z) && knows(c.roam, at))
      .filter(c => !c.roam.pen && !c.roam.inside && !c.roam.leader && joinsFlock(c) && near(c) <= T.recruit)
      .sort((a, b) => near(a) - near(b));
    const before = young.length;
    for (const c of candidates.slice(0, FLOCK_LIMIT - young.length)) if (joinLeader(save, c.id, leader, station)) young.push(c);
    if (young.length > before) game.keep();
  }

  function guideYoung(young, lead, index) {
    const from = followers.node(young.id)?.position, at = lead.at;
    if (!from || s.still?.(from.x, from.z)) return;
    const ready = lead.suspended || walking >= T.lagMs + index * T.staggerMs;
    if (!at || !knows(from, at)) return wander(young.id, from);
    if (!lead.suspended && standing >= T.settleMs) return wander(young.id, from, at);
    if (!ready) return followers.guide(young.id, null);
    rests.delete(young.id);
    const near = distance(from, player.position);
    const scared = lead.held && near < T.shy;
    const gap = T.gap + (scared ? T.spread : 0) + index * T.spread;
    let to = shortOf(from, at, gap);
    if (scared && !to && near > 0) {
      const d = T.shy + T.spread;
      to = { x: at.x + (from.x - player.position.x) * d / near, z: at.z + (from.z - player.position.z) * d / near };
    }
    if (to && s.blockers.blocked(to.x, to.z)) to = shortOf(from, at, gap);
    followers.guide(young.id, to, { scared, pace: scared || lead.suspended ? T.run : T.catchUp });
  }

  // Walked into a pen with him, a leader stays there, and its young go in with it, as many as it has room for.
  function guideLeader(who, lead, young) {
    const { at, held } = lead;
    if (!at || (!held && s.still?.(at.x, at.z))) return;
    if (held || lead.suspended || s.aboard || s.jeepKit.driving || s.cargo.forcing || followers.sent(who)) return;
    if (!knows(at, player.position)) return wander(who, at);
    const pen = penAt(at);
    if (pen && penAt(player.position) === pen && home(who, pen)) return young.forEach(c => home(c.id, pen));
    if (standing >= T.settleMs && distance(at, player.position) <= T.roamR + T.gap) return wander(who, at, player.position); // (caught up, B52)
    rests.delete(who);
    const coop = pen !== penAt(player.position);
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
    for (const c of save.chickens.filter(c => leadsFlock(c) && !c.roam?.pen && !s.patrol?.has(c))) {
      const carries = c.id === save.hands?.who && !s.aboard && !s.jeepKit.driving;
      const floating = carries && s.cargo.forcing ? s.cargo.nodes().find(n => n.kind === 'held') : null;
      const held = carries && !floating;
      const walkingHen = followers.node(c.id);
      const at = floating?.position ?? (held ? player.position : walkingHen?.position);
      active.set(c.id, { held, suspended: !!floating, at });
    }
    const roaming = loose();
    for (const [who, lead] of active) {
      const young = roaming.filter(c => c.roam.leader === who);
      if (lead.at && (moving || lead.suspended) && young.length < FLOCK_LIMIT) recruit(who, lead.at, young);
      guideLeader(who, lead, young);
      young.filter(c => !c.roam.pen).forEach((c, i) => guideYoung(c, lead, i));
    }
    for (const c of loose()) {
      const at = followers.node(c.id)?.position;
      if (!at || s.still?.(at.x, at.z)) continue;
      if (!c.roam.pen && !s.patrol?.has(c) && !active.has(c.id) && !active.has(c.roam.leader)) wander(c.id, at); // (a planet's pen guides its own, S316)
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
    take(who) {
      const inJeep = s.jeepKit.jeep.hen?.who === who && s.jeepKit.jeep.henSeat && !s.jeepKit.driving && !s.jeepKit.park.busy;
      if (!(followers.has(who) || inJeep) || !takeWalkingChicken(save, who, station)) return false;
      followers.remove(who);
      s.jeepKit.settle();
      return true;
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
