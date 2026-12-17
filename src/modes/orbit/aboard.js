// The player on board the big ship (S534): he walks, climbs and jets about it as everywhere (kit/walker.js), at his own size. Where he
// can go is a map of squares read from the model (tools/blender/export-orbit.py): the lower rooms, the top deck with the bridge, the
// helipad, and the roof; and, while the projector is open, its nubs and the blue grid, which he can walk on. Off an edge he falls, and
// is back where he started (S514). The walker thinks in the kit's units: a node of that size holds him, its ground far under the ship.
// createAboard(scene, { decks, edge, grid }, parts) gives { player, walker, place(), put(point), walkTo(point), steer(point), follow(point), slide(dx, dz),
// sit(), seated,
// floorAt(x, z, y), update(dtMs) };
// parts: { projector, grid, jacket, underfoot(x, z) } as this place makes them (underfoot: how high the ground is there, or null for the grid).
import { HEIGHT, makePerson } from '../../kit/person.js';
import { GAIT } from '../../kit/gait.js';
import { STEP, createBlockers } from '../../kit/collide.js';
import { createWalker } from '../../kit/walker.js';
import { createSquares } from './squares.js';
import { TUNING } from './tuning.js';

const K = TUNING.aboard.tall / HEIGHT; // (metres to one of the kit's units)

// The floors, walls and ceilings for the walker, in its own units (base: how high its ground is, in metres).
function buildDecks(decks, squares, base, { projector, grid, edge, underfoot }) {
  const blockers = createBlockers(), A = TUNING.aboard;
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
  const border = grid.border, box = () => ({ w: grid.size.across * grid.cell / 2 + border, d: grid.size.deep * grid.cell + border * 2 });
  const ground = (x, z) => up(underfoot?.(x * K, z * K) ?? edge[1]); // (on the land, its ground: S571)
  const onBoard = (x, z) => { const b = box(); return Math.abs(x * K - edge[0]) < b.w && z * K < edge[2] && z * K > edge[2] - b.d; };
  // (the land at life size has rough steps and cut edges: he climbs up to A.climb onto it, S590, and more than that is a wall to him,
  // not a hole he falls through)
  const climb = A.climb / K;
  blockers.surface({ top: ground, under: true, open: () => projector.out < 1, contains: onBoard, step: climb });
  blockers.add({ contains: (x, z) => projector.out >= 1 && onBoard(x, z), y0: () => up(edge[1]) - 1, h: (x, z) => ground(x, z) - climb });
  const [n0, n1] = A.nubs, strip = { x: (n0 + n1) / 2 / K, z: (A.front + edge[2]) / 2 / K, w: (n1 - n0 + A.nub) / K, d: (A.front - edge[2] + 0.1) / K };
  blockers.surface({ ...strip, top: up(edge[1]), under: true, open: () => projector.out < 1 }); // (the strip back to the ship, S537)
  for (const x of A.nubs) {
    blockers.surface({ x: x / K, z: (A.front + edge[2]) / 2 / K, w: A.nub / K, d: (A.front - edge[2] + 0.2) / K, top: up(edge[1]) + 1, under: true,
      open: () => projector.out < 0.4 });
  }
  return blockers;
}

export function createAboard(scene, { decks, edge }, { projector, grid, jacket, underfoot }) {
  const A = TUNING.aboard, l = decks.ladder, base = l.low - A.drop, at = z => ({ x: l.x / K, z: z / K });
  const root = new BABYLON.TransformNode('aboard', scene);
  root.position.y = base;
  root.scaling.setAll(K);
  const player = makePerson(scene, { jacket });
  player.parent = root;
  if (player.explorer) player.explorer.state.greeted = true; // (no wave: the ship is what there is to see)
  let catches = true; // (the ladder takes him when he runs into it, but not on his way to somewhere else by a tap)
  const ladder = { at: at(l.at), base: at(l.foot), edge: at(l.edge), top: at(l.off), bottom: at(l.away), low: (l.low - base) / K,
    height: (l.high - base) / K, r: A.ladder / K, face: 0, available: () => catches };
  const squares = createSquares(decks), blockers = buildDecks(decks, squares, base, { projector, grid, edge, underfoot });
  const walker = createWalker(player, { tuning: GAIT, blockers, ladders: [ladder] });
  const home = () => {
    walker.stop();
    walker.jetpack(false);
    const [x, y, z] = A.start;
    player.position.set(x / K, (y - base) / K, z / K);
    player.position.y = blockers.floorAt(player.position.x, player.position.z, player.position.y);
  };
  home();
  let after = null, seated = false; // (where he goes once he is off the ladder; in the captain's chair)
  const stand = () => {
    const c = decks.chair;
    seated = false;
    player.seated = false;
    player.position.set((c.x0 - A.behind) / K, (c.y0 - base) / K, (c.z0 + c.z1) / 2 / K);
    player.position.y = blockers.floorAt(player.position.x, player.position.z, player.position.y + 1);
  };
  const place = () => ({ x: player.position.x * K, y: base + player.position.y * K, z: player.position.z * K });
  const isUp = y => y > (l.low + l.high) / 2;
  // The way there round what stands on his floor (out on the grid, straight).
  const go = (to, arrive = null) => {
    const p = place(), out = q => q.z < A.front, level = isUp(p.y) ? 'upper' : 'lower', way = [];
    if (out(p)) way.push(to);
    else if (out(to)) way.push(...(squares.way(level, p, { x: to.x, z: A.front + 0.15 }) ?? []), to);
    else way.push(...(squares.way(level, p, to) ?? [to]));
    catches = false;
    const spots = way.map(({ x, z }) => ({ x: x / K, z: z / K }));
    walker.goTo(spots.pop(), arrive, spots);
  };
  return {
    player, walker, place, root,
    floorAt: (x, z, y) => base + blockers.floorAt(x / K, z / K, (y - base) / K) * K,
    get seated() {
      return seated;
    },
    // Into the captain's chair (S535): he walks round behind it, and sits facing the console.
    sit() {
      const c = decks.chair, x = (c.x0 + c.x1) / 2, z = (c.z0 + c.z1) / 2;
      this.walkTo({ x: c.x0 - A.behind, y: c.y0, z }, () => {
        seated = true;
        walker.stop();
        player.seated = true;
        player.position.set(x / K, (c.y0 + A.seat - base) / K, z / K);
        player.rotation.y = Math.PI / 2;
      });
    },
    // A tap: he goes there, by the ladder when it is on the other floor (getting up first, if he sits). (point: in metres;
    // arrive(): what he does there)
    walkTo(point, arrive = null) {
      if (seated) stand();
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
    // A drag on the floor (S543): he goes after the finger, as the thumbstick takes him. (point: in metres)
    follow(point) {
      this.steer({ x: point.x / K, z: point.z / K });
    },
    // The thumbstick's way (in the walker's units): into the ladder, he climbs it, and on it
    // in is up and out is down.
    steer(point) {
      catches = true;
      after = null;
      if (walker.climbing) walker.climbWay(point.z >= player.position.z ? 1 : -1);
      else walker.goTo(point);
    },
    update(dtMs) {
      const climbing = walker.climbing;
      if (!seated) walker.update(dtMs);
      if (climbing && !walker.climbing && after) { go(after.point, after.arrive); after = null; }
      if (player.position.y <= 1) home(); // (he fell off)
      player.explorer?.update(dtMs);
    },
  };
}
