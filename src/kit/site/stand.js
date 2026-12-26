// Things standing on a place's ground layers (S373): the ground steps (kit/site/ground.js), but the jeep, tractor, trailer,
// chickens and zombies each keep their own height as if the ground were flat. So each frame starts with them put back down
// (drop) and ends with each lifted by the ground's height where it stands (lift): their own code sees flat ground, the eye
// sees them on the grass. One set down between two frames has its own height again, and nothing is taken off it. sources are
// functions giving nodes; a node riding on something that moves (a hen in the jeep, the towed trailer) goes with it and is not
// lifted twice. The player is not one: his walker stands him on the ground itself. A wide thing (node.wide: { w, d }, a building
// or a crate) stands on the highest ground under any of it, so none of it sinks into a step; stands() on a node says itself how
// high (a fence, on a line between two heights). A place with floors and no ground of its own gives s.heightAt(x, z) instead (the
// big ship's decks, S592).

const atOrigin = node => !node || (!node.position || (node.position.x === 0 && node.position.y === 0 && node.position.z === 0));
// Every node above it is a still root at the origin (a model root), so its position is where it stands.
function standsFree(node, root = null) {
  for (let up = node.parent; up && up !== root; up = up.parent) if (!atOrigin(up)) return false;
  return true;
}

export function createStanding(s) {
  const lifted = new Map(); // (node: how far it was lifted, and how high that left it)
  const under = (node, heightAt) => {
    const { x, z } = node.position, { w = 0, d = 0 } = node.wide ?? {}, step = s.ground?.size ?? 48;
    if (!w) return heightAt(x, z);
    const c = Math.cos(node.rotation.y), t = Math.sin(node.rotation.y), [m, n] = [w, d].map(side => Math.ceil(side / step));
    let high = -Infinity;
    for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) {
      const u = (i / m - 0.5) * (w - 2), v = (j / n - 0.5) * (d - 2); // (one that only touches a square is not on it)
      high = Math.max(high, heightAt(x + u * c + v * t, z - u * t + v * c));
    }
    return high;
  };
  return {
    sources: [],
    // Back down to their own heights, before anything moves this frame.
    drop() {
      for (const [node, { h, y }] of lifted) if (!node.isDisposed?.() && node.position.y === y) node.position.y -= h;
      lifted.clear();
    },
    // Each lifted by the ground under it.
    lift() {
      const heightAt = s.ground?.heightAt ?? s.heightAt;
      if (!heightAt) return;
      for (const source of this.sources) {
        for (const node of source() ?? []) {
          if (!node?.position || lifted.has(node) || !standsFree(node, s.root)) continue;
          const h = node.stands?.() ?? under(node, heightAt);
          if (!h) continue;
          node.position.y += h;
          lifted.set(node, { h, y: node.position.y });
        }
      }
    },
  };
}
