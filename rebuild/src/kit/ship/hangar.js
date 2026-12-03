// The hangar ship (S136): the starter ship drawn like the owner's reference picture: a long grey body with an orange top and a
// dark glass canopy, a raised grey hump behind it with two orange fins, swept wings with orange tips, two grey side pods at
// the back with a dark slot each and the square cargo bay between them with its folding ramp. The canopy lifts open on a
// hinge at its rear edge over a seat and a little dashboard of buttons (kit/ship/bay.js: hinge()). Faceted panels built to the
// same shape as every ship (nose toward +z, centred, kind 'ship', size, bay, canopy, hinges), so the station treats it the
// same. A ship built in the ship builder keeps the block look (kit/ship/model.js).
import { modelRoot, place, glow } from '../paint.js';
import { hinge } from './bay.js';
import { makePerson } from '../person.js';
import { BAY_WIDTH, BAY_DEPTH, POD_EDGE, SIDE_CARGO } from '../../core/shuttle.js';

// The cargo opening, as drawn at 40 to a grid square: how wide and tall (the jeep has to fit through it, S137).
export const BAY = Object.freeze({ w: BAY_WIDTH, h: 40.5, d: BAY_DEPTH, floor: -5, hinge: -6, ramp: 42 });
export const SHELL = Object.freeze({
  podEdge: POD_EDGE, podFront: -18, roofBase: 2.6, roofTop: 15,
  roofFoot: { half: 20, back: -57, front: 8 }, roofCrown: { half: 15, back: -31, front: 6 },
  wing: [[23, -43], [83, -37], [88, -26], [37, 17]], fin: [[21, -31], [37, -31], [34, 3], [21, 3]],
  canopy: { y: 19.7, z: 19, length: 42, open: 1.1 },
  // How far the nose is stretched forward of the hull (S181): the cockpit sits this much further from the hold, so the canopy,
  // lifting its front on a rear hinge, swings its back down clear of the hold wall and the hump behind it.
  stretch: 10,
});
const LOOK = { grey: '#b8bfcc', trim: '#d3d9e2', steel: '#818a9a', dark: '#292e39', glass: '#242a35', orange: '#e8902b', inner: '#646c7a' };

// Build a faceted solid between two matching convex profiles. Each face has its own vertices for flat shading.
function loft(scene, parent, material, name, k, first, last) {
  const n = first.length, corners = [...first, ...last], normals = [], positions = [], indices = [];
  const center = [0, 1, 2].map(axis => corners.reduce((sum, pt) => sum + pt[axis], 0) / corners.length);
  const faces = [first, last, ...first.map((point, i) => {
    const j = (i + 1) % n;
    return [point, first[j], last[j], last[i]];
  })];
  for (const face of faces) {
    const [a, b, c] = face;
    const [x, y, z] = b.map((v, i) => v - a[i]), [u, v, w] = c.map((p, i) => p - a[i]);
    const normal = [y * w - z * v, z * u - x * w, x * v - y * u];
    const outward = normal.reduce((sum, value, i) => sum + value * (a[i] - center[i]), 0);
    const start = positions.length / 3;
    for (const point of face) positions.push(...point.map(value => value * k));
    for (let i = 1; i < face.length - 1; i++) {
      // Babylon's left-handed coordinate system reverses the mathematical cross product.
      if (outward > 0) indices.push(start, start + i + 1, start + i);
      else indices.push(start, start + i, start + i + 1);
    }
  }
  BABYLON.VertexData.ComputeNormals(positions, indices, normals);
  const data = new BABYLON.VertexData();
  Object.assign(data, { positions, indices, normals });
  const mesh = new BABYLON.Mesh(name, scene);
  data.applyToMesh(mesh);
  return place(mesh, material, parent);
}

