// From egg to chick, in the nest of a pen: a hen sits down in it and lays, the egg lies there and warms, rocks, cracks and opens, and a
// chick stands in the nest, looks about and comes out (coop.js guides it from then on). Its look: kit/nest-model.js. An egg waits with
// hatching while the pen is full. In the save a pen's eggs are how long each has to go (ms), the oldest first.
// createNests(s, game, { modelOf, room, rand }) (modelOf(pen): its model or null; room(pen): how many more chickens it can hold) gives
// { lay(pen, who) (this hen, sitting in it), show(pen), rise(dtMs) (the chicks just out), update(pen, dtMs, born(id)) (born: one is out) }.
import { outOfFrame } from './placed.js';
import { SHAPES } from '../farm-buildings.js';
import { STAGES } from '../nest-model.js';
import { HATCHES } from '../hen.js';
import { fetchHen } from '../hen-model.js';
import { TUNING } from './tuning.js';

const L = TUNING.life, N = SHAPES.pen.nest, GROW_MS = 500, SMALL = 0.4; // (how long the chick takes to stand up in its shell)

export function createNests(s, game, { modelOf, room, retire = () => {}, rand }) {
  const { save, station, followers } = s, rising = new Map(), laying = new Map(); // (laying: who laid last in each pen)
  let fetched = false;
  const hatch = pen => {
    if (room(pen) <= 0) retire(pen); // (when the pen is full, an adult chicken disappears to make room for the new chick)
    station.hatched = (station.hatched ?? 0) + 1;
    const id = `${station.id}-chick-${station.hatched}`, spot = modelOf(pen)?.nest.hatch() ?? { x: 0, z: 0 };
    const at = outOfFrame(pen, N.x + spot.x, N.z + spot.z);
    save.chickens.push({ id, color: HATCHES[Math.floor(rand() * HATCHES.length)], xp: 0, age: 0, soldier: false, farmer: false, home: pen.id,
      at: 'station', roam: { station: station.id, x: at.x, z: at.z, pen: pen.id } });
    const node = followers.add(id, at);
    node.rotation.y = (pen.turn ?? 0) + Math.PI; // (it looks out over the pen)
    node.scaling.setAll(SMALL);
    rising.set(id, 0);
    game.sound?.cluck?.();
    return id;
  };
  const rise = dtMs => {
    for (const [id, ms] of rising) {
      const node = followers.node(id);
      if (node && s.still?.(node.position.x, node.position.z)) continue;
      const k = Math.min(1, (ms + dtMs) / GROW_MS);
      node?.scaling.setAll(SMALL + (1 - SMALL) * k);
      if (k < 1 && node) rising.set(id, ms + dtMs);
      else rising.delete(id);
    }
  };
  return {
    lay(pen, who) {
      (pen.eggs ??= []).push(L.eggMs);
      const hen = followers.node(who);
      if (hen) hen.sitting = true;
      laying.set(pen.id, who);
    },
    // (the egg just laid is under the hen until she gets up)
    show(pen) {
      const eggs = pen.eggs ?? [], nest = modelOf(pen)?.nest;
      nest?.setEggs(followers.node(laying.get(pen.id))?.sitting ? eggs.slice(0, -1) : eggs);
      if (eggs.length && nest && !fetched) fetched = !!fetchHen(nest.getScene?.() ?? nest.scene, 'chick');
    },
    rise,
    update(pen, dtMs, born) {
      modelOf(pen)?.nest.update(dtMs);
      if (!pen.eggs?.length) return;
      pen.eggs = pen.eggs.map(ms => ms - dtMs); // (eggs always count down and hatch; full pens retire an adult to make room)
      while (pen.eggs.length && pen.eggs[0] <= 0) {
        pen.eggs.shift();
        born(hatch(pen));
        game.keep();
      }
      this.show(pen);
    },
  };
}
