// What stands on the board (S697, S705): the vehicles the capsule on the pod holds, life size, and things and chickens set down there. They
// show once the board is out, growing up out of it, and shrink away when the capsule is lifted off. Only how they are drawn is touched, and
// only between the site's own updates (before, after). createGarage(site, { projector, decks, turf })
// (decks: aboard.js createDecks; turf: the board's land, which grows and sinks with them) gives
// { standing() (the vehicles on the board, { kind: { x, z, turn } }), inside(x, z) (is a spot the board's, not the ship's), needs(origin, cell)
// (the fewest squares that hold them), room(x, z, heading, box) (a vehicle stays on the ship's floors and the board), appear(), vanish(),
// before(), after(dtMs) }.
import { TUNING } from './tuning.js';

export function createGarage(site, { projector, decks, turf }) {
  const T = TUNING.garage, { station } = site;
  let rise = 0, land = 0, hidden = [], ghosts = []; // (hidden: [node, its own scale]; ghosts: what has just gone into the capsule)
  const inside = (x, z) => decks.outside(x, z);
  const where = {
    jeep: () => {
      const { jeep, park } = site.jeepKit;
      return park.absent || park.inside ? null : { x: jeep.position.x, z: jeep.position.z, turn: jeep.rotation.y };
    },
    cruiser: () => (station.cruiser ? site.cruiser.position() : null),
    tractor: () => (station.tractor ? site.tractor.position() : null),
    trailer: () => {
      if (!station.trailer) return null;
      const { x, z, turn } = site.trailer.frame(), jeep = site.trailer.towing() && where.jeep();
      return !site.trailer.towing() || (jeep && inside(jeep.x, jeep.z)) ? { x, z, turn } : null; // (towed, it goes where the jeep goes)
    },
  };
  const standing = () => Object.fromEntries(Object.entries(where).map(([kind, at]) => [kind, at()])
    .filter(([kind, at]) => at && (inside(at.x, at.z) || (kind === 'trailer' && site.trailer.towing()))));
  const nodes = () => ({ jeep: site.jeepKit.jeep, cruiser: site.cruiser.node, tractor: site.tractor.node, trailer: site.trailer.node });
  const vehicles = () => Object.keys(standing()).map(kind => nodes()[kind]).filter(node => !node.parent || node.parent === site.root);
  const things = () => [...site.cargo.nodes().filter(n => n.loose !== undefined), ...site.followers.nodes(), ...site.fences.nodes(),
    ...(site.placed?.nodes() ?? []), ...(site.storages?.nodes() ?? []), ...(site.farmyard?.fields.nodes() ?? [])]
    .filter(n => inside(n.position.x, n.position.z));
  const copy = ({ x, y, z }) => ({ x, y, z });
  const shrink = (node, own, k) => node.scaling.set(own.x * k, own.y * k, own.z * k);
  return {
    standing, inside,
    needs(origin, cell) {
      const all = Object.values(standing());
      const across = Math.max(0, ...all.map(p => Math.abs(p.x - origin.x) + T.round)) * 2 / cell;
      return [2 * Math.ceil(across / 2), Math.ceil(Math.max(0, ...all.map(p => origin.z - p.z + T.round)) / cell)];
    },
    // Every corner of it on a floor: out past the ship, that is the board (while it is out) or the strip to it.
    room(x, z, heading, { half, front, rear }) {
      const c = Math.cos(heading), t = Math.sin(heading);
      return [[-half, -rear], [half, -rear], [-half, front], [half, front]].every(([u, v]) => {
        const px = x + c * u + t * v, pz = z - t * u + c * v;
        return !decks.outside(px, pz) || decks.floorOut(px, pz);
      });
    },
    appear() { [rise, ghosts] = [0, []]; },
    vanish() {
      ghosts = rise > 0 ? vehicles().map(node => ({ node, at: copy(node.position), turn: node.rotation.y, own: copy(node.scaling), left: T.goneMs })) : [];
      rise = 0;
    },
    before() {
      for (const [node, own] of hidden) {
        if (node.isDisposed?.()) continue;
        node.scaling.set(own.x, own.y, own.z);
        node.setEnabled(true);
      }
      hidden = [];
      for (const g of ghosts) { shrink(g.node, g.own, 1); g.node.setEnabled(false); }
      ghosts = ghosts.filter(g => g.left > 0);
    },
    after(dtMs) {
      land = projector.out >= 1 && site.ground ? Math.min(1, land + dtMs / T.riseMs) : Math.max(0, land - dtMs / T.goneMs);
      turf.grow(1 - (1 - land) ** 3);
      rise = projector.out >= 1 ? Math.min(1, rise + dtMs / T.riseMs) : 0;
      const all = [...vehicles(), ...things()];
      for (const node of all) node.away = rise < 1; // (the scanner passes over what is not out yet)
      if (rise < 1) {
        for (const node of all) {
          const own = copy(node.scaling);
          hidden.push([node, own]);
          if (rise > 0) shrink(node, own, 1 - (1 - rise) ** 3);
          else node.setEnabled(false);
        }
      }
      for (const g of ghosts) {
        g.left -= dtMs;
        g.node.setEnabled(g.left > 0);
        g.node.position.set(g.at.x, g.at.y, g.at.z);
        g.node.rotation.y = g.turn;
        shrink(g.node, g.own, Math.max(0.001, g.left / T.goneMs));
      }
    },
  };
}
