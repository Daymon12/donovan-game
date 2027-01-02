// The cockpit: parked and flying. A tap on the dash in the cabin (or on the power sign glowing over it), and he
// walks up to the controls and sits down; only walking in starts nothing. Its power then goes from the lights to the
// engine: the boards with all on them (sets.js), the helipad with the small ship, and his favourites' circles go away, the engine forms under the
// deck, and the thumbstick flies the ship (kit/world-flight.js), seen whole from behind. A tap on the ship and he gets out by the door he came
// in: the engine goes and all is back as it was. Not while he holds something up or is up in build mode.
// createCockpit(scene, s (the station's parts), K, sound()) gives { on (is he flying it), engine: { add(mesh, part), out (0 to 1) }, camera,
// gesture(g) (true: taken), leave(), update(dtMs) }.
import { glow } from '../../kit/paint.js';
import { TUNING } from './tuning.js';
import { createView } from './views.js';

const C = TUNING.cockpit, D = C.dash, E = TUNING.engine;
const smooth = t => t * t * (3 - 2 * t), within = t => Math.max(0, Math.min(1, t));

// The engine forms where it floats: its beams and lamps light up first, then what is solid grows out of its middle.
function createEngine(power) {
  const pieces = [];
  let t = 0, time = 0;
  const show = () => {
    const light = within(t / E.light), solid = smooth(within((t - E.solid) / (1 - E.solid)));
    const breath = E.rest + (1 - E.rest) * power() - E.deep * (0.5 + 0.5 * Math.sin(time / E.slow * 2 * Math.PI));
    for (const { mesh, lit, middle } of pieces) {
      mesh.setEnabled(t > 0);
      if (!lit) { mesh.visibility = light * breath; continue; }
      const k = Math.max(0.001, solid);
      mesh.scaling.set(k, k, k);
      mesh.position.set(...middle.map(v => v * (1 - k)));
    }
  };
  return {
    get out() { return t; },
    add(mesh, { kind, middle }) { pieces.push({ mesh, lit: kind === 'lit', middle }); show(); },
    update(dtMs, on) {
      if (!on && t <= 0) return;
      time += dtMs;
      t = within(t + (on ? dtMs : -dtMs) / E.ms);
      show();
    },
  };
}

// The sign over the dash: a power sign that glows softly, upright, its face to the room.
function createSign(scene, at, K) {
  const node = Object.assign(new BABYLON.TransformNode('dash-sign', scene), { kind: 'dash' }), paint = glow(scene, D.color), r = D.wide / 2 / K;
  const thick = r * 0.26, box = (y, z, height, turn) => {
    const mesh = BABYLON.MeshBuilder.CreateBox('dash-sign', { width: thick, height, depth: thick }, scene);
    mesh.position.set(0, y, z);
    mesh.rotation.x = turn;
    return mesh;
  };
  // (round from one side of the bar to the other, a gap left for it)
  const arc = Array.from({ length: 20 }, (_, i) => 0.7 + i / 19 * (2 * Math.PI - 1.4))
    .map(a => box(Math.cos(a) * r, Math.sin(a) * r, r * 0.3, a + Math.PI / 2));
  const disc = BABYLON.MeshBuilder.CreateSphere('dash-sign', { diameter: r * 3.2, segments: 12 }, scene), lines = [...arc, box(r * 0.7, 0, r * 0.95, 0)];
  for (const mesh of [...lines, disc]) Object.assign(mesh, { parent: node, material: paint, kind: 'dash' });
  disc.scaling.x = 0.08;
  node.position.set(at.x, at.y, at.z);
  node.setEnabled(false);
  let time = 0;
  return { show(on, dtMs) {
    node.setEnabled(on);
    if (!on) return;
    const breath = 0.5 + 0.5 * Math.sin((time += dtMs) / D.slow * 2 * Math.PI);
    for (const mesh of lines) mesh.visibility = 0.65 + 0.35 * breath;
    disc.visibility = 0.1 + 0.14 * breath;
  } };
}

export function createCockpit(scene, s, K, sound = () => {}) {
  const { site, floors, player } = s, p = player.position;
  const engine = createEngine(() => s.flight.power), view = createView(scene, s, K, { ...C.view, at: () => C.view.at,
    from: () => s.cabin?.camera });
  const chair = floors.toUnits([C.chair.x, C.chair.y + C.hips, C.chair.z]), pose = (limbs, turn) => limbs?.forEach(limb => { limb.rotation.x = turn; });
  chair.y -= player.legs?.[0]?.position.y ?? 0; // (his hips on the cushion, not his feet)
  const sign = createSign(scene, floors.toUnits(D.sign), K);
  let on = false, coming = null, sat = 0, from = null, door = 1;
  const free = () => s.cabin?.on && !site.seated && !s.rides.driving && !s.walker.lofty && !site.force?.active && !site.building?.();
  const among = (v, [from, to]) => v > from && v < to;
  const dash = (x, y) => {
    const hit = scene.pick(x, y, m => m.isPickable && m.isEnabled()), at = hit?.hit && hit.pickedPoint;
    return !!at && (hit.pickedMesh.kind === 'dash' || (s.pieces.includes(hit.pickedMesh) && among(at.x * K, D.x) && Math.abs(at.z * K) < D.z
      && at.y > floors.at('upper', p.x, p.z)?.y + D.low / K));
  };
  const power = flying => {
    on = site.seated = player.seated = flying;
    pose(player.legs, flying ? C.legs : 0);
    pose(player.arms, flying ? C.arms : 0);
    s.garage.away(flying);
    s.favorites.show(!flying);
    s.flight.stop();
    sound();
  };
  const sit = () => {
    if (!s.sets.stow()) return;
    s.walker.stop();
    [from, sat] = [{ x: p.x, y: p.y, z: p.z }, 0];
    power(true);
  };
  const api = {
    engine,
    camera: view.camera,
    get on() { return on; },
    leave() {
      if (!on) return;
      power(false);
      s.sets.stow();
      const x = C.out.x / K, z = door * C.out.z / K;
      p.set(x, floors.at('upper', x, z).y, z);
      player.rotation.y = door > 0 ? 0 : Math.PI;
    },
    // While he flies, a tap on the ship gets him out, and nothing else aboard is touched.
    gesture({ type, x, y }) {
      if (!on) {
        if (type !== 'tap' || !free() || !dash(x, y)) return false;
        coming = { ms: 0 };
        s.walker.goTo({ x: chair.x, z: chair.z });
        return true;
      }
      if (type === 'tap' && scene.pick(x, y, m => s.pieces.includes(m) && m.isPickable)?.hit) api.leave();
      return true;
    },
    update(dtMs) {
      if (!on) {
        if (Math.abs(p.z * K) > 0.5) door = Math.sign(p.z);
        if (coming) {
          const far = Math.hypot(p.x - chair.x, p.z - chair.z) * K;
          if (!free() || (coming.ms += dtMs) > C.comeMs || (site.stick?.active && coming.ms > 100)) coming = null; // (he went elsewhere)
          else if (far < C.near) { coming = null; sit(); }
        }
      } else if (sat < 1) {
        sat = within(sat + dtMs / C.sitMs);
        const k = smooth(sat);
        for (const way of ['x', 'y', 'z']) p[way] = from[way] + (chair[way] - from[way]) * k;
        player.rotation.y = -Math.PI / 2; // (at the console, the way the ship goes)
      }
      sign.show(!on && !!free(), dtMs);
      engine.update(dtMs, on);
      view.update(dtMs, on);
    },
  };
  return api;
}
