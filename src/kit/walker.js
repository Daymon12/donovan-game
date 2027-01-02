// Walking (tap-to-go, S81): moves a node over the ground toward a point at a steady speed, turning to face where it
// goes, swinging a person's arms and legs, and calling arrive() on getting there. Running into things is a distance
// check (touches), so "carry a crate into the ship" works the same everywhere. The jetpack lifts while it is on (and
// the player flies toward the goal; kit/controls/actions.js addJetpack says when). It cuts out at jetHeight above the
// spot it was lit from (S102): it sputters (the flame spits and flickers while they start to sink), then cuts out, and it
// lights again only once they are on the ground (S107). Every fall speeds up like gravity: quick, never a float.
// Blockers (kit/collide.js, S104) stop them: straight on, else slide along x, else along z;
// a goal inside a solid (the ship) counts as reached as soon as they are touching it. The jetpack also builds
// speed: up to double the walking speed, gradually while it burns (S116). goTo can route through waypoints.
// Floors above the ground (S125): the blockers say how high the floor is under them (floorAt), so they walk up stairs and
// land on a pad or a deck instead of the ground. A ladder ({ at, base, edge, top, bottom, height, r, face,
// and low, the height of its foot when that is not the ground }) takes them
// up or down: running into its foot (or the jetpack into its side) climbs up, running into its top edge climbs down.
import { swing, hover, HEIGHT } from './person.js';
import { aiming, createPush, sideways, turnToward } from './gait.js';
import { createDodge } from './dodge.js';

export const TUNING = Object.freeze({ speed: 0.22, reach: 6, jetLift: 0.12, jetHeight: 180, touch: 70,
  gravity: 0.0018, fallMax: 1.1, sputterMs: 700, sputterThrust: 0.75, jetSpeed: 2, jetRampMs: 800, jetCoastMs: 3000, jetDropMs: 400,
  climbSpeed: 0.1, climbFast: 1.6, hopMs: 450,
  carrySpeed: 2, carryRampMs: 300, carryHeight: 45, // (carrying with the Force: he hovers along, with no cut-off)
  riseSpeed: 0.3, // (going up to look down from above; he drops down again like a rock)
  // He climbs there as one motion: settle, how softly he comes to the height he is to be at (his speed for each unit still to go); rouse,
  // how quickly he takes on a new speed (both a ms).
  settle: 0.006, rouse: 0.024 });

