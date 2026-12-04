// Draws a place's zombies (kit/horde.js) and keeps it light (S288, S292): a zombie gets a model only while it is shown (on top in
// the open, or climbing out of its hole), and the model goes as soon as it walks into the trees, where it is only a position.
// Holes open, stay a while, fill in and fade (the old updateDiggers); a knocked-out zombie bursts (kit/zombie.js). A hit flashes.
// createHordeView(scene, horde, tuning) gives { models, update(dtMs), dispose() }; models is a Map from a zombie to its model.
import { makeZombie, shuffle, flash, makeHole, makeBurst } from './zombie.js';

export function createHordeView(scene, horde, Z) {
  const models = new Map(), holes = [], bursts = [];
  const drop = z => {
    models.get(z)?.dispose();
    models.delete(z);
  };
  const events = () => {
    for (const e of horde.events.splice(0)) {
      if (e.type === 'hole') holes.push({ node: makeHole(scene, e.x, e.z, e.size, Z.scale), age: 0, id: e.id });
      if (e.type === 'burst') bursts.push(makeBurst(scene, e.x, e.z, e.kind, { size: e.size, ms: Z.burstMs }));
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
  // A zombie climbing out rises from below the ground, rocking a little (the old climb).
  const pose = (z, model) => {
    model.position.set(z.x, 0, z.z);
    model.rotation.y = z.heading;
    if (z.state === 'digging') {
      const k = Math.min(1, (z.age - Z.dig.holeMs) / Z.dig.climbMs);
      model.position.y = -(1 - k) * 70 * z.size;
      model.rotation.z = Math.sin(z.age / 60) * 0.12 * (1 - k);
    } else model.rotation.z = 0;
    shuffle(model, z.walked, horde.clock);
    flash(model, z.flash > 0);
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
        if (!models.has(z)) models.set(z, makeZombie(scene, z.kind));
        pose(z, models.get(z));
      }
    },
    dispose() {
      for (const z of [...models.keys()]) drop(z);
      holes.splice(0).forEach(h => h.node.dispose());
      bursts.splice(0).forEach(b => b.root.dispose());
    },
  };
}
