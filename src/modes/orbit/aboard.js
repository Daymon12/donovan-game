// The player on board the big ship (S534), now a landing site (S592): the site's own player and walker (kit/site/site.js) walk, climb
// and jet about it as everywhere, at his own size. Where he can go is a map of squares read from the model (tools/blender/export-orbit.py):
// the lower rooms, the top deck with the bridge, the helipad, and the roof; and, while the projector is open, its nubs and the blue grid,
// which he can walk on. There is no ground under the ship: no edge lets him off, and should he be out there he drops onto the board.
// The site is in the kit's units, and everything in metres hangs from a node that scale makes big (K: metres in one of the kit's units),
// its lowest floor (base) at the site's 0. createDecks(header, parts) gives { blockers, ladder, squares, base, start, toWorld(p), toMetres(p) }
// and heightAt(x, z) (the lower rooms' floor there, in the site's units, for what stands on it) for the site; parts: { projector,
// grid, underfoot(x, z) } as this place makes them (underfoot: how high the ground is there, or null); outside(x, z): is it out past the ship's floor,
// floorOut(x, z): is there floor there, the board or the strip to it. building(): in build mode on the board's land,
// keep(was, to) holds what the Force carries on it.
// createAboard(decks, s) then gives { player, walker, place(), put(point), walkTo(point), steer(point), sit(), seated, floorAt(x, z, y),
// update(dtMs) } over the site's s.
import { HEIGHT } from '../../kit/person.js';
import { STEP, createBlockers } from '../../kit/collide.js';
import { createSquares } from './squares.js';
import { TUNING } from './tuning.js';

export const K = TUNING.aboard.tall / HEIGHT; // (metres in one of the kit's units)
const LIP = 0.2; // (how far in from the land's edges build mode holds things, in metres)
export const FALL = -TUNING.aboard.drop / K; // (how far down he falls, off the ship, before he is put back)

// The lowest of the lower rooms' floors, in metres.
export function baseOf(decks) {
  let low = Infinity;
  for (const v of decks.lower) if (v !== decks.none && v < decks.solid / 2) low = Math.min(low, v / 1000);
  return low;
}

// The floors, walls and ceilings for the walker, in its own units (base: where its 0 is, in metres).
function buildDecks(decks, squares, base, { projector, underfoot, edge, onBoard, strip, floorOut }) {
  const blockers = createBlockers(null, { ground: FALL }), A = TUNING.aboard;
  const up = y => (y - base) / K, square = (level, x, z) => squares.at(level, x * K, z * K);
  for (const level of ['lower', 'upper']) {
    const top = (x, z) => up(square(level, x, z).y);
    blockers.surface({ contains: (x, z) => !!square(level, x, z), top, under: true });
    blockers.add({ contains: (x, z) => !!square(level, x, z)?.solid, y0: (x, z) => top(x, z) - STEP, h: (x, z) => top(x, z) + A.reach / K });
  }
  // The top deck from under and from the side: it stops him, and so does the helipad until he is nearly as high as it is.
  const under = up(decks.ceiling);
  blockers.add({ contains: (x, z) => !!square('upper', x, z), ceiling: under, y0: under - HEIGHT + 2, h: (x, z) => up(square('upper', x, z).y) - STEP });
  const { x0, x1, z0, z1, low, high } = decks.roof, roof = { x: (x0 + x1) / 2 / K, z: (z0 + z1) / 2 / K, w: (x1 - x0) / K, d: (z1 - z0) / K };
  blockers.surface({ ...roof, top: up(high), under: true });
  blockers.add({ ...roof, ceiling: up(low), y0: up(low) - HEIGHT + 2, h: up(high) - STEP });
  // The projector's nubs and its grid, while they are out.
  const ground = (x, z) => up(underfoot?.(x * K, z * K) ?? edge[1]); // (on the land, its ground: S571)
  // (the land at life size has rough steps and cut edges: he climbs up to A.climb onto it, S590, and more than that is a wall to him,
  // not a hole he falls through)
  const climb = A.climb / K;
  blockers.surface({ top: ground, under: true, open: () => projector.out < 1, contains: onBoard, step: climb });
  blockers.add({ contains: (x, z) => projector.out >= 1 && onBoard(x, z), y0: () => up(edge[1]) - 1, h: (x, z) => ground(x, z) - climb });
  blockers.surface({ ...strip, top: up(edge[1]), under: true, open: () => projector.out < 1 }); // (the strip back to the ship, S537)
  for (const x of A.nubs) {
    blockers.surface({ x: x / K, z: (A.front + edge[2]) / 2 / K, w: A.nub / K, d: (A.front - edge[2] + 0.2) / K, top: up(edge[1]) + 1, under: true,
      open: () => projector.out < 0.4 });
  }
  // With the board out, the edges of it and of the strip hold him: out in front of the ship there is nowhere to step off to.
  const room = (x, z) => !!(square('lower', x, z) || square('upper', x, z));
  blockers.add({ contains: (x, z) => projector.out >= 1 && z * K < A.front && !room(x, z) && !floorOut(x, z), y0: () => -1e5, h: () => 1e5 });
  return blockers;
}

