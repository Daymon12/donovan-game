// Launch folds the ship up in the overhead view, accelerates ahead and cuts to space under a brief black fade.
import { button, el } from '../../core/ui.js';
import { TUNING } from './tuning.js';

const CLOSE_MS = 460;
const BOOST_MS = 800;
const FADE_MS = 210;
const EMBLEM_MARGIN = 36;

function placeEmblem(node, canvas, scene, camera, ship) {
  const engine = scene.getEngine?.();
  if (!engine || !canvas?.clientWidth || !canvas.clientHeight || !BABYLON.Vector3.Project) return;
  const pivot = ship.canopy.pivot;
  pivot.computeWorldMatrix(true);
  const at = pivot.getAbsolutePosition(), yaw = ship.rotation.y, cell = TUNING.ship.cell;
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const center = new BABYLON.Vector3(at.x + sin * cell * 0.42, at.y, at.z + cos * cell * 0.42);
  const side = new BABYLON.Vector3(center.x - cos * cell * 0.38, at.y, center.z + sin * cell * 0.38);
  const width = engine.getRenderWidth(), height = engine.getRenderHeight();
  const viewport = camera.viewport.toGlobal(width, height), view = camera.getViewMatrix().multiply(camera.getProjectionMatrix());
  const project = point => BABYLON.Vector3.Project(point, BABYLON.Matrix.Identity(), view, viewport);
  const c = project(center), p = project(side);
  const scaleX = canvas.clientWidth / width, scaleY = canvas.clientHeight / height;
  const dx = (p.x - c.x) * scaleX, dy = (p.y - c.y) * scaleY, length = Math.hypot(dx, dy);
  if (!length) return;
  const clamp = (value, size) => Math.min(size - EMBLEM_MARGIN, Math.max(EMBLEM_MARGIN, value));
  node.style.left = `${clamp(p.x * scaleX + dx / length * EMBLEM_MARGIN, canvas.clientWidth)}px`;
  node.style.top = `${clamp(p.y * scaleY + dy / length * EMBLEM_MARGIN, canvas.clientHeight)}px`;
}

export function createDeparture({ ui, scene, canvas, s, follow, travel, origin }) {
  let elapsed = null, offered = false, beta = null, turn = null;
  const overhead = TUNING.shipRings.cameraBeta;
  const eligible = () => s.aboard && s.flight.state === 'flying' && s.shipRings.open && !s.force.active
    && Math.abs(follow.camera.beta - overhead) < 0.001;
  const launch = button('🚀', () => {
    if (!offered || !eligible() || s.loading.busy || elapsed !== null) return;
    elapsed = 0;
    beta = overhead;
    launch.hidden = true;
    s.shipRings.retract();
    s.ship.canopy.set(false);
    s.ship.bay.set(false);
    turn = s.flight.beginDeparture(travel.departureHeading(origin));
  }, { class: 'space-launch' });
  launch.setAttribute('aria-label', 'Launch');
  const position = () => placeEmblem(launch, canvas, scene, follow.camera, s.ship);
  const fade = el('div', { class: 'space-fade', attrs: { 'aria-hidden': 'true' } });
  launch.hidden = true;
  fade.hidden = true;
  ui.append(launch, fade);
  return {
    get active() { return elapsed !== null; },
    get beta() { return beta; },
    offer() {
      if (!eligible() || elapsed !== null) return false;
      offered = !offered;
      launch.hidden = !offered;
      launch.disabled = s.loading.busy;
      if (offered) position();
      return true;
    },
    update(dtMs) {
      if (elapsed === null) {
        if (offered) launch.disabled = s.loading.busy;
        if (offered && !eligible()) {
          offered = false;
          launch.hidden = true;
        }
        if (offered) position();
        return;
      }
      elapsed += dtMs;
      turn(Math.min(1, elapsed / CLOSE_MS));
      const boost = Math.max(0, elapsed - CLOSE_MS);
      if (boost > 0) s.flight.advanceDeparture((390 + 1750 * Math.min(1, boost / BOOST_MS)) * dtMs / 1000, dtMs);
      if (boost < BOOST_MS) return;
      fade.hidden = false;
      fade.style.opacity = Math.min(1, (boost - BOOST_MS) / FADE_MS);
      // Keep one frame fully black before replacing the scene.
      if (boost >= BOOST_MS + FADE_MS + 16) travel.launch(origin, s.ship.rotation.y);
    },
  };
}
