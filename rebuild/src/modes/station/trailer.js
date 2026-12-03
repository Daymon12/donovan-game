// A towable trailer, its parking square, and four separately accessible cargo boxes.
import { modelRoot, place } from '../../kit/paint.js';
import { SIZE } from '../../kit/jeep.js';
import { createGrid } from '../../kit/grid.js';
import { boxFollowingChicken, packTrailer, placeTrailer, trailerOf, unpackTrailer } from '../../core/trailer.js';
import { chickenIds } from '../../core/inventory.js';
import { makeCrate } from '../../kit/crate.js';
import { TUNING } from './tuning.js';
import { PARKING_IDS } from './layout.js';

const T = TUNING.trailer, PARK = TUNING.trailerParking;
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function makeTrailer(scene) {
  const node = modelRoot('chicken-trailer', scene), M = BABYLON.MeshBuilder;
  node.kind = 'trailer';
  const box = (name, w, h, d, mat, x, y, z) => place(M.CreateBox(name, { width: w, height: h, depth: d }, scene), mat, node, x, y, z);
  const wood = node.material('#a98354'), metal = node.material('#626e58'), tyre = node.material('#292b27');
  box('trailer-bed', 57, 4, 62, wood, 0, 12, 0);
  box('drawbar', 7, 4, 27, metal, 0, 10, 40);
  for (const x of [-28, 28]) box('trailer-side', 3, 16, 62, metal, x, 20, 0);
  for (const z of [-30, 30]) box('trailer-end', 56, 12, 3, metal, 0, 18, z);
  const wheels = [-31, 31].map(x => {
    const wheel = M.CreateCylinder('trailer-wheel', { diameter: 22, height: 8, tessellation: 12 }, scene);
    place(wheel, tyre, node, x, 11, 0).rotation.z = Math.PI / 2;
    return wheel;
  });
  return { node, wheels };
}

export function createStationTrailer(scene, s, game) {
  const { jeep } = s.jeepKit, { save, station } = s;
  const { node, wheels } = makeTrailer(scene);
  const grid = createGrid(scene, 'trailerSquare');
  const shipGrid = createGrid(scene, 'shipTrailerSquare');
  const offset = SIZE.rear + T.offset * jeep.scaling.z;
  let boxes = [], previous = { x: jeep.position.x, z: jeep.position.z }, floating = false;
  const state = () => trailerOf(save, station);
  const towing = () => state().hitched;
  const towPoint = (extra = 0) => {
    const { x, z } = jeep.position, yaw = jeep.rotation.y, d = offset + extra;
    return { x: x - Math.sin(yaw) * d, z: z - Math.cos(yaw) * d };
  };

  function pose() {
    if (towing()) {
      node.parent = jeep;
      node.position.set(0, 0, -offset / jeep.scaling.z);
      node.rotation.y = 0;
      node.scaling.setAll(1);
    } else {
      const at = state().parking === 'ship' ? s.layout.trailerSpot() : state().at ?? s.layout.trailerSpot('station');
      node.parent = null;
      node.position.set(at.x, 0, at.z);
      node.rotation.y = at.turn;
      node.scaling.setAll(jeep.scaling.x);
    }
  }

  function refresh() {
    boxes.forEach(box => box.dispose());
    boxes = [];
    state().slots.forEach((slot, i) => {
      if (!slot) return;
      const box = makeCrate(scene, { item: game.lists.get('items', slot.item), count: slot.count });
      box.parent = node;
      box.kind = 'trailer-box';
      box.boxIndex = i;
      box.scaling.setAll(T.boxScale);
      box.position.set(i % 2 ? 13 : -13, 14, i < 2 ? 14 : -14);
      if (slot.who) {
        const M = BABYLON.MeshBuilder, band = box.material('#e0bb62');
        place(M.CreateBox('chicken-cargo-mark', { width: 22, height: 0.8, depth: 9 }, scene), band, box, 0, 34.5, 0);
      }
      boxes.push(box);
    });
    s.cargo.refresh();
  }

  const changed = ok => {
    if (ok) { pose(); refresh(); game.keep(); }
    return ok;
  };
  const set = (hitched, at = null, parking = null) => changed(placeTrailer(save, station, { hitched, at, parking }));
  const position = () => towing() ? towPoint() : node.position;
  const onSquare = (point, margin = 0) => ['ship', 'station'].find(where => s.layout.inTrailerSquare(point, margin, where)) ?? null;
  pose();
  refresh();
  s.blockers.add({ get x() { return position().x; }, get z() { return position().z; }, r: 24, h: 40, open: () => floating || towing() });

  return {
    node, towPoint, position, onSquare, towing, refresh, boxes: () => boxes,
    get floating() { return floating; },
    acceptsPoint: point => !floating && gap(position(), point) <= PARK.w / 2 + 8,
    lift() {
      if (save.hands || save.ship.trailer || s.jeepKit.park.busy || s.jeepKit.driving) return null;
      const point = position(), from = { x: point.x, z: point.z };
      if (towing()) node.rotation.y = jeep.rotation.y;
      floating = true;
      return { node, from, scale: jeep.scaling.x, reach: PARK.w / 2 };
    },
    placeLifted(pt) {
      const snap = onSquare(pt, 12), turn = node.rotation.y;
      const d = PARK.w / 2 - 6;
      const clear = [[0, 0], [-d, -d], [-d, d], [d, -d], [d, d]].every(([x, z]) => !s.blockers.blocked(pt.x + x, pt.z + z));
      if (!snap && !clear) return false;
      return placeTrailer(save, station, { hitched: false, parking: snap, at: snap ? null : { x: pt.x, z: pt.z, turn } });
    },
    finishLift() {
      floating = false;
      pose();
    },
    canTowAt(x, z, yaw) {
      if (!towing() || floating) return true;
      const c = Math.cos(yaw), sin = Math.sin(yaw), scale = jeep.scaling.x;
      const corners = [[-32, -30], [32, -30], [-32, 30], [32, 30]];
      return corners.every(([a, b]) => {
        const u = a * scale, v = b * scale - offset;
        return !s.blockers.blocked(x + c * u + sin * v, z - sin * u + c * v);
      });
    },
    hasChicken: who => state().slots.some(box => chickenIds(box).includes(who)),
    hopIn: who => changed(boxFollowingChicken(save, station, who)),
    park: where => !s.jeepKit.park.busy && set(false, null, where),
    onShipSquare: () => !towing() && state().parking === 'ship',
    hitchForLoad: () => set(true, null, 'ship'),
    hitch() {
      if (s.jeepKit.park.busy) return false;
      if (towing()) return set(false, { ...towPoint(), turn: jeep.rotation.y });
      return gap(position(), jeep.position) <= T.hitchReach && set(true);
    },
    exchange(i) {
      if (s.jeepKit.park.busy) return false;
      return changed(save.hands ? packTrailer(save, station) : unpackTrailer(save, station, i));
    },
    update() {
      if (!floating) pose();
      if (s.parkingPads?.moving(PARKING_IDS[1])) grid.hide();
      else grid.show([{ ...s.layout.trailerSpot('station'), bad: false }]);
      if (save.ship.trailer) shipGrid.hide();
      else shipGrid.show([{ ...s.layout.trailerSpot(), bad: false }]);
      const travel = gap(previous, jeep.position);
      if (towing()) wheels.forEach(wheel => { wheel.rotation.x += travel / 11; });
      previous = { x: jeep.position.x, z: jeep.position.z };
    },
  };
}
