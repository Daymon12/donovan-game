// Things standing on a place's ground layers (S373): the ground steps (kit/site/ground.js), but the jeep, tractor, trailer,
// chickens and zombies each keep their own height as if the ground were flat. So each frame starts with them put back down
// (drop) and ends with each lifted by the ground's height where it stands (lift): their own code sees flat ground, the eye
// sees them on the grass. sources are functions giving nodes; a node riding on something that moves (a hen in the jeep, the
// towed trailer) goes with it and is not lifted twice. The player is not one: his walker stands him on the ground itself. A place with
// stands() on a node says itself how high (a fence, on a line between two heights). A place with
// floors and no ground of its own gives s.heightAt(x, z) instead (the big ship's decks, S592).

const atOrigin = node => !node || (!node.position || (node.position.x === 0 && node.position.y === 0 && node.position.z === 0));
// Every node above it is a still root at the origin (a model root), so its position is where it stands.
function standsFree(node, root = null) {
  for (let up = node.parent; up && up !== root; up = up.parent) if (!atOrigin(up)) return false;
  return true;
}

export function createStanding(s) {
  const lifted = new Map(); // (node: how far it was lifted)
  return {
    sources: [],
    // Back down to their own heights, before anything moves this frame.
    drop() {
      for (const [node, h] of lifted) if (!node.isDisposed?.()) node.position.y -= h;
      lifted.clear();
    },
    // Each lifted by the ground under it.
    lift() {
      const heightAt = s.ground?.heightAt ?? s.heightAt;
      if (!heightAt) return;
      for (const source of this.sources) {
        for (const node of source() ?? []) {
          if (!node?.position || lifted.has(node) || !standsFree(node, s.root)) continue;
          const h = node.stands?.() ?? heightAt(node.position.x, node.position.z);
          if (!h) continue;
          node.position.y += h;
          lifted.set(node, h);
        }
      }
    },
  };
}
