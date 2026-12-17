// Packed models: the big scenes made in Blender, saved by tools/blender/export-orbit.py (the layout is written there) and drawn as
// modelled. readPack(bytes) gives { ...what the header says, parts }, each part with its name, its kind (lit, glow, glass or add: light
// added to what is behind it), places, colours and corners. createPainter(scene).mesh(part) makes its mesh; parts of a kind share one
// material, so a whole ship is a few draws. A part coloured by the facet (faces) has no normals: the card works those out, flat.

const MAGIC = 'PAK1';

export function readPack(bytes) {
  const view = new DataView(bytes), text = (from, n) => new TextDecoder().decode(new Uint8Array(bytes, from, n));
  if (text(0, 4) !== MAGIC) throw Error('not a packed model');
  const size = view.getInt32(4, true), start = 8 + size, { parts, ...rest } = JSON.parse(text(8, size));
  return { ...rest, parts: parts.map(part => {
    let at = start + part.at;
    const take = (Kind, n) => { const from = at; at += n * Kind.BYTES_PER_ELEMENT; return new Kind(bytes, from, n); };
    const places = take(Int16Array, part.verts * 4), normals = part.normals ? take(Int8Array, part.verts * 4) : null;
    const colours = take(Uint8Array, (part.faces ? part.corners / 3 : part.verts) * 4);
    return { ...part, places, normals, colours, corners: take(Uint16Array, part.corners), count: part.corners };
  }) };
}

// A part's arrays as Babylon wants them. By the facet, every triangle gets its own three corners in its own colour.
export function arraysOf({ places, normals, colours, corners, count, middle, scale, faces, verts }) {
  const n = faces ? count : verts, positions = new Float32Array(n * 3), colors = new Float32Array(n * 4);
  const turned = normals ? new Float32Array(n * 3) : null, indices = faces ? new Uint32Array(n) : corners;
  for (let i = 0; i < n; i++) {
    const from = (faces ? corners[i] : i) * 4, paint = (faces ? Math.floor(i / 3) : i) * 4;
    for (let k = 0; k < 3; k++) positions[i * 3 + k] = middle[k] + places[from + k] * scale;
    for (let k = 0; k < 4; k++) colors[i * 4 + k] = colours[paint + k] / 255;
    if (turned) for (let k = 0; k < 3; k++) turned[i * 3 + k] = normals[from + k] / 127;
    if (faces) indices[i] = i;
  }
  return { positions, colors, normals: turned, indices };
}

const ADD = 1, BLEND = 2; // (Babylon's own numbers: light added on top, and see-through)
function paintFor(scene, kind) {
  const m = new BABYLON.StandardMaterial(`packed-${kind}`, scene);
  m.specularColor = new BABYLON.Color3(0, 0, 0);
  if (kind === 'lit') return m;
  m.emissiveColor = new BABYLON.Color3(1, 1, 1);
  m.disableLighting = true;
  m.isGlow = true;
  m.backFaceCulling = false;
  if (kind === 'glow') return m;
  m.transparencyMode = BLEND;
  m.alphaMode = kind === 'add' ? ADD : BLEND;
  m.disableDepthWrite = true;
  return m;
}

export function createPainter(scene) {
  const paints = new Map();
  const paint = kind => paints.get(kind) ?? paints.set(kind, paintFor(scene, kind)).get(kind);
  return {
    paint,
    mesh(part, parent) {
      const mesh = new BABYLON.Mesh(part.name, scene), data = new BABYLON.VertexData(), arrays = arraysOf(part);
      Object.assign(data, { positions: arrays.positions, colors: arrays.colors, indices: arrays.indices });
      if (arrays.normals) data.normals = arrays.normals;
      data.applyToMesh(mesh);
      mesh.hasVertexAlpha = part.kind === 'glass';
      mesh.material = paint(part.kind);
      mesh.parent = parent;
      mesh.isPickable = false;
      return mesh;
    },
  };
}
