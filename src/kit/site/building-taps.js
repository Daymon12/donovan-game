// The taps on the buildings of a landing site: the ones placed on its land (chicken planet's barn, pen, school and military, placed.js)
// and its storages. A long press lifts one with the Force (S265). Building itself happens on the big ship's board, not here (S617).
// A building that gives seeds (the barn, S312) opens onto a white spot in front of its door for each kind of seed, showing what it
// grows: a long press on one lifts a seed bag of it, free, as often as he likes (lift.js); another tap on the building shuts them.
// createSeedSpots(scene, s) gives { open, spots(), toggle(node), update() }; addBuildingTaps({ s, on, go, force }) the taps.
import { modelRoot } from '../paint.js';
import { makePad } from '../pad.js';
import { makeCargoItem } from '../crate.js';
import { CROPS, SEEDS } from '../../core/crops.js';
import { outOfFrame } from './placed.js';
import { TUNING } from './tuning.js';

const S = TUNING.seedSpots;

export function createSeedSpots(scene, s) {
  let spots = [], at = null;
  const close = () => { spots.forEach(n => n.dispose()); spots = []; at = null; };
  return {
    get open() { return !!at; },
    spots: () => spots,
    toggle(node) {
      const shut = at === node;
      close();
      if (!shut) {
        at = node;
        const bags = Object.keys(SEEDS), depth = s.placed.shape(node.entry.kind).d / 2;
        spots = bags.map((seed, i) => {
          const pad = modelRoot('seed-spot', scene), p = outOfFrame(node.entry, (i - (bags.length - 1) / 2) * S.gap, -depth - S.out);
          makePad(scene, pad, S.pad);
          pad.position.set(p.x, 0, p.z);
          const model = Object.assign(makeCargoItem(scene, CROPS[SEEDS[seed]].gives), { kind: null, parent: pad }); // (a touch on it is on its spot)
          model.scaling.setAll(S.model);
          return Object.assign(pad, { kind: 'seed-spot', seed, parent: s.root ?? null });
        });
      }
      s.feel.shake(node);
      return true;
    },
    // Shut when its building is gone or lifted away.
    update() {
      if (at && !s.placed.nodes().includes(at)) close();
    },
  };
}

// A tap on a storage with something in his hands walks him over to put it in; with empty hands it opens onto its circles (the
// inspection's, like a crate).
export function addBuildingTaps({ s, on, go, force }) {
  on('seed-spot', { hold: ({ node, gesture }) => force.begin({ kind: 'seed-spot', node }, gesture), tap: ({ node }) => s.feel.shake(node) });
  for (const kind of s.placed?.kinds ?? []) {
    on(kind, {
      hold: ({ node, gesture }) => force.begin({ kind, node }, gesture),
      tap: target => s.placed.tap(target) || (s.placed.gives(kind, 'seeds') && s.seedSpots.toggle(target.node)), // (the place first: S324)
    });
  }
  const stand = node => {
    const p = s.player.position, d = Math.hypot(p.x - node.position.x, p.z - node.position.z) || 1, r = TUNING.storage.stand;
    return { x: node.position.x + (p.x - node.position.x) / d * r, z: node.position.z + (p.z - node.position.z) / d * r };
  };
  on('storage', {
    tap: ({ node }) => (s.save.hands ? go(stand(node), () => s.storages.put(node), node) : s.inspection.toggle(node)),
    hold: ({ node, gesture }) => force.begin({ kind: 'storage', node }, gesture),
  });
}
