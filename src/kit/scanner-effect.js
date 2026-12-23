// Scanner feedback: a thin free-aim laser, a glowing ball where it touches a thing to grab and a tightening lock ring. While a kind not
// known yet is scanned (S444) the ring is drawn wide and fills: it shrinks from wide to the lock size over the scan.
// The exported Scanner_Emitter supplies the animated wrist origin; the effect never changes gameplay picks.
import { plain } from './paint.js';

const CYAN = '#65e8ff', FADE_MS = 180, FAR = 850;

function alignAlongY(direction) {
  const dot = Math.max(-1, Math.min(1, BABYLON.Vector3.Dot(BABYLON.Axis.Y, direction)));
  if (dot > 0.99999) return BABYLON.Quaternion.Identity();
  const axis = dot < -0.99999 ? BABYLON.Axis.X : BABYLON.Vector3.Cross(BABYLON.Axis.Y, direction).normalize();
  return BABYLON.Quaternion.RotationAxis(axis, Math.acos(dot));
}

function centerOf(target) {
  const box = target.getHierarchyBoundingVectors?.();
  return box ? box.min.add(box.max).scale(0.5) : target.getAbsolutePosition().clone();
}

function endPoint(scene, target, from) {
  const center = centerOf(target), offset = center.subtract(from), length = offset.length();
  if (length < 0.01) return center;
  const ray = new BABYLON.Ray(from, offset.scale(1 / length), length + 1);
  const hit = scene.pickWithRay?.(ray, mesh => mesh === target || mesh.isDescendantOf(target));
  return hit?.hit && hit.pickedPoint ? hit.pickedPoint.subtract(offset.scale(0.3 / length)) : center;
}

// emitter(): current wrist position; lens: the imported PBR material's emissive colour, restored when idle/disposed.
export function createScannerEffect(scene, emitter, lens = null) {
  const M = BABYLON.MeshBuilder, made = [], materials = [];
  const material = (name, alpha) => {
    const m = plain(scene, CYAN, { shine: 0, emissive: CYAN });
    m.name = name; m.disableLighting = true; m.alpha = alpha;
    m.backFaceCulling = false; m.disableDepthWrite = true; materials.push(m);
    return m;
  };
  const add = (mesh, mat) => {
    mesh.material = mat; mesh.isPickable = false; mesh.setEnabled(false); made.push(mesh); return mesh;
  };
  const halo = add(M.CreateCylinder('scanner-beam-halo', { height: 1, diameter: 0.95, tessellation: 8 }, scene), material('scan-halo', 0.17));
  const beam = add(M.CreateCylinder('scanner-beam', { height: 1, diameter: 0.26, tessellation: 6 }, scene), material('scan-core', 0.65));
  const ring = add(M.CreateTorus('scanner-target-ring', { diameter: 7, thickness: 0.42, tessellation: 16 }, scene), material('scan-ring', 0.8));
  const spot = add(M.CreateSphere('scanner-target-spot', { diameter: 1.6, segments: 6 }, scene), material('scan-spot', 0.9));
  const glow = add(M.CreateSphere('scanner-target-glow', { diameter: 26, segments: 10 }, scene), material('scan-glow', 0.35));
  const base = lens?.emissiveColor?.clone();
  let strength = 0, clock = 0, last = null, contact = false;
  const api = {
    beam, ring,
    get active() { return strength > 0; },
    update(dtMs, target, progress = 0, { scanning = false } = {}) {
      clock += dtMs;
      const on = !!target && !target.isDisposed?.();
      strength = Math.max(0, Math.min(1, strength + (on ? 1 : -1) * dtMs / FADE_MS));
      if (on) {
        contact = target.x === undefined;
        last = contact ? endPoint(scene, target, emitter()) : target.clone();
      }
      const visible = strength > 0 && last;
      for (const mesh of made) mesh.setEnabled(!!visible);
      if (base) lens.emissiveColor.copyFrom(base.scale(1 + strength * (0.65 + 0.35 * Math.sin(clock * 0.012))));
      if (!visible) return;
      const from = emitter(), delta = last.subtract(from), length = delta.length();
      if (length < 0.01) return;
      const direction = delta.scale(1 / length), rotation = alignAlongY(direction);
      const pulse = 0.88 + 0.12 * Math.sin(clock * 0.012), eye = scene.activeCamera?.globalPosition ?? scene.activeCamera?.position;
      const far = eye ? Math.max(1, Math.min(3, BABYLON.Vector3.Distance(eye, last) / FAR)) : 1; // (seen from far off, all of it is drawn bigger)
      for (const mesh of [beam, halo]) {
        mesh.position.copyFrom(from.add(last).scale(0.5));
        mesh.rotationQuaternion = rotation;
        mesh.scaling.set(1 + (far - 1) * 6, length, 1 + (far - 1) * 6);
      }
      ring.position.copyFrom(last); spot.position.copyFrom(last);
      ring.rotationQuaternion = rotation;
      ring.setEnabled(!!visible && contact);
      glow.position.copyFrom(last); glow.scaling.setAll(pulse * far); // ("you can grab this")
      glow.setEnabled(!!visible && contact);
      const p = Math.max(0, Math.min(1, progress));
      ring.scaling.setAll(pulse * (scanning ? 4.2 - 2.7 * p : 2.8 - 1.3 * p)); // (a scan: from wide to the lock ring)
      spot.scaling.setAll(contact ? 5 + progress : 0.65);
      const opacity = [0.17, 0.65, 0.9, contact ? 1 : 0.25, 0.4];
      made.forEach((mesh, i) => { mesh.material.alpha = opacity[i] * strength * pulse; });
    },
    dispose() {
      made.forEach(mesh => mesh.dispose()); materials.forEach(m => m.dispose());
      if (base) lens.emissiveColor.copyFrom(base);
    },
  };
  return api;
}