// The floor out in front of the ship: the board, and the strip between the nubs back to it (x, z in the site's units).
function boardFloor(projector, grid, edge, { building = () => false }) {
  const A = TUNING.aboard, [n0, n1] = A.nubs, { border } = grid;
  const strip = { x: (n0 + n1) / 2 / K, z: (A.front + edge[2]) / 2 / K, w: (n1 - n0 + A.nub) / K, d: (A.front - edge[2] + 0.1) / K };
  const onBoard = (x, z) => Math.abs(x * K - edge[0]) < grid.size.across * grid.cell / 2 + border
    && z * K < edge[2] && z * K > edge[2] - grid.size.deep * grid.cell - border * 2;
  const onStrip = (x, z) => Math.abs(x - strip.x) < strip.w / 2 && Math.abs(z - strip.z) <= strip.d / 2;
  // The land itself, inside the blue border (a little in from its edges, in metres).
  const land = () => {
    const half = grid.size.across * grid.cell / 2 - LIP, front = edge[2] - border - LIP;
    return { x0: (edge[0] - half) / K, x1: (edge[0] + half) / K, z1: front / K, z0: (front - grid.size.deep * grid.cell + LIP * 2) / K };
  };
  const green = ({ x, z }, box = land()) => x >= box.x0 && x <= box.x1 && z >= box.z0 && z <= box.z1;
  const held = () => projector.out >= 1 && building();
  const within = (v, a, b) => Math.max(a, Math.min(b, v));
  // Where `to` may be, for something that was at `was`: once on the land in build mode, it does not leave it.
  const keep = (was, to) => {
    const box = land();
    return held() && green(was, box) ? { x: within(to.x, box.x0, box.x1), z: within(to.z, box.z0, box.z1) } : to;
  };
  return { onBoard, strip, floorOut: (x, z) => projector.out >= 1 && (onBoard(x, z) || onStrip(x, z)), keep,
    landEdge: () => (projector.out >= 1 ? land() : null), // (the land's own edges, while the board is out)
    // The nearest spot on the land to (x, z), or null while the board is not out.
    nearest: ({ x, z }, box = land()) => (projector.out >= 1 ? { x: within(x, box.x0, box.x1), z: within(z, box.z0, box.z1) } : null) };
}

// The pod stands on the lower floor (S705): its squares stop him, and he finds his way round it.
export function standPod(decks, [px, , pz]) {
  for (let i = 0; i < decks.lower.length; i++) {
    const x = decks.x + (i % decks.cols + 0.5) * decks.square, z = decks.z + (Math.floor(i / decks.cols) + 0.5) * decks.square;
    const v = decks.lower[i];
    if (v !== decks.none && v < decks.solid / 2 && Math.hypot(x - px, z - pz) < TUNING.pod.solid) decks.lower[i] = v + decks.solid;
  }
}

export function createDecks({ decks, edge }, { projector, grid, underfoot, building }) {
  const A = TUNING.aboard, l = decks.ladder, base = baseOf(decks), at = z => ({ x: l.x / K, z: z / K });
  const squares = createSquares(decks), out = boardFloor(projector, grid, edge, { building });
  const blockers = buildDecks(decks, squares, base, { projector, edge, underfoot, ...out });
  const ladder = { at: at(l.at), base: at(l.foot), edge: at(l.edge), top: at(l.off), bottom: at(l.away), low: (l.low - base) / K,
    height: (l.high - base) / K, r: A.ladder / K, face: 0, catches: true };
  ladder.available = () => ladder.catches; // (it takes him when he runs into it, but not on his way to somewhere else by a tap)
  const toWorld = ({ x, y, z }) => ({ x: x / K, y: (y - base) / K, z: z / K });
  const toMetres = ({ x, y, z }) => ({ x: x * K, y: base + y * K, z: z * K });
  const outside = (x, z) => z * K < A.front && !squares.at('lower', x * K, z * K); // (the rooms' floor reaches a little past their front)
  const heightAt = (x, z) => {
    if (outside(x, z)) return ((underfoot?.(x * K, z * K) ?? edge[1]) - base) / K;
    const q = squares.at('lower', x * K, z * K);
    return q && !q.solid ? (q.y - base) / K : 0;
  };
  return { blockers, ladder, squares, base, toWorld, toMetres, decks, heightAt, outside,
    floorOut: out.floorOut, keep: out.keep, nearest: out.nearest, landEdge: out.landEdge, start: toWorld({ x: A.start[0], y: A.start[1], z: A.start[2] }) };
}

