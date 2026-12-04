// Opening a crate exposes its contents on nearby circles. Each exposed item can be picked up separately. A storage (S230) opens the
// same way onto double a crate's circles, in two rows.
import { canPutBoxItem, looseOf, putBoxItem, takeBoxItem } from '../../core/home.js';
import { trailerOf, unpackTrailer } from '../../core/trailer.js';
import { chickenIds } from '../../core/inventory.js';
import { makeCargoItem } from '../crate.js';
import { makeHen } from '../hen.js';
import { makePad } from '../pad.js';
import { lightPad } from '../controls/touch.js';
import { modelRoot } from '../paint.js';
import { RULES } from '../../core/rules.js';
import { storageBox } from '../../core/storage.js';
import { TUNING } from './tuning.js';

const { pad, gap, offset } = TUNING.inspection;
const CRATE = [[-gap, offset], [0, offset], [gap, offset], [-gap / 2, offset + gap], [gap / 2, offset + gap]];
const STORE = [0, 1].flatMap(row => [-2, -1, 0, 1, 2].map(i => [i * gap + row * gap / 2, offset + 8 + row * gap]));
const directions = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const radius = pad / 2 + 2;

export function createInspection(scene, s, lists) {
  const root = modelRoot('crate-inspection', scene), { save, station } = s;
  const ghost = modelRoot('crate-placement', scene);
  let circles = [], opened = null, drawn = null, contents = [];
  root.setEnabled(false);
  ghost.setEnabled(false);
  let previewPads = [], previousPreview = null, footprint = CRATE;
  const makeCircles = () => footprint.map(() => {
    const node = modelRoot('inspection-circle', scene), item = makeCargoItem(scene, opened.who ? 'rock' : opened.item ?? 'rock');
    node.parent = root;
    makePad(scene, node, pad);
    item.parent = node;
    return { node, item };
  });

  function lookup(node) {
    if (node.kind === 'slot') return null;
    if (node.kind === 'storage') {
      storageBox(station, node.storage); // (an empty one opens onto empty circles)
      return { slots: station.storages[node.storage].slots, index: 0, model: node, at: node.position, room: RULES.storageSlots };
    }
    if (node.kind === 'trailer-box' && !save.ship.trailer) {
      const at = node.getAbsolutePosition?.() ?? s.trailer.position();
      return { slots: trailerOf(save, station).slots, index: node.boxIndex, model: node, at, trailer: true };
    }
    if (node.spot !== undefined) {
      const model = s.cargo.nodes().find(n => n.kind === 'crate' && n.spot === node.spot);
      return { slots: station.floor.slots, index: node.spot, model, at: s.rooms.floor[node.spot].position };
    }
    return { slots: looseOf(station), index: node.loose, model: node, at: node.position, loose: true };
  }

  function models() {
    return [...s.cargo.nodes(), ...s.trailer.boxes(), ...(s.storages?.nodes() ?? [])].filter(n => n.kind !== 'held' && n.kind !== 'loose-item');
  }

  function live() {
    if (!opened) return null;
    return models().map(lookup).find(source => source?.model && source.slots[source.index] === opened) ?? null;
  }

  function fixedPads() {
    const ship = save.ship.slots.map((_, i) => ({ ...s.layout.slot(i, save.ship.slots.length), radius: TUNING.slots.pad / 2 + 2 }));
    const floor = s.rooms.floor.map(n => ({ x: n.position.x, z: n.position.z, radius: TUNING.spots.pad / 2 + 2 }));
    return [...ship, ...floor];
  }

  function layout(at, reserveOpen = false, shape = footprint) {
    const reserved = reserveOpen ? [...fixedPads(), ...reservedPads()] : fixedPads();
    const free = ({ x, z }) => [[0, 0], [-radius, 0], [radius, 0], [0, -radius], [0, radius]]
      .every(([dx, dz]) => !s.blockers.blocked(x + dx, z + dz))
      && !reserved.some(circle => distance(circle, { x, z }) < radius + circle.radius);
    let best = [], score = -1;
    for (const [dx, dz] of directions) {
      const row = shape.map(([side, out]) => {
        const x = at.x - dz * side + dx * out, z = at.z + dx * side + dz * out;
        return { x, z, free: free({ x, z }) };
      });
      const count = row.filter(p => p.free).length;
      if (count === shape.length) return row;
      if (count > score) { best = row; score = count; }
    }
    return best;
  }

  const reservedPads = () => (drawn?.positions ?? []).filter(p => p.free).map(p => ({ ...p, radius }));
  const clearance = (point, r) => !reservedPads().some(p => distance(p, point) < p.radius + r);
  const overlaps = box => reservedPads().some(p => {
    const dx = Math.max(0, Math.abs(p.x - box.x) - box.w / 2), dz = Math.max(0, Math.abs(p.z - box.z) - box.d / 2);
    return Math.hypot(dx, dz) < p.radius;
  });

  function preview(at, bodyClear = true) {
    if (!at) { ghost.setEnabled(false); previousPreview = null; return false; }
    if (previousPreview?.bodyClear === bodyClear && distance(previousPreview, at) < 2) return previousPreview.opens;
    const positions = layout(at, true, CRATE);
    const ringsClear = positions.every(p => p.free), opens = bodyClear && ringsClear;
    previousPreview = { x: at.x, z: at.z, bodyClear, opens };
    if (!bodyClear && ringsClear) { ghost.setEnabled(false); return false; }
    if (!previewPads.length) previewPads = CRATE.map(() => {
      const node = modelRoot('crate-placement-circle', scene);
      node.parent = ghost;
      makePad(scene, node, pad).isPickable = false;
      return node;
    });
    ghost.setEnabled(true);
    positions.forEach(({ x, z, free }, i) => {
      const node = previewPads[i];
      node.position.set(x, 0, z);
      if (free) lightPad(node, 1);
      else node.ring.material.emissiveColor = BABYLON.Color3.FromHexString('#ff3b3b');
    });
    return opens;
  }

  function syncContents() {
    const desired = opened.who ? chickenIds(opened) : Array(opened.count).fill(true);
    contents = footprint.map((_, i) => {
      const found = desired.indexOf(contents[i]);
      return found < 0 ? null : desired.splice(found, 1)[0];
    });
    contents = contents.map(entry => entry ?? desired.shift() ?? null);
  }

  function draw(positions) {
    if (!circles.length) circles = makeCircles();
    syncContents();
    circles.forEach((circle, i) => {
      const { node } = circle;
      const { x, z, free } = positions[i];
      const entry = free ? contents[i] : null;
      const who = typeof entry === 'string' ? entry : null;
      node.position.set(x, 0, z);
      node.kind = free ? 'crate-item' : null;
      node.occupied = !!entry;
      node.ring.isPickable = free;
      if (entry === true && circle.item.item !== opened.item) { // (an empty crate's circles take the kind of its first)
        circle.item.dispose();
        circle.item = makeCargoItem(scene, opened.item);
        circle.item.parent = node;
      }
      circle.item.setEnabled(entry === true);
      if (circle.hen?.who !== who) {
        circle.hen?.dispose();
        circle.hen = who ? makeHen(scene, save.chickens.find(c => c.id === who)) : null;
        if (circle.hen) Object.assign(circle.hen, { who, kind: null, parent: node });
      }
    });
    root.setEnabled(true);
  }

  const update = () => {
    const source = live();
    root.setEnabled(!!source);
    if (!source) { drawn = null; return; }
    const samePlace = drawn && distance(drawn, source.at) < 3;
    if (samePlace && drawn.model === source.model && drawn.count === opened.count) return;
    const positions = samePlace ? drawn.positions : layout(source.at);
    if (!positions.every(p => p.free)) { source.model.setOpen(false); opened = drawn = null; root.setEnabled(false); return; }
    source.model.setOpen(true);
    draw(positions);
    drawn = { model: source.model, count: opened.count, x: source.at.x, z: source.at.z, positions };
  };

  const nodes = () => drawn ? circles.map(c => c.node).filter(n => n.kind) : [];
  const eligible = (node, source) => !!source && nodes().includes(node) && !contents[circles.findIndex(c => c.node === node)]
    && canPutBoxItem(save, lists, { ...source, box: opened }, station);

  return {
    update,
    preview,
    clearance,
    overlaps,
    canPlace: point => clearance(point, TUNING.spots.crateR) && layout(point, true, CRATE).every(p => p.free),
    at(point) {
      return nodes().filter(node => distance(node.position, point) <= pad / 2 + 8)
        .sort((a, b) => distance(a.position, point) - distance(b.position, point))[0] ?? null;
    },
    nodes,
    canPut: node => eligible(node, live()),
    put(node) {
      const source = live();
      if (!eligible(node, source)) return null;
      const entry = save.hands.who ?? true;
      const origin = { ...source, box: opened };
      if (!putBoxItem(save, lists, origin, station)) return null;
      contents[circles.findIndex(c => c.node === node)] = entry;
      return origin;
    },
    toggle(node) {
      if (node.kind === 'slot') { s.feel.shake(node.item); return false; }
      const source = lookup(node), box = source?.slots[source.index];
      if (!box || box.single || (box.who && !source.trailer) || !source.model?.setOpen) return false;
      const opening = opened !== box, shape = source.room ? STORE : CRATE;
      if (opening) {
        s.feel.shake(source.model);
        if (!layout(source.at, false, shape).every(p => p.free)) return false;
        if (shape !== footprint) { circles.forEach(c => c.node.dispose()); circles = []; footprint = shape; }
      }
      live()?.model.setOpen(false);
      opened = opening ? box : null;
      contents = [];
      drawn = null;
      update();
      return true;
    },
    take(node, { force = false } = {}) {
      const source = live();
      const index = circles.findIndex(c => c.node === node && node.kind === 'crate-item');
      if (!source || index < 0 || !contents[index]) return null;
      const circle = circles[index];
      const origin = { ...source, box: opened };
      if (circle.hen) {
        if (force) { s.feel.shake(circle.hen); return null; }
        if (!unpackTrailer(save, station, source.index, circle.hen.who)) return null;
      } else if (!takeBoxItem(save, origin, station)) return null;
      contents[index] = null;
      return origin;
    },
  };
}
