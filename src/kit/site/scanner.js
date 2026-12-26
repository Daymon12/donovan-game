// Landing-site adapter for the scanner: existing Force lift kinds, visible targets and a world-space aim endpoint.
import { can, membersOf } from '../../core/groups.js';
import { createScannerStick, enters, scanTarget, SCAN } from '../controls/scanner-stick.js';
import { cameraAxes } from '../controls/stick.js';
import { thingFacts } from './inspect.js';
import { knows, learn, kindOf, scanTimeOf } from '../../core/known.js';
import { trailerOf } from '../../core/trailer.js';
import { ridden } from './ridden.js';
import { TUNING } from './tuning.js';

const CARGO = new Set(['crate', 'loose-item', 'slot', 'trailer-box', 'crate-item', 'chicken', 'walking-hen', 'jeep-hen']);

// The hologram panel for node (S430): a finished scan says SUCCESS (S453); a thing that can be capsulized is offered CAPSULIZE (S444).
export function lookAt(s, node, { scanned = false } = {}) {
  if (s.building?.()) return void s.hologram?.close?.(); // (building, no panel: the ring rotates and sets down)
  const facts = s.inspectors?.map(f => f(node)).find(Boolean) ?? thingFacts(node); // (anything scanned has a panel, S431)
  s.hologram?.open(node, facts, { success: scanned, capsulize: s.capsules?.offer(node) ?? null });
}

