// Draws a place's zombies (kit/horde.js): each gets its model while it is shown (not under the ground).
// Holes open, stay a while, fill in and fade; a knocked-out zombie bursts (kit/zombie.js). A hit flashes.
// createHordeView(scene, horde, tuning, { parent, groundAt(x, z) }) gives { models, update(dtMs), dispose() }; models is a Map from a zombie
// to its model, each at its own height as if the ground were flat (kit/site/stand.js lifts it onto it).
import { makeZombie, makeBurst, makeShieldHit } from './zombie.js';
import { makeBoil, makeEruption } from './boil.js';

export function createHordeView(scene, horde, Z, { parent = null, groundAt = () => 0 } = {}) {
  const models = new Map(), holes = [], bursts = [];
  let clock = 0;
  const onLand = (node, x, z) => { node.parent = parent; node.position.y += groundAt(x, z); return node; };
  const drop = z => {
    models.get(z)?.dispose();
    models.delete(z);
  };
  const events = () => {
    for (const e of horde.events.splice(0)) {
      if (e.type === 'hole') {
        const boss = e.size > 1.8, y = groundAt(e.x, e.z);
        const boil = makeBoil(scene, e.x, e.z, { boss, parent, y, turn: e.id * 1.7 });
        holes.push({ node: boil.root, boil, boss, x: e.x, z: e.z, y, age: 0, popped: false, id: e.id });
      }
      if (e.type === 'shield') {
        const hit = makeShieldHit(scene, e.x, e.z, e.heading, e.size, { boss: !!e.boss });
        onLand(hit.root, e.x, e.z);
        bursts.push(hit);
      }
      if (e.type !== 'burst') continue;
      const burst = makeBurst(scene, e.x, e.z, e.kind, { size: e.size, ms: Z.burstMs });
      onLand(burst.root, e.x, e.z);
      bursts.push(burst);
    }
  };
  // Respawn boil: swells with smoke, erupts into a crater as the new zombie claws out, then sinks back into the scorched earth.
  const dig = dtMs => {
    const D = Z.dig;
    for (const h of [...holes]) {
      h.age += dtMs;
      h.boil.tick(clock);
      if (!h.popped) {
        if (h.age < D.holeMs) { h.boil.setGrowth(h.age / D.holeMs, clock); continue; }
        h.popped = true;
        h.boil.rupture();
        bursts.push(makeEruption(scene, h.x, h.z, { boss: h.boss, parent, y: h.y }));
      }
      const after = h.age - D.holeMs - D.climbMs - D.staysMs;
      if (after > 0) h.boil.shrink(Math.min(1, after / (500 + D.fadeMs)));
      if (after > 500 + D.fadeMs) {
        h.boil.dispose();
        holes.splice(holes.indexOf(h), 1);
      }
    }
  };
  // One that dug itself up punches one arm & shoulder up out of the boil first, clawing upward, then heaves to its feet.
  const pose = (z, model, dtMs) => {
    model.position.set(z.x, 0, z.z);
    model.rotation.y = z.heading;
    const climb = z.dug && z.state === 'rising' ? Math.min(1, z.age / (Z.dig.climbMs * 1.5)) : 1;
    if (climb < 1) model.position.y = -((1 - climb) ** 1.35) * 66 * z.size;
    if (model.shadow) model.shadow.visibility = climb;
    const k = Math.min(1, z.age / Z.types[z.kind].rise); // (it lies down the way it gets up, backwards)
    const up = z.state === 'down' ? 0 : z.state === 'rising' ? (z.dug ? 0.28 + k * 0.72 : k) : z.state === 'lying' ? 1 - k : null;
    model.animateZombie(dtMs, z.pace, { hurry: z.hurry, up, act: z.act, pound: z.pound ?? 0, hunch: z.hunch ?? 0,
      twitch: z.twitch ?? 0, tilt: z.tilt ?? 0, frenzy: !!z.frenzy, climb });
    model.flash(z.flash > 0);
  };
  return {
    models,
    holes,
    update(dtMs) {
      clock += dtMs;
      events();
      dig(dtMs);
      for (const b of [...bursts]) if (!b.update(dtMs)) bursts.splice(bursts.indexOf(b), 1);
      for (const z of [...models.keys()]) if (!horde.zombies.includes(z) || !horde.shown(z)) drop(z);
      for (const z of horde.zombies) {
        if (!horde.shown(z)) continue;
        if (!models.has(z)) models.set(z, Object.assign(makeZombie(scene, z.kind), { parent }));
        pose(z, models.get(z), dtMs);
      }
    },
    dispose() {
      for (const z of [...models.keys()]) drop(z);
      holes.splice(0).forEach(h => h.boil.dispose());
      bursts.splice(0).forEach(b => b.root.dispose());
    },
  };
}
