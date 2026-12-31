// The 3D TV screen in front of the pod: draws a 3x2 capsule picker directly over the ship's cyan TV (replacing the old barn/house/fence/
// tree/square/T icons). Each tile shows the capsule's emblem (chicken, zombie, wheel, globe, capsule); tapping a tile swaps it onto the pod.
import { podOf } from '../../core/board.js';
import { backpackOf } from '../../core/backpack.js';
import { looseOf } from '../../core/home.js';
import { isCapsule } from '../../core/capsule.js';

export const emblemKeyOf = cap => {
  if (cap?.emblem === 'zombie' || cap?.holds?.zombies?.length) return 'zombie';
  if (cap?.emblem === 'chicken' || cap?.holds?.kind === 'chicken' || cap?.holds?.hens?.length) return 'chicken';
  if (cap?.emblem === 'wheel' || Object.keys(cap?.holds?.vehicles ?? {}).length) return 'wheel';
  if (cap?.emblem === 'globe' || cap?.holds?.land) return 'globe';
  return 'capsule';
};

// A green head with red eyes and a gap-toothed mouth.
function drawZombie(ctx, s) {
  ctx.fillStyle = '#8fd06a';
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 0.36, s * 0.44, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff4b4b';
  for (const x of [-0.15, 0.15]) {
    ctx.beginPath();
    ctx.arc(s * x, -s * 0.08, s * 0.08, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#12343f';
  ctx.fillRect(-s * 0.18, s * 0.14, s * 0.36, s * 0.13);
  ctx.fillStyle = '#ffffff';
  for (const x of [-0.12, 0.05]) ctx.fillRect(s * x, s * 0.14, s * 0.07, s * 0.06);
}

function drawEmblem(ctx, key, cx, cy, s) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(3, s * 0.14);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (key === 'chicken') {
    ctx.beginPath();
    ctx.ellipse(-s * 0.05, s * 0.12, s * 0.42, s * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(s * 0.25, -s * 0.18, s * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff4b4b';
    ctx.beginPath();
    ctx.arc(s * 0.22, -s * 0.42, s * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffb830';
    ctx.beginPath();
    ctx.moveTo(s * 0.44, -s * 0.22);
    ctx.lineTo(s * 0.65, -s * 0.12);
    ctx.lineTo(s * 0.44, -s * 0.05);
    ctx.closePath();
    ctx.fill();
  } else if (key === 'zombie') {
    drawZombie(ctx, s);
  } else if (key === 'wheel') {
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.14, 0, Math.PI * 2);
    ctx.fill();
  } else if (key === 'globe') {
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-s * 0.42, 0);
    ctx.lineTo(s * 0.42, 0);
    ctx.moveTo(0, -s * 0.42);
    ctx.lineTo(0, s * 0.42);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-s * 0.24, -s * 0.38);
    ctx.lineTo(s * 0.24, -s * 0.38);
    ctx.lineTo(s * 0.34, -s * 0.2);
    ctx.lineTo(s * 0.34, s * 0.28);
    ctx.lineTo(s * 0.24, s * 0.4);
    ctx.lineTo(-s * 0.24, s * 0.4);
    ctx.lineTo(-s * 0.34, s * 0.28);
    ctx.lineTo(-s * 0.34, -s * 0.2);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
}

export function tvEntries(save, station, pod) {
  const all = [], onPod = podOf(station);
  if (onPod) all.push({ cap: onPod, where: 'pod', emblem: emblemKeyOf(onPod), active: true, tap: () => {} });
  backpackOf(save).forEach((cap, i) => {
    if (isCapsule(cap)) all.push({ cap, where: `pack:${i}`, emblem: emblemKeyOf(cap), active: false, tap: () => pod.swapFromBackpack(i) });
  });
  looseOf(station).forEach((cap, i) => {
    if (isCapsule(cap)) all.push({ cap, where: `floor:${i}`, emblem: emblemKeyOf(cap), active: false, tap: () => pod.swapFromFloor(i) });
  });
  if (all.length <= 6) return all;
  // Guarantee every distinct emblem (zombie, chicken, wheel, globe) gets a tile before showing duplicate emblems.
  const seen = new Set(), head = [], rest = [];
  for (const item of all) {
    if (!seen.has(item.emblem)) { seen.add(item.emblem); head.push(item); }
    else rest.push(item);
  }
  return [...head, ...rest].slice(0, 6);
}

export function createTvMenu(scene, { save, station, pod, parent = null, at = { x: 0, y: 0, z: 0 } }) {
  const W = 768, H = 512, planeW = 192, planeH = 126;
  const plane = BABYLON.MeshBuilder?.CreatePlane?.('tv-capsule-screen', { width: planeW, height: planeH }, scene);
  const tex = BABYLON.DynamicTexture ? new BABYLON.DynamicTexture('tv-capsule-tex', { width: W, height: H }, scene, true) : null;
  let mat = null;
  if (plane && tex) {
    mat = new BABYLON.StandardMaterial('tv-capsule-mat', scene);
    mat.diffuseTexture = tex;
    mat.emissiveTexture = tex;
    mat.disableLighting = true;
    mat.backFaceCulling = false;
    plane.material = mat;
    plane.parent = parent;
    plane.position.set(at.x, at.y + 92, at.z + 24);
    plane.rotation.y = Math.PI;
    plane.kind = 'tv-screen';
    plane.isPickable = true;
  }
  let lastKey = '';
  const paint = list => {
    const ctx = tex?.getContext?.();
    if (!ctx) return;
    ctx.fillStyle = '#0e6685';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#38d6ff';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, W - 14, H - 14);
    const pad = 28, gap = 22, tw = (W - pad * 2 - gap * 2) / 3, th = (H - pad * 2 - gap) / 2;
    for (let i = 0; i < 6; i++) {
      const col = i % 3, row = Math.floor(i / 3), x = pad + col * (tw + gap), y = pad + row * (th + gap);
      const item = list[i];
      ctx.fillStyle = item?.active ? '#1d86ab' : '#147496';
      ctx.fillRect(x, y, tw, th);
      ctx.strokeStyle = item?.active ? '#f5b942' : '#35c7ee';
      ctx.lineWidth = item?.active ? 10 : 5;
      ctx.strokeRect(x, y, tw, th);
      if (item) drawEmblem(ctx, item.emblem, x + tw / 2, y + th / 2, Math.min(tw, th) * 0.44);
    }
    tex.update();
  };
  const update = () => {
    const list = tvEntries(save, station, pod);
    const key = list.map(e => `${e.where}:${e.emblem}:${e.active ? 1 : 0}`).join('|');
    if (key === lastKey) return;
    lastKey = key;
    paint(list);
  };
  const tap = point => {
    if (!plane || !point) return false;
    const localX = point.x - plane.position.x, localY = point.y - plane.position.y;
    const u = Math.max(0, Math.min(0.999, 0.5 - localX / planeW));
    const v = Math.max(0, Math.min(0.999, 0.5 - localY / planeH));
    const idx = Math.floor(v * 2) * 3 + Math.floor(u * 3);
    const picked = tvEntries(save, station, pod)[idx];
    if (!picked) return false;
    picked.tap();
    lastKey = '';
    update();
    return true;
  };
  update();
  return { node: plane, tap, update, dispose() { plane?.dispose?.(); mat?.dispose?.(); tex?.dispose?.(); } };
}
