// The dock's ladder and catwalk make a walkable route from the floor to the shuttle's cockpit.
import { penRoute } from './solids.js';
import { cargoWaypoints } from './ship-physics.js';
import { TUNING } from './tuning.js';

export function addLadderTaps({ scene, s, walker, on, walk, putLeaderDown, lift }) {
  const { scaffold, layout: L, player } = s;
  if (!scaffold) return null;
  const l = scaffold.ladder.ladder, D = TUNING.scaffold, p = player.position;
  const heightAt = (gesture, point) => {
    const ray = scene.createPickingRay?.(gesture.x, gesture.y, null, scene.activeCamera);
    if (!ray) return point?.y ?? 0;
    const x = Math.sin(l.face), z = Math.cos(l.face), along = ray.direction.x * x + ray.direction.z * z;
    if (Math.abs(along) < 0.001) return point?.y ?? 0;
    return ray.origin.y + (((l.at.x - ray.origin.x) * x + (l.at.z - ray.origin.z) * z) / along) * ray.direction.y;
  };
  const guide = (to, then) => {
    const here = L.inFrame('ship', p), end = L.inFrame('ship', to), center = (D.inner + D.outer) / 2, apron = (D.front + D.bow) / 2;
    const side = Math.sign(here.x) || Math.sign(end.x), other = Math.sign(end.x) || side;
    const via = [];
    if (side !== other) {
      if (here.z < D.bow) via.push(L.local('ship', [side * center, here.z]));
      via.push(L.local('ship', [side * center, apron]), L.local('ship', [other * center, apron]));
    }
    if (end.z < D.bow) via.push(L.local('ship', [other * center, end.z]));
    walker.goTo(to, then, via);
  };
  const climb = (then = null, height = null) => {
    if (walker.climbing) return walker.climbTo(D.height, then);
    if (p.y >= D.height - 2) return guide(l.edge, () => walker.climb(l));
    const via = penRoute(p, l.base, L);
    via.push(...cargoWaypoints(s, via.at(-1) ?? p, l.base));
    walker.goTo(l.base, () => walker.climb(l, height, then), via);
    walker.climbWish(height, then);
  };
  on('ladder', { tap: ({ point, gesture }) => {
    if (walker.climbing) return walker.climbTo(heightAt(gesture, point));
    const height = point?.y;
    return climb(null, height > 8 && height < D.height - 4 ? height : null);
  } });
  on('person', { tap: ({ point, gesture }) => putLeaderDown() || (walker.climbing ? walker.climbTo(heightAt(gesture, point)) : walk(point)) });
  const toCockpit = then => {
    const side = Math.sign(L.inFrame('ship', p).x) || -1;
    guide(scaffold.boardingPoint(side), then);
  };
  const reachCockpit = then => (p.y < D.height - 2 || walker.climbing ? climb(() => toCockpit(then)) : toCockpit(then));
  // A tap on the scaffold takes him all the way into the ship (S179): up the ladder, along to the cockpit and into his seat.
  on('scaffold', {
    tap: () => reachCockpit(() => s.loading.launch()),
    hold: lift,
  });
  return {
    reachCockpit,
    nearLadderTap({ point, gesture }) {
      if (!walker.climbing || !point || Math.hypot(point.x - l.at.x, point.z - l.at.z) > 50) return false;
      walker.climbTo(heightAt(gesture, point));
      return true;
    },
  };
}