export function createWalker(node, { tuning = TUNING, blockers = null, ladders = [] } = {}) {
  let climbing = null, released = null, quick = false, held = false, hop = 0, wish = null; // (the ladder he is on, the one he let go of, climbing faster)
  let afterClimb = null, hovering = false, loft = 0, stood = 0; // (loft: how high he stays up, 0 for not; stood: the last floor under him)
  const hovers = () => hovering || loft > 0;
  let goal = null, pace = 1, walked = 0, jet = false, clock = 0, from = 0, spent = false, sputter = 0, fallV = 0, riseV = 0, boost = 0;
  const num = key => tuning[key] ?? TUNING[key];
  const floor = () => {
    const { x, y, z } = node.position;
    if (loft && blockers?.bottomless?.(x, z)) return stood; // (up there past an edge he keeps his height)
    return (stood = blockers?.floorAt?.(x, z, y) ?? 0);
  };
  const push = tuning.upMs ? createPush(tuning) : null; // (the player builds up speed and swings round, gait.js; a hen just goes)
  const dodge = createDodge(node, { floorAt: (x, z, y) => blockers?.floorAt?.(x, z, y) ?? 0, drop: () => blockers?.rollDrop });
  let last = null;
  const light = on => {
    jet = on;
    if (node.flame) node.flame.setEnabled(on);
  };
  // The jetpack builds speed (S116): up to jetSpeed times the walking speed, gradually while it burns. In the air after it
  // goes out they keep most of it (momentum); back on the ground it falls away quickly.
  const build = dtMs => {
    const air = node.position.y > floor(), down = air ? dtMs / num('jetCoastMs') : dtMs / num('jetDropMs');
    boost = jet ? Math.min(1, boost + dtMs / num(hovers() ? 'carryRampMs' : 'jetRampMs')) : Math.max(0, boost - down);
  };
  // The cut-off: at jetHeight above the take-off spot it starts to sputter, and when that is over the flame is out.
  const burn = () => {
    const y = node.position.y;
    if (jet && !hovers() && y - from >= tuning.jetHeight) {
      jet = false;
      spent = true;
      sputter = num('sputterMs');
    }
    if (!jet && y <= floor()) {
      spent = false;
      sputter = 0;
    }
  };
  // Sputtering: the flame spits (on for less and less of each spurt) and shrinks. Returns whether it is lit this frame.
  const spit = dtMs => {
    sputter = Math.max(0, sputter - dtMs);
    const left = sputter / num('sputterMs'), lit = sputter > 0 && (clock % 130) / 130 < 0.15 + 0.5 * left;
    if (node.flame) {
      node.flame.setEnabled(lit);
      node.flame.scaling.y = 0.4 + 0.5 * left;
    }
    return lit;
  };
  const walker = {
    node,
    // Walk to {x, z}, through the via points first (a gate); arrive() runs once on getting there (or never, if a new
    // goal replaces it or something blocks the way).
    goTo(point, arrive = null, via = []) {
      if (climbing) walker.leave(); // (a new place to go lets go of the ladder)
      wish = null;
      afterClimb = null;
      goal = { x: point.x, z: point.z, arrive, via: [...via] };
    },
    stop() {
      goal = null;
    },
    // The ground slid under him by dx, dz (S545, a hologram held in the middle of the land): he and where he is going move with it.
    shift(dx, dz) {
      node.position.x += dx;
      node.position.z += dz;
      if (last) last = { x: last.x + dx, z: last.z + dz }; // (he was not set down somewhere else: he keeps his speed, S567)
      node.explorer?.shift?.(dx, dz); // (and his legs keep running, S569)
      if (!goal) return;
      Object.assign(goal, { x: goal.x + dx, z: goal.z + dz, via: goal.via.map(v => ({ ...v, x: v.x + dx, z: v.z + dz })) });
    },
    // A dodge (kit/dodge.js): a dive roll that way (radians, as he faces), only from his feet on the floor and one at a time. Where he was going
    // to waits, and he goes on there as he comes out of it. Says whether he rolls.
    roll(way) {
      if (climbing || jet || hovers() || dodge.on || node.position.y > floor() + 1) return false;
      push?.stop();
      dodge.start(way);
      return true;
    },
    // Pace (S382, the thumbstick): k times the walking speed (below 1 creeps); the jetpack's own speed wins when faster.
    pace(k) {
      pace = k; // (the kid walks when he goes slowly and runs when he goes fast, kit/explorer.js, S422)
    },
    get walking() {
      return !!goal;
    },
    get climbing() {
      return !!climbing;
    },
    // On a ladder he can change his mind (S125): go up or down from where he is, climb faster while held, or let go (he
    // falls from there; the ladder will not grab him again until he is clear of it).
    climbWay(dir) {
      if (climbing) Object.assign(climbing, { dir, to: null });
    },
    // Climb to a height on the ladder and stop there (the top or bottom end gets him off).
    // On the way to a ladder: which height to climb to when he gets on it (he gets on by running into its foot).
    climbWish(y, then = null) {
      wish = y;
      afterClimb = then;
    },
    climbTo(y, then = null) {
      if (!climbing) return;
      climbing.to = Math.min(climbing.ladder.height, Math.max(climbing.ladder.low ?? 0, y));
      if (then) climbing.then = then;
    },
    climbFast(on) {
      quick = on;
    },
    leave() {
      if (!climbing) return;
      released = climbing.ladder;
      climbing = null;
      hop = num('hopMs'); // (he jets off: the jetpack burns a moment even if no finger is holding)
      light(true);
      from = node.position.y; // (the jetpack's top is measured from where he let go)
      spent = false;
      quick = false;
    },
    // Up the ladder from its foot, or down from its top (the same as running into it).
    climb(ladder, to = null, then = null) {
      startClimb(ladder, node.position.y >= ladder.height - 5 ? -1 : 1);
      if (then) climbing.then = then;
      if (to !== null) walker.climbTo(to);
    },
    get jetting() {
      return jet;
    },
    // Cut out at the top and not landed yet: no lighting it again.
    // How much speed the jetpack has built, 0 (walking) to 1 (full).
    get boost() {
      return boost;
    },
    get spent() {
      return spent;
    },
    // Lights unless it cut out and they have not landed yet. The take-off spot is where they last left the ground, so
    // letting go and pressing again in the air never climbs past the top.
    jetpack(on) {
      if (climbing) return;
      held = on;
      if (hovers()) return;
      if (on && !jet && node.position.y <= floor()) from = node.position.y;
      light(on && !spent);
    },
    // Carrying with the Force: on, he hovers low and goes faster (surge: how much faster than walking, so what he carries can
    // keep pace); off, the jetpack goes out unless its button is held.
    hover(on) {
      if (on === hovering || (on && climbing)) return;
      hovering = on;
      if (on) [spent, sputter] = [false, 0];
      light(hovers() || (held && !spent));
    },
    // Up on his jetpack at this height above the ground and staying there (it never runs out), or 0: he drops down on it. A place may
    // give over(x, z): may he go there, up on his jetpack, though there is no floor under it?
    over: null,
    get ground() { return floor(); },
    rise(height) {
      if (height === loft || (height && climbing)) return;
      loft = height;
      if (height) [spent, sputter] = [false, 0];
      light(hovers() || (held && !spent));
    },
    // Up there, not on the way down.
    get lofty() {
      return loft > 0;
    },
    get surge() {
      return hovers() ? boost * (num('carrySpeed') - 1) : 0;
    },
    update(dtMs) {
      const { x, z } = node.position;
      if (last && (last.x !== x || last.z !== z)) { push?.stop(); dodge.stop(); } // (he was set down somewhere else)
      step(dtMs);
      last = { x: node.position.x, z: node.position.z };
    },
  };
  // Climbing (or sinking) to a height with no sudden change of speed: how high he is after this frame.
  function climb(to, fastest, dtMs) {
    const y = node.position.y, want = Math.max(-fastest, Math.min(fastest, (to - y) * num('settle')));
    riseV += (want - riseV) * Math.min(1, num('rouse') * dtMs);
    return y + riseV * dtMs;
  }
  // One frame: the ladder, the jetpack and the fall, then the way he goes.
  function step(dtMs) {
    const p = node.position;
    clock += dtMs;
    if (climbing) return climbStep(dtMs);
    if (!dodge.on) grab();
    if (hop > 0 && (hop -= dtMs) <= 0 && !held) light(false); // (the jump off a ladder is over)
    build(dtMs);
    burn();
    const lit = sputter > 0 ? spit(dtMs) : false;
    if (jet) {
      fallV = 0;
      const overhead = blockers?.ceilingAt?.(p.x, p.z, p.y, HEIGHT) ?? Infinity, rise = (loft ? num('riseSpeed') : tuning.jetLift) * dtMs;
      const high = num('carryHeight');
      const up = loft ? climb(floor() + loft, rise / dtMs, dtMs)
        : hovers() ? Math.max(p.y - rise, Math.min(floor() + high, p.y + rise)) : Math.min(from + tuning.jetHeight, p.y + rise);
      p.y = Math.max(floor(), Math.min(up, overhead - HEIGHT));
    } else {
      // Gravity (S107): the fall speeds up; a spurt of the sputtering flame holds it back for a moment.
      fallV = Math.min(num('fallMax'), fallV + num('gravity') * dtMs * (lit ? 1 - num('sputterThrust') : 1));
      const g = floor();
      p.y = Math.max(g, p.y - fallV * dtMs);
      if (p.y === g) fallV = 0;
      riseV = -fallV; // (his jets lit as he falls catch him softly)
    }
    const pose = d => node.legs && (p.y > floor() + 0.5 ? hover(node, clock) : swing(node, d));
    // A step is free unless it lands in something solid (and they are not already inside it, so they can get out).
    // Never out where there is no floor at all, not even to get out of something solid.
    const free = (x, z) => {
      if (blockers?.bottomless?.(x, z)) return !!(loft && walker.over?.(x, z));
      return !blockers || !blockers.blocked(x, z, p.y) || blockers.blocked(p.x, p.z, p.y);
    };
    if (jet) dodge.stop(); // (his jetpack takes him out of it)
    if (dodge.on) {
      const way = node.rolling.way;
      if (!dodge.update(dtMs, free) && goal) push?.was(Math.sin(way) * tuning.speed, Math.cos(way) * tuning.speed); // (he runs out of it)
      return pose(0);
    }
    if (!goal) return push?.speed ? coast(dtMs, free, pose) : pose(0);
    const aim = goal.via.length ? goal.via[0] : goal, dx = aim.x - p.x, dz = aim.z - p.z, d = Math.hypot(dx, dz);
    node.heading = Math.atan2(dx, dz); // (the way he goes, even when the laser turns him to face another)
    const aside = push && aiming(node) && !jet ? sideways(node.heading - node.rotation.y) : 1, mid = !!goal.via.length;
    const fly = hovers() ? pace * (1 + walker.surge) : Math.max(pace, boost && 1 + boost * (num('jetSpeed') - 1));
    const speed = tuning.speed * aside * fly, full = speed * dtMs;
    // (up there he slides every way, facing straight ahead: site/loft-way.js)
    if (!push) node.rotation.y = node.heading;
    else if (!loft && (!aiming(node) || node.steering)) node.rotation.y = turnToward(node.rotation.y, node.heading, dtMs, tuning.turn);
    if (d <= Math.max(full, tuning.reach) && free(aim.x, aim.z)) return reached(aim, mid, pose);
    if (!mid && !jet && d <= num('touch') && blockers?.blocked(goal.x, goal.z, p.y, true)) return finish(pose);
    if (!d) return pose(0);
    const stride = Math.min(d, full), go = carry(dx / d, dz / d, d, speed, stride, dtMs), x0 = p.x, z0 = p.z, nx = p.x + go.x, nz = p.z + go.z;
    // Straight on, else slide along x, else along z; a slide that hardly moves them is not getting anywhere.
    const least = Math.hypot(go.x, go.z) * 0.1, slide = Math.abs(go.x) > least, along = Math.abs(go.z) > least;
    if (free(nx, nz)) [p.x, p.z] = [nx, nz];
    else if (slide && free(nx, p.z)) p.x = nx;
    else if (along && free(p.x, nz)) p.z = nz;
    else if (!around(dx, dz, stride, free)) return jet ? pose(walked) : stuck(pose);
    p.y = Math.max(p.y, floor()); // (up a stair or onto a pad)
    if (p.x !== x0 + go.x || p.z !== z0 + go.z) push?.was((dx / d) * push.speed, (dz / d) * push.speed); // (no drift left along a wall)
    walked += full;
    return pose(walked);
  }
  // This frame's move ({ x, z }): straight that way at full speed for a hen; the player's push carries him, and close to where he is
  // going (not a spot ahead of the stick) he comes straight in, slowing, so he never overshoots it.
  function carry(ux, uz, d, speed, stride, dtMs) {
    if (!push) return { x: ux * stride, z: uz * stride };
    if (d < 30 && !goal.via.length) {
      const inward = Math.min(d, Math.min(speed, Math.max(push.speed, speed * 0.3)) * Math.max(0.35, d / 30) * dtMs);
      return { x: ux * inward, z: uz * inward };
    }
    const v = push.toward(ux, uz, speed, dtMs);
    return { x: v.x * dtMs, z: v.z * dtMs };
  }
  // Let go of, he eases to a stop where he was heading, or at once against something solid.
  function coast(dtMs, free, pose) {
    const p = node.position, v = push.toward(0, 0, 0, dtMs), x = p.x + v.x * dtMs, z = p.z + v.z * dtMs;
    if (!push.speed || !free(x, z)) { push.stop(); return pose(0); }
    [p.x, p.z, p.y] = [x, z, Math.max(p.y, floor())];
    walked += push.speed * dtMs;
    return pose(walked);
  }
  // Ladders: running into the foot (or flying into the side of it, below the top) climbs up; running into the top edge
  // from the upper floor climbs down. Only while they are going somewhere, so landing at the top does not send them back.
  function grab() {
    const p = node.position;
    if (!goal && !jet) return;
    const same = l => released && l.at.x === released.at.x && l.at.z === released.at.z; // (the same ladder, however it was handed over)
    if (released && !ladders.some(l => same(l) && Math.hypot(p.x - l.at.x, p.z - l.at.z) < l.r + 50)) released = null; // (clear of its foot too)
    for (const l of ladders) {
      if (same(l) || l.available?.() === false) continue;
      const foot = Math.hypot(p.x - l.base.x, p.z - l.base.z) < l.r, edge = Math.hypot(p.x - l.edge.x, p.z - l.edge.z) < l.r;
      if (foot && p.y < l.height - 30 && p.y >= (l.low ?? 0) - 5) return startClimb(l, 1);
      if (edge && p.y >= l.height - 5) return startClimb(l, -1);
    }
  }
  // Blocked straight on and along both axes (the edge of a round thing): try going round it, a little to one side then the other.
  function around(dx, dz, step, free) {
    const p = node.position, base = Math.atan2(dx, dz);
    for (const turn of [0.7, -0.7, 1.4, -1.4]) {
      const nx = p.x + Math.sin(base + turn) * step, nz = p.z + Math.cos(base + turn) * step;
      if (free(nx, nz)) {
        [p.x, p.z] = [nx, nz];
        return true;
      }
    }
    return false;
  }
  function startClimb(ladder, dir) {
    loft = 0;
    jet = false;
    spent = false;
    sputter = 0;
    fallV = 0;
    boost = 0;
    push?.stop();
    dodge.stop();
    goal = null;
    if (node.flame) node.flame.setEnabled(false);
    climbing = { ladder, dir, to: null, then: afterClimb };
    afterClimb = null;
    if (wish !== null) walker.climbTo(wish);
    wish = null;
    node.position.x = ladder.at.x;
    node.position.z = ladder.at.z;
    node.rotation.y = ladder.face;
  }
  function climbStep(dtMs) {
    const c = climbing, { ladder } = c, low = ladder.low ?? 0, p = node.position, step = tuning.climbSpeed * (quick ? tuning.climbFast : 1) * dtMs;
    if (c.to !== null) {
      // Sent to a height: go towards it, and stop there (unless it is an end of the ladder, which gets him off).
      c.dir = Math.sign(c.to - p.y);
      if (Math.abs(c.to - p.y) <= step && c.to > low && c.to < ladder.height) {
        [p.y, c.to, c.dir] = [c.to, null, 0];
        return undefined;
      }
    }
    p.y += c.dir * step;
    if (node.legs && c.dir) swing(node, clock * tuning.speed);
    if (c.dir === 0 || (c.dir > 0 ? p.y < ladder.height : p.y > low)) return undefined;
    const off = c.dir > 0 ? ladder.top : ladder.bottom;
    [p.x, p.z, p.y] = [off.x, off.z, c.dir > 0 ? ladder.height : low];
    climbing = null;
    if (c.dir > 0) c.then?.();
    quick = false;
    return undefined;
  }
  // Got to the aim point: a waypoint moves on to the next, the goal arrives.
  function reached(aim, mid, pose) {
    node.position.x = aim.x;
    node.position.z = aim.z;
    node.position.y = Math.max(node.position.y, floor());
    if (mid) {
      goal.via.shift();
      return pose(0);
    }
    const { arrive } = goal;
    goal = null;
    push?.stop();
    pose(0);
    if (arrive) arrive();
    return undefined;
  }
  // Arrive where they stand (the goal is inside something solid, and they are touching it).
  function finish(pose) {
    const { arrive } = goal;
    goal = null;
    push?.stop();
    pose(0);
    if (arrive) arrive();
    return undefined;
  }
  // Blocked every way: they stop there.
  function stuck(pose) {
    goal = null;
    push?.stop();
    return pose(0);
  }
  return walker;
}

// Run-into: true when two nodes stand within reach of each other on the ground.
export const touches = (a, b, reach) => Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z) <= reach;
