// The dodge: a dive roll any way and straight back onto his feet. createDodge moves him over the ground (kit/walker.js) and says on his
// node that he rolls (node.rolling: { way, k }); kit/explorer.js then shows the clip, his body turned the way he goes. What he faces, and so
// the view behind him, stays as it was.

// ms: the whole roll, until he is on his feet; far: the ground it covers (about two and a half of him). clip: in his file, made by
// tools/blender/add-roll.py, which prints clipMs (until he is on his feet there) and travel (how far he has come at each tenth of it).
// fadeMs: how quickly the clip comes in. step: he goes that far at a time, so nothing thin is rolled through; drop: a floor lower than that
// is an edge.
export const ROLL = Object.freeze({ clip: 'Kid_Roll', ms: 720, far: 150, clipMs: 1433, fadeMs: 40, step: 3, drop: 30,
  travel: Object.freeze([0, 0.078, 0.227, 0.386, 0.548, 0.694, 0.78, 0.847, 0.924, 0.972, 1]) });

// The share of the ground covered at k (0 to 1) of the roll.
export function travelAt(k) {
  const at = Math.max(0, Math.min(1, k)) * (ROLL.travel.length - 1), i = Math.min(ROLL.travel.length - 2, Math.floor(at));
  return ROLL.travel[i] + (ROLL.travel[i + 1] - ROLL.travel[i]) * (at - i);
}

// floorAt(x, z, y): how high the floor is there; drop(): how far down he may roll off an edge in this place, if not ROLL.drop.
export function createDodge(node, { floorAt, drop = () => undefined }) {
  let gone = 0;
  return {
    get on() { return !!node.rolling; },
    start(way) {
      gone = 0;
      node.rolling = { way, k: 0 };
    },
    stop() { node.rolling = null; },
    // One frame; free(x, z): may he stand there. Against a wall or at an edge he goes along it as far as he can, or rolls on the spot.
    // True while he still rolls.
    update(dtMs, free) {
      const roll = node.rolling, p = node.position, dx = Math.sin(roll.way), dz = Math.cos(roll.way);
      roll.k = Math.min(1, roll.k + dtMs / ROLL.ms);
      const to = travelAt(roll.k) * ROLL.far, open = (x, z) => free(x, z) && floorAt(x, z, p.y) >= p.y - (drop() ?? ROLL.drop);
      while (to - gone > 1e-6) {
        const by = Math.min(ROLL.step, to - gone), x = p.x + dx * by, z = p.z + dz * by;
        gone += by;
        if (open(x, z)) [p.x, p.z] = [x, z];
        else if (Math.abs(dx) > 0.1 && open(x, p.z)) p.x = x;
        else if (Math.abs(dz) > 0.1 && open(p.x, z)) p.z = z;
        else gone = to;
        p.y = Math.max(p.y, floorAt(p.x, p.z, p.y));
      }
      if (roll.k >= 1) node.rolling = null;
      return !!node.rolling;
    },
  };
}
