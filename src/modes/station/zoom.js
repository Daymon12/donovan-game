// The view goes up to a big screen by itself once he stands right before its console and faces it, till the whole screen fills the room the
// thumb controls leave; and back out as soon as he steps away, to the site's own camera, which has gone on with him all the while. Walking past
// or standing beside the console does nothing, and it is out while he does something else there is to see.
// createZoom(scene, s (the station's parts), K, station (the file's header)) gives { camera, t (how far it is in, 0 to 1), update(dtMs),
// axes(push, now) (the ways the walking stick goes: those it had when the push began, though the view turns meanwhile) }.
import { createView } from './views.js';
import { TUNING } from './tuning.js';

const Z = TUNING.zoom;

// Where the screen goes in the view (pixels): over the thumb controls or between them, whichever shows it larger.
// wheels: the controls' places ({ left, right, top }). Gives { x, y (its middle), k (pixels in a metre), wide, high (the view's) }.
export function roomFor({ wide, high, wheels = [] }, [w, h]) {
  const left = wheels.filter(b => b.left < wide / 2), right = wheels.filter(b => b.left >= wide / 2);
  const top = Math.min(high, ...wheels.map(b => b.top)), from = Math.max(0, ...left.map(b => b.right)), to = Math.min(wide, ...right.map(b => b.left));
  const fit = (x0, y0, x1, y1) => ({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, k: Math.min((x1 - x0) / w, (y1 - y0) / h), wide, high });
  const over = fit(0, 0, wide, top), between = fit(from, 0, to, high);
  return over.k > between.k ? over : between;
}

function seen(scene) {
  const box = scene.getEngine?.()?.getRenderingCanvas?.()?.getBoundingClientRect?.();
  if (!box?.width) return { wide: Z.view[0], high: Z.view[1] };
  const wheels = [...document.querySelectorAll('.wheel')].map(wheel => wheel.getBoundingClientRect()).filter(b => b.width)
    .map(b => ({ left: b.left - box.left, right: b.right - box.left, top: b.top - box.top })); // (the game may be only a part of the window)
  return { wide: box.width, high: box.height, wheels };
}

export function createZoom(scene, s, K, station) {
  const { upper, lower } = { upper: station.screens.boards, lower: station.screens.garage };
  const off = station.start.map((v, i) => v - upper.at[i]); // (he stands as far before either screen)
  const screen = () => (s.level === 'upper' ? upper : lower), up = [-Math.cos(Z.beta), Math.sin(Z.beta)];
  let room = null, on = false, held = null, turned = false, asked = false;
  const fit = () => (room ??= roomFor(seen(scene), [upper.wide + Z.rim, upper.high + Z.rim]));
  const view = createView(scene, s, K, { alpha: 0, beta: Z.beta, ms: Z.ms,
    get back() { const { high, k } = fit(); return high / (2 * k * Math.tan(TUNING.view.fov / 2)); },
    at() {
      const { x, y, wide, high, k } = fit(), [a, b, c] = screen().at, down = (high / 2 - y) / k;
      return [a - up[0] * down, b - up[1] * down, c - (x - wide / 2) / k];
    } });
  const free = () => !s.site.seated && !s.rides.driving && !s.rides.busy && !s.site.force?.active && !s.walker.lofty && !s.placing?.holding
    && !s.player.gunAiming && !s.player.strafeMode && !s.sets.off && s.small.state === 'parked' && !s.small.looking;
  // Is he right before the console, facing it (it stands toward -x)?
  const wanted = () => {
    const p = s.player.position, { at } = screen(), far = Math.hypot(at[0] + off[0] - p.x * K, at[2] + off[2] - p.z * K);
    on = free() && (on ? far < Z.step + Z.slack : far < Z.step && -Math.sin(s.player.rotation.y) > Z.faces);
    return Number(on);
  };
  return {
    camera: view.camera,
    get t() { return view.t; },
    update(dtMs) {
      if (!asked) [held, turned] = [null, false]; // (the stick was let go)
      asked = false;
      const want = wanted();
      if (want || view.t) room = null; // (the window may have turned)
      view.update(dtMs, want);
    },
    axes(push, now) {
      asked = true;
      if (view.t > 0) turned = true;
      if (!turned || !held) held = now;
      return held;
    },
  };
}
