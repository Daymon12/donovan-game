// A finger's slide, 1:1 on the ground (S711): what is dragged stays under the finger, as a thing the Force holds does. slideOnGround(view, at,
// dx, dy): where a thing at { x, y, z } goes on its own height when the finger slides dx, dy pixels: { x, z }, or null when that is off the
// ground (over the horizon, or farther than far). view: { position, target, fov, height } (the camera, and the screen's height in pixels).
// viewOf(scene): that view now, with the screen's width w and height h, or null with no screen.
export function slideOnGround({ position: p, target: t, fov, height }, at, dx, dy, far = 4000) {
  const unit = ([x, y, z]) => { const d = Math.hypot(x, y, z) || 1; return [x / d, y / d, z / d]; };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const f = unit([t.x - p.x, t.y - p.y, t.z - p.z]), r = unit([f[2], 0, -f[0]]); // (forward, and the screen's right)
  const u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]]; // (the screen's up)
  const v = [at.x - p.x, at.y - p.y, at.z - p.z], depth = dot(v, f), pixel = 2 * Math.tan(fov / 2) / height;
  if (depth <= 0) return null;
  const a = dot(v, r) / depth + dx * pixel, b = dot(v, u) / depth - dy * pixel;
  const way = [0, 1, 2].map(k => f[k] + r[k] * a + u[k] * b), k = (at.y - p.y) / way[1];
  if (!(k > 0) || k * Math.hypot(...way) > far) return null;
  return { x: p.x + way[0] * k, z: p.z + way[2] * k };
}

export function viewOf(scene) {
  const canvas = scene.getEngine?.()?.getRenderingCanvas?.(), camera = scene.activeCamera;
  if (!canvas || !camera) return null;
  const { clientWidth: w, clientHeight: h } = canvas;
  return { position: camera.position, target: camera.getTarget?.() ?? camera.target, fov: camera.fov, height: h, w, h };
}
