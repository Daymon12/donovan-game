// Draws a place's zombies (kit/horde.js): each gets its model while it is shown (not under the ground).
// Holes open, stay a while, fill in and fade; a knocked-out zombie bursts (kit/zombie.js). A hit flashes.
// createHordeView(scene, horde, tuning, { parent, groundAt(x, z) }) gives { models, update(dtMs), dispose() }; models is a Map from a zombie
// to its model, each at its own height as if the ground were flat (kit/site/stand.js lifts it onto it).
import { makeZombie, makeHole, makeBurst } from './zombie.js';

export function createHordeView(scene, horde, Z, { parent = null, groundAt = () => 0 } = {}) {
  const models = new Map(), holes = [], bursts = [];
  const onLand = (node, x, z) => { node.parent = parent; node.position.y += groundAt(x, z); return node; };
  const drop = z => {
    models.get(z)?.dispose();
    models.delete(z);
  };
  const events = () => {
    for (const e of horde.events.splice(0)) {
      if (e.type === 'hole') holes.push({ node: onLand(makeHole(scene, e.x, e.z, e.size), e.x, e.z), age: 0, id: e.id });
      if (e.type !== 'burst') continue;
      const burst = makeBurst(scene, e.x, e.z, e.kind, { size: e.size, ms: Z.burstMs });
      onLand(burst.root, e.x, e.z);
      bursts.push(burst);
    }
  };
  // A hole: opening while its zombie digs, then it stays, fills in, and its dirt fades away.
  const dig = dtMs => {
    const D = Z.dig;
    for (const h of [...holes]) {
      h.age += dtMs;
      const after = h.age - D.holeMs - D.climbMs - D.staysMs;
      h.node.open(Math.min(1, h.age / D.holeMs));
      if (after > 0) h.node.fill(Math.min(1, after / 500));
      if (after > 500) h.node.fade(Math.min(1, (after - 500) / D.fadeMs));
      if (after > 500 + D.fadeMs) {
        h.node.dispose();
        holes.splice(holes.indexOf(h), 1);
      }
    }
  };
  // One that dug itself up comes out lying down, then gets up.
  const pose = (z, model, dtMs) => {
    model.position.set(z.x, 0, z.z);
    model.rotation.y = z.heading;
    if (z.dug && z.state === 'rising') model.position.y = -Math.max(0, 1 - z.age / Z.dig.climbMs) * 30 * z.size;
    const k = Math.min(1, z.age / Z.types[z.kind].rise); // (it lies down the way it gets up, backwards)
    const up = z.state === 'down' ? 0 : z.state === 'rising' ? k : z.state === 'lying' ? 1 - k : null;
    model.animateZombie(dtMs, z.pace, { hurry: z.hurry, up, act: z.act });
    model.flash(z.flash > 0);
  };
  return {
    models,
    holes,
    update(dtMs) {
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
      holes.splice(0).forEach(h => h.node.dispose());
      bursts.splice(0).forEach(b => b.root.dispose());
    },
  };
}
