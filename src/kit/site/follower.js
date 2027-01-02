// Chickens following him on foot (S186): each one walks after him and stops a little way behind, so they trail him round the
// station; sendTo(who, point, then) sends one somewhere else first (the jeep's chicken going back to the jeep), and calling
// follow again (or a new sendTo) changes its mind. createFollowers(scene, s) gives { add, remove, has, sendTo, ids, nodes, update }:
// add(who, from) puts a hen for chicken who down at from ({ x, z }) and it follows. Where each chicken is in the save is the
// caller's: following is not a place, so a chicken that follows is still saved where it belongs (G9).
// march(who, { x, z, yaw }, cycles) puts one just there this frame, marching in step (hen.js; cycles null: at attention), so nothing is walked to.
// jeepHen({ s, kit, followers }) is the jeep's own chicken (S186): it stays in its seat while he stays near the jeep, hops out and
// follows him once he has got out and walked off (not before he ever rode in it), and hops back in when he comes back to the jeep
// (or gets in it).
import { makeHen } from '../hen.js';
import { createWalker } from '../walker.js';
import { turnToward } from '../gait.js';
import { JEEP_CHICKEN } from '../../core/save.js';
import { TUNING } from './tuning.js';

const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function createFollowers(scene, s) {
  const all = new Map(), T = TUNING.follow;
  const tuning = { speed: T.speed, reach: 4, jetLift: 0, jetHeight: 0, touch: T.touch };
  const groundAt = ({ x, z }) => (s.ground?.heightAt ?? s.heightAt)?.(x, z) ?? 0;
  // One that stopped on its way down a step comes down all the way.
  const sink = (node, dtMs) => {
    const ground = groundAt(node.position);
    if (node.position.y > ground) node.position.y = Math.max(ground, node.position.y - dtMs * T.sink);
  };
  // In its place in a line, facing the way it goes, its feet on the ground there.
  const drill = (hen, dtMs) => {
    const { node, drill: { x, z, yaw, cycles } } = hen;
    [node.position.x, node.position.z, hen.drill] = [x, z, null];
    node.heading = node.rotation.y = turnToward(node.rotation.y, yaw, dtMs, T.turn);
    hen.walker.update(dtMs); // (up a step at once, down one it falls)
    node.marchHen(dtMs, cycles);
  };
  const go = (hen, point, then) => {
    hen.walker.goTo(point, then);
  };
  return {
    add(who, from) {
      if (all.has(who)) return all.get(who).node;
      const node = makeHen(scene, s.save.chickens.find(c => c.id === who));
      Object.assign(node, { who, following: true, parent: s.root ?? null });
      node.position.set(from.x, 0, from.z);
      // (its walker may have stood it on the ground already: only what is missing is added, stand.js)
      node.stands = () => Math.max(0, groundAt(node.position) - node.position.y);
      const pace = { ...tuning };
      all.set(who, { node, pace, walker: createWalker(node, { tuning: pace, blockers: s.blockers }), to: null });
      return node;
    },
    remove(who) {
      all.get(who)?.node.dispose();
      all.delete(who);
    },
    has: who => all.has(who),
    node: who => all.get(who)?.node,
    ids: () => [...all.keys()],
    nodes: () => [...all.values()].map(h => h.node),
    // Off to point, then(): when it gets there. null goes back to following.
    sendTo(who, point, then = null, { pace = T.speed, scared = false } = {}) {
      const hen = all.get(who);
      if (!hen || (hen.to && point && hen.to.point === point)) return;
      hen.pace.speed = pace;
      hen.scared = scared;
      hen.to = point ? { point, then } : null;
      if (point) go(hen, point, () => { hen.to = null; then?.(); });
      else hen.walker.stop();
    },
    sent: who => !!all.get(who)?.to,
    // Those on their way to where apart(from, to) says they know nothing of any more stop, and think again.
    lose(apart) {
      for (const hen of all.values()) {
        const point = hen.to?.point ?? (hen.walker.walking ? hen.goal : null);
        if (!point || !apart(hen.node.position, point)) continue;
        hen.to = hen.goal = null;
        hen.walker.stop();
      }
    },
    guide(who, point, { pace = T.speed, scared = false } = {}) {
      const hen = all.get(who);
      if (!hen || hen.to) return;
      hen.scared = scared;
      hen.pace.speed = pace;
      if (!point) hen.walker.stop();
      else if (!hen.walker.walking || !hen.goal || far(point, hen.goal) > T.retarget) {
        hen.goal = point;
        go(hen, point);
      }
    },
    march(who, { x, z, yaw }, cycles) {
      const hen = all.get(who);
      if (!hen || hen.to) return;
      hen.walker.stop();
      Object.assign(hen, { scared: false, goal: null, drill: { x, z, yaw, cycles } });
    },
    update(dtMs) {
      for (const hen of [...all.values()]) {
        if (s.still?.(hen.node.position.x, hen.node.position.z)) { // (on a stopped board: it stays just as it is; one just put there stands)
          if (!hen.posed) hen.node.animateHen(0);
          hen.posed = true;
          continue;
        }
        hen.posed = true;
        if (hen.drill) { drill(hen, dtMs); continue; }
        const before = { x: hen.node.position.x, z: hen.node.position.z };
        if (hen.walker.walking) hen.walker.update(dtMs);
        hen.stuck = hen.to && !hen.walker.walking ? (hen.stuck ?? 0) + dtMs : 0;
        if (hen.stuck > T.stuckMs) hen.to = null; // (something is in its way: it gives up, and thinks again)
        if (!hen.walker.walking) sink(hen.node, dtMs);
        if (all.has(hen.node.who)) hen.node.animateHen(dtMs, far(before, hen.node.position) > 0.01, hen.scared);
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
      if (s.noJeepHen || own()?.at !== 'jeep' || kit.driving || kit.park?.busy || kit.park?.inside || kit.park?.absent) return; // (no jeep here: it stays)
      const jeep = kit.jeep.position, d = far(s.player.position, jeep);
      if (!followers.has(who)) {
        if (d > T.leave && kit.jeep.henSeat && kit.gotOut) { // (he got out and walked off: it hops down beside the jeep and follows)
          const yaw = kit.jeep.rotation.y;
          followers.add(who, { x: jeep.x + Math.cos(yaw) * T.hop, z: jeep.z - Math.sin(yaw) * T.hop });
          kit.settle();
        }
        return;
      }
      if (d < T.back) followers.sendTo(who, jeep, () => { followers.remove(who); kit.settle(); }); // (he came back: back in)
      else if (d > T.leave && followers.sent(who)) followers.sendTo(who, null); // (he walked off again before it got there)
    },
  };
}
