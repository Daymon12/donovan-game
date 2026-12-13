// Capsules on a landing site (S441, S444, S445, S447; the records are core/capsule.js): what CAPSULIZE on the hologram panel does
// for the thing it shows, and capsules breaking. A chicken of his (in a pen or walking about), a loose thing on the ground or a
// crate in a ship slot can be capsulized; nothing else yet. Pressed while the Force holds the thing, it is first put back where it
// came from. A capsule lying on the ground is very sensitive: once nothing is touching it, the first thing that comes within
// TUNING.capsule.touch of it (him, a vehicle, a chicken, a zombie) breaks it, and it becomes what it was. createCapsules(s, game)
// gives { offer(node), update() }.
import { looseOf } from '../../core/home.js';
import { capsulizeChicken, capsulizeLoose, capsulizeSlot, breakCapsule, isCapsule } from '../../core/capsule.js';
import { TUNING } from './tuning.js';

const flat = p => ({ x: p.x, z: p.z });

export function createCapsules(s, game) {
  const { save, station } = s, armed = new WeakSet();
  const hen = who => save.chickens.find(c => c.id === who);
  const done = ok => {
    if (!ok) return false;
    s.cargo.refresh();
    if (station.pen) s.pen.sync(station.pen);
    game.sound?.drum?.(true, 0.3);
    game.keep();
    return true;
  };
  // Where chicken who stands now (a walking one or one in the pen), or where its record last put it.
  const henAt = who => flat(s.followers.node(who)?.position ?? s.pen.nodes().find(n => n.who === who)?.position ?? hen(who)?.roam ?? s.player.position);
  const chicken = who => () => {
    s.force?.cancel();
    const at = henAt(who);
    if (!capsulizeChicken(save, station, who, at)) return false;
    s.followers.remove(who);
    return done(true);
  };
  const loose = ({ x, z }) => () => {
    s.force?.cancel();
    const list = looseOf(station), i = list.findLastIndex(c => c.x === x && c.z === z && !isCapsule(c));
    return done(i >= 0 && capsulizeLoose(save, station, i));
  };
  const slot = i => () => {
    s.force?.cancel();
    return done(capsulizeSlot(save, station, i));
  };
  // Anything near a capsule on the ground: him on foot, the vehicles, the chickens and the enemies.
  const touchers = () => [
    ...(s.player.isEnabled?.() !== false && !s.aboard ? [s.player.position] : []),
    s.jeepKit?.jeep?.position, s.tractor?.node?.position,
    ...s.followers.nodes().map(n => n.position), ...s.pen.nodes().map(n => n.position), ...(s.enemies?.() ?? []),
  ].filter(Boolean);
  const broke = (i, cap) => {
    const out = breakCapsule(save, station, i);
    if (out?.kind === 'chicken') s.followers.add(out.who, { x: cap.x, z: cap.z });
    return done(!!out);
  };
  return {
    // What CAPSULIZE does for node, or null when it cannot be capsulized (S444).
    offer(node) {
      const who = node?.who, c = who != null && hen(who);
      if (c && (station.pen?.includes(who) || c.roam?.station === station.id)) return chicken(who);
      const lying = Number.isInteger(node?.loose) && looseOf(station)[node.loose];
      if (lying && !isCapsule(lying)) return loose(lying);
      const box = node?.kind === 'slot' && save.ship.slots[node.slot];
      return box && box.item && !box.who && !isCapsule(box) ? slot(node.slot) : null;
    },
    update() {
      const near = touchers(), list = looseOf(station);
      for (let i = list.length - 1; i >= 0; i--) {
        const cap = list[i];
        if (!isCapsule(cap)) continue;
        const touched = near.some(p => Math.hypot(p.x - cap.x, p.z - cap.z) < TUNING.capsule.touch + (p.r ?? 0));
        if (!touched) armed.add(cap);
        else if (armed.has(cap)) broke(i, cap);
      }
    },
  };
}
