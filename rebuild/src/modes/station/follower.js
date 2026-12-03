// Chickens following him on foot (S186): each one walks after him and stops a little way behind, so they trail him round the
// station; sendTo(who, point, then) sends one somewhere else first (the jeep's chicken going back to the jeep), and calling
// follow again (or a new sendTo) changes its mind. createFollowers(scene, s) gives { add, remove, has, sendTo, ids, nodes, update }:
// add(who, from) puts a hen for chicken who down at from ({ x, z }) and it follows. Where each chicken is in the save is the
// caller's: following is not a place, so a chicken that follows is still saved where it belongs (G9).
// jeepHen({ s, kit, followers }) is the jeep's own chicken (S186): it stays on the gun while he stays near the jeep, hops out and
// follows him once he has got out and walked off (not before he ever rode in it), and hops back on the gun when he comes back to
// the jeep (or gets in it).
import { makeHen } from '../../kit/hen.js';
import { createWalker } from '../../kit/walker.js';
import { JEEP_CHICKEN } from '../../core/save.js';
import { TUNING } from './tuning.js';

const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function createFollowers(scene, s) {
  const all = new Map(), T = TUNING.follow;
  const tuning = { speed: T.speed, reach: 4, jetLift: 0, jetHeight: 0, touch: T.touch };
  const colorOf = who => s.save?.chickens?.find(c => c.id === who)?.color ?? 0;
  // Where the n-th follower waits: gap (and a little more for each one before it) short of him, on its own side of him.
  const behind = (hen, n) => {
    const me = s.player.position, d = far(hen.node.position, me) || 1, want = T.gap + n * T.spread;
    return { x: me.x + (hen.node.position.x - me.x) * want / d, z: me.z + (hen.node.position.z - me.z) * want / d };
  };
  return {
    add(who, from) {
      if (all.has(who)) return all.get(who).node;
      const node = makeHen(scene, { color: colorOf(who) });
      Object.assign(node, { who, following: true });
      node.position.set(from.x, 0, from.z);
      all.set(who, { node, walker: createWalker(node, { tuning, blockers: s.blockers }), to: null });
      return node;
    },
    remove(who) {
      all.get(who)?.node.dispose();
      all.delete(who);
    },
    has: who => all.has(who),
    ids: () => [...all.keys()],
    nodes: () => [...all.values()].map(h => h.node),
    // Off to point, then(): when it gets there. null goes back to following.
    sendTo(who, point, then = null) {
      const hen = all.get(who);
      if (!hen || (hen.to && point && hen.to.point === point)) return;
      hen.to = point ? { point, then } : null;
      if (point) hen.walker.goTo(point, () => { hen.to = null; then?.(); });
      else hen.walker.stop();
    },
    sent: who => !!all.get(who)?.to,
    update(dtMs) {
      let n = 0;
      for (const hen of [...all.values()]) {
        if (!hen.to) {
          const d = far(hen.node.position, s.player.position), want = T.gap + n * T.spread;
          if (d > want + T.slack) hen.walker.goTo(behind(hen, n));
          else if (d < want) hen.walker.stop();
          n++;
        }
        if (hen.walker.walking) hen.walker.update(dtMs);
      }
    },
  };
}

// The jeep's own chicken (S186). kit: the station jeep (jeep.js), followers: createFollowers. Gives { update }.
export function jeepHen({ s, kit, followers }) {
  const T = TUNING.follow, who = JEEP_CHICKEN.id;
  const own = () => s.save?.chickens?.find(c => c.id === who);
  return {
    update() {
      if (own()?.at !== 'jeep' || kit.driving || kit.park?.busy || kit.park?.inside) return;
      const jeep = kit.jeep.position, d = far(s.player.position, jeep);
      if (!followers.has(who)) {
        if (d > T.leave && kit.jeep.henSeat && kit.gotOut) { // (he got out and walked off: it hops down beside the jeep and follows)
          const yaw = kit.jeep.rotation.y;
          followers.add(who, { x: jeep.x + Math.cos(yaw) * T.hop, z: jeep.z - Math.sin(yaw) * T.hop });
          kit.settle();
        }
        return;
      }
      if (d < T.back) followers.sendTo(who, jeep, () => { followers.remove(who); kit.settle(); }); // (he came back: onto the gun)
      else if (d > T.leave && followers.sent(who)) followers.sendTo(who, null); // (he walked off again before it got there)
    },
  };
}