const ENGINE_Z = -BAY.d - 0.3;
// The burners sit inside the square slots. The flames are only visible when the shuttle is powered up.
function addJets(scene, root, k) {
  const M = BABYLON.MeshBuilder, flames = [];
  for (const side of [-1, 1]) {
    for (const [color, diameter, length] of [['#ff2a1a', 9, 34], ['#ffb02e', 5.5, 22]]) {
      const cone = M.CreateCylinder('flame', { diameterTop: 0, diameterBottom: diameter * k, height: length * k, tessellation: 10 }, scene);
      place(cone, glow(scene, color), root, side * 33 * k, 10 * k, (ENGINE_Z - length / 2) * k);
      cone.rotation.x = -Math.PI / 2;
      cone.setEnabled(false);
      flames.push({ cone, side, length });
    }
  }
  let want = false, level = 0, clock = 0;
  return {
    get on() {
      return want;
    },
    get level() {
      return level;
    },
    set(on) {
      want = on;
    },
    update(dtMs) {
      clock += dtMs;
      level = Math.min(1, Math.max(0, level + (want ? dtMs / 500 : -dtMs / 300)));
      flames.forEach(({ cone, side, length }, i) => {
        cone.setEnabled(level > 0);
        const wave = 1 + 0.16 * Math.sin(clock / 55 + i * 1.7) + 0.09 * Math.sin(clock / 23 + i);
        cone.scaling.set(1 + 0.1 * Math.sin(clock / 41 + i), level * wave, 1 + 0.1 * Math.cos(clock / 37 + i));
        cone.rotation.y = side * 0.08 * Math.sin(clock / 90 + i); // (the flame sways)
        cone.position.z = (ENGINE_Z - length * level * wave / 2) * k;
      });
    },
  };
}

const profile = (points, y) => points.map(([x, z]) => [x, y, z]);
const plate = (w, back, front, y) => profile([[-w, back], [w, back], [w, front], [-w, front]], y);
const ceiling = BAY.floor + BAY.h, tail = -BAY.d;

function buildShell(root, mat, shaped) {
  // Keep the nose and cockpit forward of the bulkhead. The old front parts shared its rear plane and flickered through it.
  shaped(root, mat.grey, 'nose-hull', [[-13, -8, 0.6], [13, -8, 0.6], [18, 8, 0.6], [-18, 8, 0.6]],
    [[-9, -3, 70 + SHELL.stretch], [9, -3, 70 + SHELL.stretch], [14, 12, 70 + SHELL.stretch], [-14, 12, 70 + SHELL.stretch]]);
  const { roofFoot, roofCrown, roofBase, roofTop } = SHELL;
  shaped(root, mat.grey, 'cargo-shoulder', plate(roofFoot.half, roofFoot.back, roofFoot.front, ceiling + roofBase),
    plate(roofCrown.half, roofCrown.back, roofCrown.front, ceiling + roofTop));
  // Silver wings with a thick orange edge and orange fins flanking the cargo shoulder.
  for (const side of [-1, 1]) {
    const wing = SHELL.wing.map(([x, z]) => [side * x, z]);
    const crown = [[24, -41], [81, -35], [85, -26], [37, 15]].map(([x, z]) => [side * x, z]);
    shaped(root, mat.orange, 'wing-edge', profile(wing, -6), profile(wing, 0));
    shaped(root, mat.grey, 'wing-panel', profile(wing, 0), profile(crown, 4));
    const foot = SHELL.fin.map(([x, z]) => [side * x, z]);
    const tip = [[25, -7], [33, -7], [32, 4], [26, 4]].map(([x, z]) => [side * x, z]);
    shaped(root, mat.orange, 'stabilizer', profile(foot, 4), profile(tip, ceiling + 12));
  }
}

