// The five floor circles beside a crate show where its contents can be unpacked.
import { looseOf } from '../../core/home.js';
import { makePad } from '../../kit/pad.js';
import { modelRoot, place } from '../../kit/paint.js';
import { TUNING } from './tuning.js';

const { pad, gap, offset } = TUNING.inspection;
const footprint = [[-gap, offset], [0, offset], [gap, offset], [-gap / 2, offset + gap], [gap / 2, offset + gap]];
const directions = [[-1, 0], [1, 0], [0, -1], [0, 1]];

export function createInspection(scene, s) {
  const root = modelRoot('crate-inspection', scene);
  const stone = root.material('#9094a1');
  let circles = null;
  const makeCircles = () => footprint.map((_, i) => {
    const node = modelRoot('inspection-circle', scene);
    node.parent = root;
    makePad(scene, node, pad).isPickable = false;
    const rock = place(BABYLON.MeshBuilder.CreateSphere('unpacked-rock', { diameter: 23, segments: 3 }, scene), stone, node, 0, 10, 0);
    rock.scaling.set(1.15, 0.8, 1);
    rock.rotation.y = i;
    rock.isPickable = false;
    return { node, rock };
  });
  root.setEnabled(false);
  let opened = null;

  function layout(at) {
    const radius = pad / 2 + 2;
    const jeep = s.jeepKit.jeep.position;
    const engine = scene.getEngine?.(), camera = scene.activeCamera;
    const w = engine?.getRenderWidth?.(), h = engine?.getRenderHeight?.();
    const viewport = w && h && BABYLON.Vector3.Project && camera?.viewport?.toGlobal(w, h);
    const visible = (x, z) => {
      if (!viewport) return true;
      const point = BABYLON.Vector3.Project(new BABYLON.Vector3(x, 2, z), BABYLON.Matrix.Identity(), scene.getTransformMatrix(), viewport);
      return point.x >= 0 && point.x <= w && point.y >= 0 && point.y <= h && point.z >= 0 && point.z <= 1;
    };
    const free = ({ x, z }) => s.layout.clear(null, { x, z, w: pad + 4, d: pad + 4 })
      && (s.jeepKit.park.inside || Math.hypot(x - jeep.x, z - jeep.z) >= radius + TUNING.jeep.solid)
      && looseOf(s.station).every(crate => crate === at || Math.hypot(x - crate.x, z - crate.z) >= radius + TUNING.spots.crateR)
      && [[-radius, 0], [radius, 0], [0, -radius], [0, radius]].every(([dx, dz]) => visible(x + dx, z + dz));
    let best, bestCount = -1;
    for (const [dx, dz] of directions) {
      const row = footprint.map(([side, out]) => {
        // Leave space for the force's delete emblem when the circles face the camera.
        const reach = dz < 0 ? out + gap : out;
        const p = { x: at.x - dz * side + dx * reach, z: at.z + dx * side + dz * reach };
        return { ...p, free: free(p) };
      });
      const count = row.filter(p => p.free).length;
      if (count === row.length) return row;
      if (count > bestCount) {
        best = row;
        bestCount = count;
      }
    }
    return best;
  }

  function draw(positions, count, ready) {
    circles ??= makeCircles();
    root.setEnabled(true);
    circles.forEach(({ node, rock }, i) => {
      const { x, z, free } = positions[i];
      node.position.set(x, 0, z);
      node.ring.material.emissiveColor = free ? new BABYLON.Color3(0.4, 0.85, 1) : new BABYLON.Color3(0.75, 0.35, 0.2);
      rock.setEnabled(ready && i < count);
    });
  }

  return {
    canOpen: at => layout(at).every(p => p.free),
    open(crate) { opened = crate; },
    hide() { root.setEnabled(false); },
    preview(at, crate) {
      const positions = layout(at);
      const ready = positions.every(p => p.free);
      draw(positions, crate.count, ready);
      return ready;
    },
    update() {
      if (s.force.active) return;
      const index = looseOf(s.station).indexOf(opened);
      if (index === -1) {
        opened = null;
        root.setEnabled(false);
        return;
      }
      const positions = layout(opened);
      const ready = positions.every(p => p.free);
      s.cargo.nodes().find(n => n.loose === index)?.setOpen(ready);
      root.setEnabled(ready);
      if (ready) draw(positions, opened.count, true);
    },
  };
}
