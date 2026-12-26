// Force placement for the vehicles' parking spaces (the jeep's, the trailer's, the tractor's, the cruiser's, S340) away from the ship's ramp; a tap on
// one sends its vehicle there.
import { placeBuilding, looseOf } from '../../core/home.js';
import { createGrid } from '../grid.js';
import { PARKING_IDS } from './layout.js';
import { landingBox } from './landing.js';
import { TUNING } from './tuning.js';

export function createStationParkingPads(scene, s) {
  const { layout, save, station } = s;
  const nodes = PARKING_IDS.map(id => Object.assign(new BABYLON.TransformNode(id, scene), { kind: 'parking-pad', parkingId: id,
    parent: s.root ?? null }));
  const grid = createGrid(scene, 'parkingPlacement', s.root ?? null);
  let lifted = null;
  const kindAt = node => node.parkingId.split('-')[1];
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
    const r = TUNING.crate.r;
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
        if (!layout.parks(kindAt(node))) return false;
        const box = layout.parkingBox(node.parkingId, pose(node, node.position));
        return Math.abs(point.x - box.x) <= box.w / 2 && Math.abs(point.z - box.z) <= box.d / 2;
      });
    },
    tap(node) {
      const [jeep, trailer, tractor] = PARKING_IDS;
      const gone = { [jeep]: s.jeepKit.park.absent, 'station-cruiser-parking': !station.cruiser }[node.parkingId];
      if (gone) return s.walker.goTo(node.position); // (nothing to park)
      if (node.parkingId === jeep) return s.jeepKit.park.parkJeep('station');
      if (node.parkingId === trailer) return s.trailer.park('station');
      return (node.parkingId === tractor ? s.tractor : s.cruiser).toPad();
    },
    nodeOf: kind => nodes.find(node => node.parkingId === `station-${kind}-parking`),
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
    // Where it would be set down at point (landing.js).
    landing(point) {
      const at = pose(lifted, point), { w, d } = layout.parkingBox(lifted.parkingId, at);
      return landingBox(at, 0, w, d, { ok: fits(lifted, at) });
    },
    hide: () => grid.hide(),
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