function buildCargo(scene, root, mat, k, part, shaped, drop) {
  const M = BABYLON.MeshBuilder, edge = SHELL.podEdge, podWidth = edge - BAY.w / 2, podBottom = -8, podTop = ceiling + 3;
  // Each rear pod has a recessed rectangular vent with an inset dark panel.
  for (const side of [-1, 1]) {
    const inner = BAY.w / 2, vent = 33, holeHalf = 5, low = 0, high = 28;
    const podCenter = edge - podWidth / 2;
    const podDepth = BAY.d + SHELL.podFront - 4;
    const pod = (w, h, d, x, y, z) => part(root, mat.grey, [w, h, d], [side * x, y, z]);
    const podMid = SHELL.podFront - podDepth / 2, podHeight = podTop - podBottom;
    pod(podWidth, BAY.floor - podBottom, podDepth, podCenter, (BAY.floor + podBottom) / 2, podMid);
    pod(podWidth, podTop - ceiling, podDepth, podCenter, (podTop + ceiling) / 2, podMid);
    pod(edge - SIDE_CARGO.outer, podHeight, podDepth, (edge + SIDE_CARGO.outer) / 2, (podTop + podBottom) / 2, podMid);
    pod(podWidth, podHeight, SHELL.podFront - SIDE_CARGO.front, podCenter,
      (podTop + podBottom) / 2, (SHELL.podFront + SIDE_CARGO.front) / 2);
    const surround = (left, right, bottom, top) => part(root, mat.trim, [right - left, top - bottom, 4.1],
      [side * (left + right) / 2, (top + bottom) / 2, tail + 1.95]);
    surround(inner, vent - holeHalf, podBottom, podTop);
    surround(vent + holeHalf, edge, podBottom, podTop);
    surround(vent - holeHalf, vent + holeHalf, podBottom, low);
    surround(vent - holeHalf, vent + holeHalf, high, podTop);
    part(root, mat.dark, [holeHalf * 2, high - low, 0.16], [side * vent, (high + low) / 2, tail + 3.8]);
    part(root, mat.grey, [3, BAY.h + 3, 18], [side * (BAY.w / 2 + 1.5), BAY.floor + BAY.h / 2, -9]);
  }
  // The cargo hold itself, open at the back and wide and tall enough for the jeep with its gun (BAY): a steel floor, a lit
  // ceiling and a back wall, so you can see into it.
  part(root, mat.steel, [BAY.w, 3, BAY.d], [0, BAY.floor - 1.5, -BAY.d / 2]);
  part(root, mat.inner, [BAY.w, 3, BAY.d], [0, ceiling + 1.5, -BAY.d / 2]);
  part(root, mat.inner, [BAY.w + 0.4, BAY.h + 0.4, 3], [0, BAY.floor + BAY.h / 2, 1.5]).name = 'cargo-bulkhead';
  part(root, glow(scene, '#fff4c2'), [30, 1.2, 50], [0, ceiling - 0.4, -BAY.d / 2]);
  part(root, mat.steel, [BAY.w - 0.25, 4, 6], [0, -8, tail + 2]); // (the sill)
  part(root, mat.trim, [BAY.w, 2.5, 1.5], [0, ceiling + 1.25, tail - 0.4]);
  for (const side of [-1, 1]) {
    const x = side * BAY.w / 2, z = tail - 1.15;
    const corner = [[x, ceiling - 3.5, z], [x, ceiling, z], [x - side * 3.5, ceiling, z]];
    shaped(root, mat.trim, 'cargo-frame-corner', corner, corner.map(([px, y]) => [px, y, z + 1.4]));
  }
  const ramp = new BABYLON.TransformNode('ramp', scene), len = BAY.ramp;
  ramp.parent = root;
  ramp.position.set(0, BAY.hinge * k, tail * k);
  const rampProfile = (w, end, near) => [[-w, near], [w, near], [w, end + 3], [w - 3, end], [-w + 3, end], [-w, end + 3]];
  shaped(ramp, mat.trim, 'ramp-shell', profile(rampProfile(BAY.w / 2, -len, 0), -1.25),
    profile(rampProfile(BAY.w / 2 - 0.75, -len + 0.5, 0), 1.25));
  shaped(ramp, mat.steel, 'ramp-inset', profile(rampProfile(BAY.w / 2 - 2, -len + 2, -1), 1.22),
    profile(rampProfile(BAY.w / 2 - 2, -len + 2, -1), 1.45));
  for (const z of [0.31, 0.65]) part(ramp, mat.dark, [28, 0.28, 4], [0, 1.53, -len * z]);
  for (const x of [-1, 1]) {
    for (const offset of [-2.4, 0, 2.4]) {
      const pin = place(M.CreateCylinder('hinge', { diameter: 4.2 * k, height: 2.2 * k, tessellation: 10 }, scene),
        offset ? mat.steel : mat.trim, ramp, (x * 12 + offset) * k, 0, 0);
      pin.rotation.z = Math.PI / 2;
    }
  }
  ramp.kind = 'ramp';
  return hinge(ramp, Math.PI / 2, -Math.asin(Math.min(1, drop / (len * k))));
}