// keep(): saves, once a scan has taught a new kind (S446).
export function createSiteScanner(scene, s, forceStick, keep = () => {}) {
  const player = s.player;
  const from = () => new BABYLON.Vector3(player.position.x, player.position.y + 35, player.position.z);
  const center = node => {
    const bounds = node.getHierarchyBoundingVectors?.();
    return bounds ? bounds.min.add(bounds.max).scale(0.5) : node.getAbsolutePosition().clone();
  };
  const sees = (node, spot) => {
    const start = from(), delta = spot.subtract(start), length = delta.length();
    if (length < 1) return false;
    const hit = scene.pickWithRay(new BABYLON.Ray(start, delta.scale(1 / length), length), mesh =>
      mesh.isPickable && mesh.isEnabled() && mesh.isVisible && !mesh.isDescendantOf(player));
    return !hit?.hit || hit.pickedMesh === node || hit.pickedMesh.isDescendantOf(node);
  };
  // Its middle, or failing that its top: the floor must not hide a low thing (a log lying on it).
  const visible = node => {
    const middle = center(node), top = node.getHierarchyBoundingVectors?.().max.y;
    return sees(node, middle) || (top !== undefined && sees(node, new BABYLON.Vector3(middle.x, top - 2, middle.z)));
  };
  // Where the free laser ends: on the first solid thing in its way, else at its full reach.
  const reach = direction => {
    const start = from(), way = new BABYLON.Vector3(direction.x, 0, direction.z);
    const hit = scene.pickWithRay?.(new BABYLON.Ray(start, way, SCAN.range), mesh =>
      mesh.isPickable && mesh.isEnabled() && mesh.isVisible && mesh.visibility > 0 && !mesh.isDescendantOf(player));
    if (hit?.hit && hit.pickedPoint) return hit.pickedPoint;
    return new BABYLON.Vector3(start.x + way.x * SCAN.range, start.y, start.z + way.z * SCAN.range);
  };
  // While he drives, the Force reaches anything but a vehicle (SPEC: from any vehicle he drives, on anything but a vehicle).
  const driving = () => !!(s.jeepKit?.driving || ridden(s));
  const eligible = node => node.kind && node !== player && !node.away && !node.isDescendantOf?.(player) &&
    !(driving() && membersOf('vehicle').includes(node.kind)) &&
    (can(node.kind, 'lift') || CARGO.has(node.kind) || !!s.floaters?.[node.kind] || membersOf('enemy').includes(node.kind)) &&
    (node.kind !== 'crop' || !!s.building?.()); // (zombies: a look; a crop only moves while he builds)
  const things = () => [...scene.transformNodes ?? [], ...scene.meshes ?? []].filter(eligible);
  // The first thing to grab that the laser runs into, the way he faces.
  const struck = way => {
    let best = null, nearest = SCAN.range;
    for (const node of things()) {
      const box = node.isEnabled() && node.getHierarchyBoundingVectors?.(), d = box ? enters(from(), way, box) : null;
      if (d !== null && d < nearest && visible(node)) [best, nearest] = [node, d];
    }
    return best;
  };
  // Build mode's snap: all he can grab within the cone the way he faces, nearest first.
  // Up on his jetpack, what is near the pointer comes first (all round it, or the way the thumbstick is pushed).
  const around = way => {
    const spot = s.pointer?.(), ry = player.rotation.y, round = way.x * Math.sin(ry) + way.z * Math.cos(ry) > 0.999;
    const near = spot ? within(spot, way, TUNING.loft.reach, round ? -1 : SCAN.snapCone) : [];
    return [...new Set([...near, ...within(player.position, way, SCAN.snapRange, SCAN.snapCone)])];
  };
  const within = (at, way, range, cone) => {
    const far = node => { const p = node.getAbsolutePosition?.() ?? node.position; return [p.x - at.x, p.z - at.z]; };
    return things().map(node => { const [x, z] = far(node); return { node, x, z, d: Math.hypot(x, z) }; })
      .filter(({ node, x, z, d }) => d >= 1 && d <= range && (x * way.x + z * way.z) / d >= cone &&
        node.isEnabled?.() !== false && !node.isDisposed?.() && visible(node))
      .sort((a, b) => a.d - b.d).map(({ node }) => node);
  };
  // The kind a node counts as for the scanner (core/known.js): a cargo slot or trailer box by what it holds.
  const boxOf = node => (node.kind === 'slot' ? s.save.ship.slots[node.slot]
    : node.kind === 'trailer-box' ? trailerOf(s.save, s.station)?.slots[node.boxIndex] : null);
  const kindHere = node => kindOf(sourceOf(node), boxOf(node));
  const sourceOf = node => {
    const id = node === s.ship ? 'ship' : undefined;
    return id ? { node, kind: 'building', id } : { node, kind: node.kind };
  };
  const ready = () => !s.exiting && !s.aboard && !s.departure?.active && !s.loading?.busy && !s.save.hands &&
    (player.isEnabled() || driving()) && !s.chop?.working; // (from the seat too, S427)
  const stick = createScannerStick({
    player, force: s.force, forceStick, view: () => cameraAxes(scene.activeCamera),
    struck, around, instant: () => !!s.building?.(),
    // Where the held thing stands on the floor, in the same canvas pixels the fingers use, so the grip starts on it.
    anchor: () => {
      const node = player.forceTarget, camera = scene.activeCamera, engine = scene.getEngine?.();
      if (!node || !camera || !engine) return null;
      const w = engine.getRenderWidth(), h = engine.getRenderHeight(), k = engine.getHardwareScalingLevel();
      const p = BABYLON.Vector3.Project(new BABYLON.Vector3(node.position.x, 0, node.position.z), BABYLON.Matrix.Identity(),
        scene.getTransformMatrix(), camera.viewport.toGlobal(w, h));
      return { x: p.x * k, y: p.y * k };
    },
    // The board the fingers move on (canvas pixels), so a finger at its edge can keep pushing.
    screen: () => {
      const canvas = scene.getEngine?.().getRenderingCanvas?.();
      return canvas ? { w: canvas.clientWidth, h: canvas.clientHeight } : null;
    },
    // A lock on something that can say what it is opens the hologram panel (S430); a zombie is looked at, never lifted.
    inspect: (node, how) => lookAt(s, node, how),
    onSelect: node => (s.scannerMode === 'capsulize' ? (s.onCapSelect?.(node, kindHere(node)), true) : false),
    source: sourceOf,
    known: node => !!s.building?.() || knows(s.save, kindHere(node)), // (building: no scan needed)
    learn: node => {
      const k = kindHere(node), added = learn(s.save, k);
      if (k) s.onScanned?.(k);
      if (added) keep();
      return added;
    },
    scanTime: node => scanTimeOf(kindHere(node)),
    ready,
    target: (direction, cone = SCAN.cone) => scanTarget(things(), from(), direction, visible,
      { ...SCAN, cone }),
    point: (direction, node) => node ? center(node) : reach(direction),
  });
  // Build mode's tap: he turns to what was tapped and takes it at once, as the main button takes what the laser is on. False when
  // nothing there can be lifted (a zombie keeps its own tap).
  stick.things = things; // (what the board's tray shows)
  stick.take = tapped => {
    let node = tapped;
    while (node && !eligible(node)) node = node.parent;
    if (!node || !ready() || membersOf('enemy').includes(node.kind)) return false;
    const at = node.getAbsolutePosition?.() ?? node.position;
    player.rotation.y = Math.atan2(at.x - player.position.x, at.z - player.position.z);
    lookAt(s, node);
    s.force.begin(sourceOf(node)); // (refused: it shakes, and the tap is still used up)
    return true;
  };
  return stick;
}
