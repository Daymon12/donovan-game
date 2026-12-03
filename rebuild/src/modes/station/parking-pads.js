// Force placement for the two station parking rectangles away from the ship's ramp.
import { placeBuilding, looseOf } from '../../core/home.js';
import { createGrid } from '../../kit/grid.js';
import { PARKING_IDS } from './layout.js';
import { TUNING } from './tuning.js';

export function createStationParkingPads(scene, s) {
  const { layout, save, station } = s;
  const nodes = PARKING_IDS.map(id => Object.assign(new BABYLON.TransformNode(id, scene), { kind: 'parking-pad', parkingId: id }));
  const grid = createGrid(scene, 'parkingPlacement');
  let lifted = null;
  const pose = (node, at) => ({ x: at.x, z: at.z, turn: layout.snapTurn(node.rotation.y) });
  function sync() {
    for (const node of nodes) {
      if (node === lifted) continue;
      const at = layout.parkingSpot(node.parkingId);
      node.position.set(at.x, 0, at.z);
      node.rotation.y = at.turn;
    }
  }
  function fits(node, at) {
    const box = layout.parkingBox(node.parkingId, at);
    const r = TUNING.spots.crateR;
    return layout.parkingFits(node.parkingId, at) && !s.inspection.overlaps(box)
      && !looseOf(station).some(c => Math.abs(c.x - box.x) < box.w / 2 + r && Math.abs(c.z - box.z) < box.d / 2 + r);
  }
  sync();
  return {
    update: sync,
    moving: id => lifted?.parkingId === id,
    get active() { return !!lifted; },
    at(point) {
      return nodes.find(node => {
        const box = layout.parkingBox(node.parkingId, pose(node, node.position));
        return Math.abs(point.x - box.x) <= box.w / 2 && Math.abs(point.z - box.z) <= box.d / 2;
      });
    },
    tap(node) {
      return node.parkingId === PARKING_IDS[0] ? s.jeepKit.park.parkJeep('station') : s.trailer.park('station');
    },
    lift(node) {
      if (save.hands || s.jeepKit.park.busy) return null;
      lifted = node;
      const { x, z, d } = layout.parkingSpot(node.parkingId);
      return { node, from: { x, z }, reach: d / 2 };
    },
    rotate() { lifted.rotation.y = layout.quarter(lifted.rotation.y); },
    preview(point) {
      const at = pose(lifted, point);
      grid.show([{ ...layout.parkingBox(lifted.parkingId, at), bad: !fits(lifted, at) }]);
    },
    put(point) {
      const at = pose(lifted, point);
      return fits(lifted, at) && placeBuilding(save, lifted.parkingId, at, station);
    },
    finish() {
      lifted = null;
      grid.hide();
      sync();
    },
  };
}
