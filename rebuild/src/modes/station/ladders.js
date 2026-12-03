// What a tap does about the deck's ladders (S125): walk to its foot (or its top edge from the deck) and climb, as running into it
// does; while he is on a ladder a tap anywhere on or beside it, on his body or on the deck's edge, sends him to that height
// and he stops there. The deck sends him to the nearer ladder when he is below it, and walks him about when he is up there.
import { deckLadders } from './deck.js';
import { TUNING } from './tuning.js';

export function addLadderTaps({ scene, s, walker, on, actions, walk }) {
  const ladders = deckLadders();
  // How high up the ladder a finger points: where its ray from the camera crosses the plane he climbs in, so a tap beside the
  // thin ladder, on his body or on the deck's edge still means a height (a pick's own height would be the floor's or the wall's).
  const heightAt = (gesture, point) => {
    const ray = scene.createPickingRay?.(gesture.x, gesture.y, null, scene.activeCamera);
    if (!ray || !ray.direction.z) return point?.y ?? 0;
    return ray.origin.y + ((s.player.position.z - ray.origin.z) / ray.direction.z) * ray.direction.y;
  };
  const toLadder = (l, point, gesture) => {
    if (walker.climbing) return walker.climbTo(heightAt(gesture, point)); // (to where he tapped on the ladder, and stop)
    return toFoot(l, point);
  };
  const toFoot = (l, point) => {
    walker.goTo(s.player.position.y >= l.height - 5 ? l.edge : l.base, () => walker.climb(l, point?.y ?? null));
    if (point) walker.climbWish(point.y); // (running into the ladder gets him on it: he climbs to where he tapped, not the top)
  };
  on('ladder', { tap: ({ node, point, gesture }) => toLadder(node.ladder, point, gesture) });
  // Tapping him or the deck's edge while he climbs is a tap on the ladder too.
  actions.on('person', { tap: ({ point, gesture }) => (walker.climbing ? toLadder(null, point, gesture) : walk(point)) });
  on('deck', {
    tap: ({ point, gesture }) => {
      if (walker.climbing) return toLadder(null, point, gesture);
      if (s.player.position.y >= TUNING.deck.y - 5) return walk(point);
      const here = s.player.position;
      return toLadder(ladders.sort((a, b) => Math.hypot(a.x - here.x, a.at.z - here.z) - Math.hypot(b.x - here.x, b.at.z - here.z))[0], null, gesture);
    },
  });
}