function buildCockpit(scene, root, mat, k, part, shaped) {
  // Orange cockpit rim around an inset floor, a seat and an instrument panel, all moved forward by the stretch (S181): the rim
  // and floor reach back to the hull, so the stretch is a longer deck.
  const S = SHELL.stretch, ahead = (material, size, [x, y, z], turn) => part(root, material, size, [x, y, z + S], turn);
  part(root, mat.dark, [27, 1.8, 45 + S], [0, 11.8, 35 + S / 2]);
  for (const side of [-1, 1]) {
    shaped(root, mat.orange, 'cockpit-rim', [[side * 12, 11, 12], [side * 18, 8, 12], [side * 17, 19, 12], [side * 12, 19, 12]],
      [[side * 11, 12, 64 + S], [side * 14.3, 11, 64 + S], [side * 14, 18.6, 64 + S], [side * 11, 18.6, 64 + S]]);
  }
  ahead(mat.orange, [28, 7, 8], [0, 14, 62]);
  ahead(mat.trim, [12, 4, 12], [0, 14, 34]);
  ahead(mat.grey, [12, 11, 4], [0, 19, 28], [-0.24, 0, 0]);
  ahead(mat.dark, [23, 6, 9], [0, 14.5, 55], [-0.46, 0, 0]);
  for (const x of [-6, 0, 6]) ahead(mat.steel, [3.8, 0.8, 2.3], [x, 17.5, 54], [-0.46, 0, 0]);
  const canopy = new BABYLON.TransformNode('canopy', scene);
  const glass = SHELL.canopy;
  canopy.kind = 'cockpit';
  canopy.parent = root;
  canopy.position.set(0, glass.y * k, (glass.z + S) * k);
  // A raised canopy of glass you can see the pilot through (S174): a roof, a sloping windscreen at the front, a window each side
  // and one behind, in a steel frame, on the steel rails it closes onto. It is hinged at its rear edge and its front lifts (S181).
  const pane = root.material('#a8dcff', { shine: 0.7 });
  pane.alpha = 0.3;
  const lid = (material, size, at, turn) => part(canopy, material, size, at, turn);
  for (const x of [-1, 1]) lid(mat.steel, [2.4, 3, 42], [x * 12.6, 0, 21]);
  for (const z of [0, 42]) lid(mat.steel, [27, 3, 2], [0, 0, z]);
  lid(pane, [24, 1.2, 26], [0, 14, 14]);
  lid(pane, [24, 1.2, 20.5], [0, 7, 34.5], [0.75, 0, 0]);
  lid(pane, [24, 14, 1.2], [0, 7, 1]);
  for (const x of [-1, 1]) {
    lid(pane, [1.2, 14, 26], [x * 12, 7, 14]);
    lid(pane, [1.2, 8, 10], [x * 12, 4, 31]);
    for (const z of [1, 27]) lid(mat.steel, [2, 14, 2], [x * 12.5, 7, z]);
    lid(mat.steel, [2, 2, 26], [x * 12.5, 14, 14]);
  }
  lid(mat.steel, [27, 2, 2], [0, 14, 27]);
  return hinge(canopy, 0, -glass.open);
}

export function buildHangarShip(scene, { cell = 40, drop = 24 } = {}) {
  const M = BABYLON.MeshBuilder, k = cell / 40, root = modelRoot('ship', scene);
  const mat = Object.fromEntries(Object.entries(LOOK).map(([name, color]) => [name, root.material(color)]));
  const part = (parent, material, [w, h, d], [x, y, z], turn = [0, 0, 0]) => {
    const mesh = place(M.CreateBox('part', { width: w * k, height: h * k, depth: d * k }, scene), material, parent, x * k, y * k, z * k);
    mesh.rotation.set(...turn);
    return mesh;
  };
  const shaped = (parent, material, name, from, to) => loft(scene, parent, material, name, k, from, to);
  buildShell(root, mat, shaped);
  const bay = buildCargo(scene, root, mat, k, part, shaped, drop);
  const lid = buildCockpit(scene, root, mat, k, part, shaped);
  const jets = addJets(scene, root, k);

  // The pilot: sits in the seat, seen through the glass; the station shows him while he is aboard.
  const pilot = makePerson(scene);
  pilot.parent = root;
  pilot.position.set(0, 16 * k - pilot.legs[0].position.y, (31 + SHELL.stretch) * k);
  pilot.legs.forEach(leg => { leg.rotation.x = -1.3; });
  pilot.arms.forEach(arm => { arm.rotation.x = -1.0; });
  pilot.setEnabled(false);
  Object.assign(root, { bay, canopy: lid, jets, pilot, hinges: [bay, lid, jets], kind: 'ship', size: { w: 130 * k, h: 2 * BAY.d * k }, parts: [] });
  return root;
}