export function createAboard({ decks, ladder, squares, base, blockers, toMetres, start, nearest }, s) {
  const A = TUNING.aboard, l = decks.ladder, { player, walker } = s;
  if (player.explorer) player.explorer.state.greeted = true; // (no wave: the ship is what there is to see)
  const home = () => {
    walker.stop();
    walker.jetpack(false);
    player.position.set(start.x, start.y + 1, start.z);
    player.position.y = blockers.floorAt(player.position.x, player.position.z, player.position.y);
  };
  // Out past the edge with no floor under him he drops, and always hits the board: he comes in over its nearest spot as he falls. Up on
  // his jetpack he stays up while his pointer is on the board, else he is drawn back in over it.
  let above = 0; // (how high he was, last frame)
  const overBoard = dtMs => {
    const p = player.position, was = above, spot = blockers.bottomless(p.x, p.z) && nearest(p);
    above = p.y;
    if (!spot) return blockers.bottomless(p.x, p.z) && walker.lofty ? s.hands?.zoom?.down?.() : undefined; // (the board is gone)
    const dx = spot.x - p.x, dz = spot.z - p.z, top = blockers.floorAt(spot.x, spot.z, 1e5);
    const to = k => { p.x += dx * k; p.z += dz * k; };
    if (walker.lofty) return walker.over(p.x, p.z) ? undefined : to(Math.min(1, A.back / K * dtMs / 1000 / (Math.hypot(dx, dz) || 1)));
    if (p.y > top) return to(Math.min(1, Math.max(0, was - p.y) / Math.max(1, was - top)));
    to(1);
    p.y = above = p.y < top - A.sinks / K ? top + A.over / K : top;
    return undefined;
  };
  home();
  let after = null, was = false; // (where he goes once he is off the ladder; was he climbing, last frame)
  const seat = on => { s.seated = on; player.seated = on; };
  const stand = () => {
    const c = decks.chair;
    seat(false);
    player.position.set((c.x0 - A.behind) / K, (c.y0 - base) / K, (c.z0 + c.z1) / 2 / K);
    player.position.y = blockers.floorAt(player.position.x, player.position.z, player.position.y + 1);
  };
  const place = () => toMetres(player.position);
  const isUp = y => y > (l.low + l.high) / 2;
  // The way there round what stands on his floor (out on the grid, straight).
  const go = (to, arrive = null) => {
    const p = place(), out = q => q.z < A.front, level = isUp(p.y) ? 'upper' : 'lower', way = [];
    if (out(p)) way.push(to);
    else if (out(to)) way.push(...(squares.way(level, p, { x: to.x, z: A.front + 0.15 }) ?? []), to);
    else way.push(...(squares.way(level, p, to) ?? [to]));
    ladder.catches = false;
    const spots = way.map(({ x, z }) => ({ x: x / K, z: z / K }));
    walker.goTo(spots.pop(), arrive, spots);
  };
  seat(false);
  return {
    player, walker, place,
    floorAt: (x, z, y) => base + blockers.floorAt(x / K, z / K, (y - base) / K) * K,
    get seated() {
      return !!s.seated;
    },
    // Into the captain's chair (S535): he walks round behind it, and sits facing the console.
    sit() {
      const c = decks.chair, x = (c.x0 + c.x1) / 2, z = (c.z0 + c.z1) / 2;
      this.walkTo({ x: c.x0 - A.behind, y: c.y0, z }, () => {
        seat(true);
        walker.stop();
        player.position.set(x / K, (c.y0 + A.seat - base) / K, z / K);
        player.rotation.y = Math.PI / 2;
      });
    },
    // A tap: he goes there, by the ladder when it is on the other floor (getting up first, if he sits). (point: in metres;
    // arrive(): what he does there)
    walkTo(point, arrive = null) {
      if (s.seated) stand();
      const rung = Math.abs(point.x - l.x) < A.ladder && Math.abs(point.z - l.at) < A.ladder, high = isUp(place().y);
      after = null;
      if (walker.climbing) { after = rung ? null : { point, arrive }; return walker.climbWay(rung || isUp(point.y) ? 1 : -1); }
      if (!rung && isUp(point.y) === high) return go(point, arrive);
      if (!rung) after = { point, arrive };
      return go({ x: l.x, z: high ? l.edge : l.foot }, () => walker.climb(ladder));
    },
    // Puts him straight there (in metres), on whatever floor is there, as on arriving (S585).
    put({ x, y, z }) {
      walker.stop();
      player.position.set(x / K, (y - base) / K + 1, z / K);
      player.position.y = blockers.floorAt(player.position.x, player.position.z, player.position.y);
    },
    // The ground slid under him (in metres), and where he is going with it (S545).
    slide(dx, dz) {
      walker.shift(dx / K, dz / K);
    },
    // The thumbstick's way (in the walker's units): into the ladder, he climbs it, and on it in is up and out is down.
    steer(point) {
      ladder.catches = true;
      after = null;
      if (walker.climbing) walker.climbWay(point.z >= player.position.z ? 1 : -1);
      else walker.goTo(point);
    },
    // (the site's walker has moved him this frame)
    update(dtMs = 16) {
      if (was && !walker.climbing && after) { go(after.point, after.arrive); after = null; }
      was = walker.climbing;
      overBoard(dtMs);
      if (player.position.y <= FALL + 1) home(); // (he fell off, and the board is not out)
    },
  };
}
