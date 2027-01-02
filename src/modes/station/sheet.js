// A big screen's sheet and the plain shapes drawn on it, for screens.js and shelf.js. createSheet(scene, name, at (the header's screen),
// { K, root, origin }, like (a sheet with the same picture), hung ({ node, foot }: what it hangs on, and that one's own foot)) gives
// { mesh, draw(fn(ctx)), show([{ paint, box }]) (pictures behind the holes cut in the sheet: overhead.js), faces(camera), spot(point)
// ({ u, v }, from its top left) }.
import { TUNING } from './tuning.js';

const T = TUNING.screen, { look: LOOK } = T;

// One screen: the sheet before the model's own screen, and what is drawn on it.
export function createSheet(scene, name, { at, up, wide, high }, { K, root, origin }, like = null, hung = null) {
  const mesh = BABYLON.MeshBuilder.CreatePlane?.('big-screen', { width: wide, height: high }, scene) ?? new BABYLON.TransformNode('big-screen', scene);
  const flat = !!up[2], middle = flat ? [at[0], at[1] + T.off, at[2]] : [at[0] + up[1] * T.off, at[1] - up[0] * T.off, at[2]]; // (out along its face)
  Object.assign(mesh, { kind: 'big-screen', sheet: name, parent: hung?.node ?? root });
  mesh.position.set(...middle.map((v, i) => v - (hung?.foot[i] ?? 0)));
  if (flat) mesh.rotation.set(Math.PI / 2, 0, 0); // (it lies on the small ship's roof, its top to +z)
  else mesh.rotation.set(Math.asin(-up[0]), -Math.PI / 2, 0); // (he looks at it towards -x)
  if (like?.mesh.material) mesh.material = like.mesh.material;
  const texture = !like && BABYLON.DynamicTexture ? new BABYLON.DynamicTexture(`${name}-screen`, { width: T.wide, height: T.high }, scene, true) : null;
  const behind = [], picture = () => {
    const plane = BABYLON.MeshBuilder.CreatePlane?.('big-screen', { width: 1, height: 1 }, scene) ?? new BABYLON.TransformNode('big-screen', scene);
    Object.assign(plane, { kind: 'big-screen', parent: mesh, isPickable: false });
    return plane;
  };
  if (texture) {
    texture.hasAlpha = true;
    const paint = mesh.material = new BABYLON.StandardMaterial(`${name}-screen`, scene);
    Object.assign(paint, { emissiveTexture: texture, opacityTexture: texture, disableLighting: true, backFaceCulling: true });
  }
  return { mesh, draw(fn) {
    const ctx = texture?.getContext?.();
    if (!ctx) return;
    fn(ctx);
    texture.update();
  },
  show(pictures) {
    while (behind.length < pictures.length) behind.push(picture());
    behind.forEach((plane, i) => {
      plane.setEnabled(i < pictures.length);
      if (i >= pictures.length) return;
      const { paint, box: { x, y, w, h } } = pictures[i], across = wide / T.wide, down = high / T.high;
      plane.material = paint;
      plane.position.set((x + w / 2) * across - wide / 2, high / 2 - (y + h / 2) * down, T.off * 0.6);
      plane.scaling.set(w * across, h * down, 1);
    });
  },
  faces(eye) { // (is its picture side toward the camera)
    const to = mesh.getDirection && eye?.globalPosition?.subtract(mesh.getAbsolutePosition());
    return !to || BABYLON.Vector3.Dot(to, mesh.getDirection(BABYLON.Vector3.Forward())) < 0;
  },
  spot({ x, y, z }) {
    const d = [x * K - middle[0], y * K + origin - middle[1], z * K - middle[2]];
    if (flat) { // (wherever it has gone with the ship)
      const { position: p } = hung.node, [fx, , fz] = hung.foot;
      return { u: 0.5 + (d[0] - p.x + fx) / wide, v: 0.5 - (d[2] - p.z + fz) / high };
    }
    return { u: 0.5 + d[2] / wide, v: 0.5 - (d[0] * up[0] + d[1] * up[1]) / high };
  } };
}

export function frame(ctx) {
  ctx.fillStyle = LOOK.back;
  ctx.fillRect(0, 0, T.wide, T.high);
}
export function panel(ctx, { x, y, w, h }, on) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, 28); else ctx.rect(x, y, w, h);
  ctx.fillStyle = LOOK.bright;
  ctx.fill();
  ctx.lineWidth = on ? 14 : 5;
  ctx.strokeStyle = on ? LOOK.on : LOOK.edge;
  ctx.stroke();
}

export const PAD = 30;
// A view with an arrow back at its left and six squares.
export const BACK = { x: PAD, y: PAD, w: 120, h: 120 }, SLOT = (T.wide - BACK.w - PAD * 5) / 3, SLOTS = 6;
export const slotBox = n => ({ x: BACK.w + PAD * 2 + (n % 3) * (SLOT + PAD), y: (T.high - SLOT * 2 - PAD) / 2 + Math.floor(n / 3) * (SLOT + PAD),
  w: SLOT, h: SLOT });
export const inside = (b, x, y) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h;

// A building: a little house in its colour.
export function house(ctx, { x, y }, r, colour) {
  ctx.beginPath();
  const shape = [[0, -1.1], [1.1, -0.2], [0.8, -0.2], [0.8, 0.9], [-0.8, 0.9], [-0.8, -0.2], [-1.1, -0.2]];
  shape.forEach(([u, v], i) => ctx[i ? 'lineTo' : 'moveTo'](x + u * r, y + v * r));
  ctx.closePath();
  Object.assign(ctx, { fillStyle: colour, strokeStyle: LOOK.ink, lineWidth: 4, lineJoin: 'round' });
  ctx.fill();
  ctx.stroke();
}

export function edge(ctx, { x, y, w, h }, colour, wide) {
  Object.assign(ctx, { strokeStyle: colour, lineWidth: wide });
  ctx.strokeRect(x, y, w, h);
}
export function strokes(ctx, lines, colour, wide) {
  ctx.beginPath();
  for (const [x0, y0, x1, y1] of lines) { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); }
  Object.assign(ctx, { strokeStyle: colour, lineWidth: wide, lineCap: 'round' });
  ctx.stroke();
}
export function arrowBack(ctx) {
  panel(ctx, BACK, false);
  const x = BACK.x + BACK.w / 2, y = BACK.y + BACK.h / 2;
  strokes(ctx, [[x + 30, y, x - 28, y], [x - 28, y, x - 4, y - 26], [x - 28, y, x - 4, y + 26]], LOOK.ink, 12);
}
