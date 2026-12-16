# Blender ground export (S397, S405, S410): run inside Blender with the farm map open, after export-map.py. It takes the object
# named LAND exactly as modelled, splits it along the game's square lines (every SQUARE units, on the half squares, as the
# farm's grid) so each piece lies in one square, and writes assets/maps/chicken-planet-ground.bin for src/kit/site/ground-mesh.js:
# every triangle in game space with its material's own colour and the square it lies in. Nothing in the .blend changes.
# Axes as export-map.py: the game's x is Blender's -x, the game's z Blender's -y (the farm came into Blender turned round), and
# Blender z is up (less BASE, the tan yard's height). Turning round keeps each triangle's winding.
#
# File (little-endian): 'GND1', int32 triangles; then per triangle 9 float32 (three corners x, y, z), 3 uint8 (r, g, b in sRGB),
# 1 uint8 (0: may be cut, 1: rock, water or no-cut: never cut), int16 si, int16 sj (its square: x and z of its middle / SQUARE).
import bpy, bmesh, struct, os, math
from mathutils import Vector

LAND, BASE, SQUARE = 'landscape', 26.0, 60.0
# (written beside this script's own game folder: run it from its file, with runpy.run_path(path) or blender --python, not pasted in)
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'maps', 'chicken-planet-ground.bin')
NEVER = ('mountain-#6f7378', 'Material')  # (rock and water; any material with 'no-cut' in its name too)


def srgb(c):
    return max(0, min(255, round(255 * (12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055))))


def colour_of(material):
    if material is None:
        return (128, 128, 128)
    node = next((n for n in material.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if material.use_nodes else None
    c = node.inputs['Base Color'].default_value if node else material.diffuse_color
    return tuple(srgb(c[k]) for k in range(3))


def split_mesh(obj):
    bpy.context.view_layer.update()
    bm = bmesh.new()
    bm.from_object(obj, bpy.context.evaluated_depsgraph_get())
    bm.transform(obj.matrix_world)
    xs, ys = [v.co.x for v in bm.verts], [v.co.y for v in bm.verts]
    for axis, lo, hi in ((0, min(xs), max(xs)), (1, min(ys), max(ys))):
        k = math.ceil((lo - SQUARE / 2) / SQUARE)
        while k * SQUARE + SQUARE / 2 < hi:
            normal = Vector((1, 0, 0)) if axis == 0 else Vector((0, 1, 0))
            co = Vector((k * SQUARE + SQUARE / 2, 0, 0)) if axis == 0 else Vector((0, k * SQUARE + SQUARE / 2, 0))
            geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
            bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=normal)
            k += 1
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])  # (every face pointing out, so the game lights it the right way)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    return bm


def export():
    obj = bpy.data.objects[LAND]
    bm = split_mesh(obj)
    slots = [s.material for s in obj.material_slots]
    looks = [(colour_of(m), 1 if m and (m.name in NEVER or 'no-cut' in m.name) else 0) for m in slots] or [((128, 128, 128), 0)]
    out = bytearray()
    for f in bm.faces:
        (r, g, b), never = looks[min(f.material_index, len(looks) - 1)]
        mid = f.calc_center_median()
        corners = [c for v in f.verts for c in (-v.co.x, v.co.z - BASE, -v.co.y)]
        out += struct.pack('<9f4B2h', *corners, r, g, b, never, round(-mid.x / SQUARE), round(-mid.y / SQUARE))
    count = len(bm.faces)
    bm.free()
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'wb') as fh:
        fh.write(b'GND1' + struct.pack('<i', count) + bytes(out))
    print(f'ground: {count} triangles to {OUT} ({round((8 + len(out)) / 1e6, 1)} MB)')


export()
