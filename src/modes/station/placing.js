// Dragging a model with a finger (or the mouse): out of the catalog with a hold, or out of one of the circles on the deck. Over a board it is
// at its full size with its squares on the ground, red where it cannot go, and let go there it stands there. Over a circle it goes in it;
// one from a circle let go on the bare deck empties that circle. Anywhere else nothing happens. A swipe on the catalog turns its page.
// While it lasts the gesture is its own, so nothing else moves. How a thing is grabbed is only here, apart from what it does (stock.js).
// createPlacing(scene, { site, boards, floors, screens, favorites, stock, K, root, level() }, { ray(x, y), done() }) gives { holding (the name, or null),
// land (where it would stand), gesture(g) (true when it is its), update(dtMs) }.
import { createGrid } from '../../kit/grid.js';
import { TUNING } from './tuning.js';

const P = TUNING.placing;
const kindOf = node => { for (let n = node; n; n = n.parent) if (n.kind) return n; return null; };
const meet = ({ origin: o, direction: d }, y) => {
  const k = (y - o.y) / d.y;
  return Number.isFinite(k) && k > 0 ? { x: o.x + d.x * k, y, z: o.z + d.z * k } : null;
};

export function createPlacing(scene, parts, { ray, done = () => {} }) {
  const { site, boards, floors, screens, favorites, stock, K, root, level } = parts;
  const floor = Object.assign(new BABYLON.TransformNode('placing', scene), { parent: root }), squares = createGrid(scene, 'placing', floor, { seen: true });
  let held = null, swipe = null, land = null; // (held: { name, from (the circle it came out of, or -1), model, own (its size), x, y })
  const under = (x, y) => { const hit = scene.pick(x, y); return hit?.hit ? { node: kindOf(hit.pickedMesh), point: hit.pickedPoint } : null; };
  // What is under the finger: { circle }, { board: point }, { deck: point } or { air: point }.
  const target = (x, y) => {
    const line = ray(x, y), hit = under(x, y);
    if (hit?.node?.kind === 'big-screen') return { air: hit.point };
    const deck = meet(line, favorites.y), q = deck && floors.at('upper', deck.x, deck.z);
    if (q && !q.solid && boards.spotAt(deck.x, deck.z) < 0) {
      const n = favorites.near(deck.x, deck.z);
      return n >= 0 ? { circle: n } : { deck };
    }
    const flat = meet(line, 0), on = flat && boards.at(flat.x, flat.z) && meet(line, site.heightAt(flat.x, flat.z));
    if (on && boards.at(on.x, on.z)) return { board: on };
    const { origin: o, direction: d } = line, far = P.far / K;
    return { air: { x: o.x + d.x * far, y: o.y + d.y * far, z: o.z + d.z * far } };
  };
  const show = () => {
    const at = target(held.x, held.y), { model, name, own } = held;
    land = at.board ? stock.lands(name, at.board) : null;
    favorites.light(at.circle ?? -1);
    const spot = land ? { ...land.at, y: site.heightAt(land.at.x, land.at.z) } : at.circle >= 0 ? { ...favorites.at(at.circle), y: favorites.y + P.lift }
      : at.deck ? { ...at.deck, y: favorites.y + P.lift } : at.air;
    model.position.set(spot.x, spot.y, spot.z);
    model.rotation.y = land?.turn ?? TUNING.favorites.turn;
    model.scaling.setAll(land ? own : own * TUNING.favorites.wide * TUNING.favorites.fills / K / stock.size(name));
    if (!land) return squares.hide(), at;
    floor.position.y = Math.max(...land.cells.map(c => site.heightAt(c.x, c.z)));
    squares.show(land.cells);
    return at;
  };
  const begin = (name, from, x, y) => {
    const model = stock.model(name);
    model.parent = root;
    held = { name, from, model, own: model.scaling.x, x, y };
    show();
  };
  const end = drop => {
    const { name, from, model } = held, at = drop ? show() : {}, to = land;
    model.dispose();
    squares.hide();
    favorites.light(-1);
    [held, land] = [null, null];
    if (to?.ok) stock.put(name, to);
    else if (to) return site.player.explorer?.shakeHead?.();
    else if (at.circle >= 0 && at.circle !== from) from >= 0 ? favorites.swap(from, at.circle) : favorites.put(at.circle, name);
    else if (at.deck && from >= 0) favorites.put(from, null);
    else return undefined;
    return done();
  };
  const grab = ({ type, x, y }) => {
    if (site.force?.active || level() !== 'upper') return false;
    const hit = under(x, y), { node, point } = hit ?? {};
    const own = node?.kind === 'favorite' ? favorites.has(node.circle) : null;
    if (own) { begin(own, node.circle, x, y); return true; }
    if (node?.kind !== 'big-screen' || !screens.itemAt(node, point)) return false;
    if (type === 'dragStart') swipe = { node, x };
    else begin(screens.itemAt(node, point), -1, x, y);
    return true;
  };
  return {
    get holding() { return held?.name ?? null; },
    get land() { return land; },
    gesture(g) {
      const { type, x, y } = g;
      if (type === 'hold' || type === 'dragStart') return !held && !g.right && grab(g);
      if (swipe) {
        if (type === 'dragEnd' && Math.abs(x - swipe.x) > P.swipe) screens.swipe(swipe.node, x < swipe.x ? 1 : -1);
        if (type === 'dragEnd' || type === 'release') swipe = null;
        return true;
      }
      if (!held) return false;
      if (type === 'drag' || type === 'holdMove') { Object.assign(held, { x, y }); show(); }
      if (type === 'dragEnd' || type === 'holdEnd') { Object.assign(held, { x, y }); end(true); }
      if (type === 'release' && held) end(false); // (a second finger came: nothing is placed)
      return true;
    },
    update() { if (held) show(); }, // (he may walk on while he drags)
  };
}
