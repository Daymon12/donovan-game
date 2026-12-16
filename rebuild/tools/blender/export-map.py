# Blender map export (S397, S405): run inside Blender (runpy.run_path in its console or the Blender MCP) with the farm map open.
# It walks a grid of points every STEP units over the object named LAND, looks straight down at each one and writes
# assets/maps/chicken-planet.bin for src/kit/site/terrain.js: the height there and what the ground is (by its material).
# Axes: the farm came into Blender turned round (the game's export), so the game's x is Blender's -x and the game's z is
# Blender's -y; Blender z is up (the game's y). Heights are measured from BASE, the Blender height of the tan yard, which is
# the game's 0. The grid lines up with the game's 60 squares. (A game point (x, z) is looked for at Blender (-x, -z).)
#
# File (little-endian): 'MAP1', int32 cols, int32 rows, float32 x0, z0, step; then cols*rows int16 heights in tenths of a unit;
# then cols*rows uint8 kinds. Point (i, j) is at x0 + i*step, z0 + j*step, stored at j*cols + i.
# Kinds: 0 tan, 1 brown, 2 grass, 3 rock, 4 water, 255 no ground; plus 8 when the point is no-cut (rock and water always are).
import bpy, struct, os, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree

LAND, STEP, BASE, SQUARE = 'landscape', 20.0, 26.0, 60.0
# (written beside this script's own game folder: run it from its file, with runpy.run_path(path) or blender --python, not pasted in)
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'maps', 'chicken-planet.bin')
TAN, BROWN, GRASS, ROCK, WATER, NONE, NOCUT = 0, 1, 2, 3, 4, 255, 8
# Which kind each landscape material is (by name; a name with 'no-cut' in it is grass that can never be cut).
MATERIALS = {'mountain-#d9a35a': TAN, 'Material.001': BROWN, 'mountain-#6fae48': GRASS, 'mountain-#6f7378': ROCK, 'Material': WATER}


def kind_of(material):
    name = material.name if material else ''
    if 'no-cut' in name:
        return GRASS | NOCUT
    kind = MATERIALS.get(name, GRASS)
    return kind | NOCUT if kind in (ROCK, WATER) else kind


def land_tree(obj):
    bpy.context.view_layer.update()
    mesh = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    mesh.calc_loop_triangles()
    world = obj.matrix_world
    verts = [world @ v.co for v in mesh.vertices]
    tris = [tuple(t.vertices) for t in mesh.loop_triangles]
    kinds = [kind_of(obj.material_slots[t.material_index].material if obj.material_slots else None) for t in mesh.loop_triangles]
    return BVHTree.FromPolygons(verts, tris), kinds, verts


def first_on_grid(low):
    # The first point at or past low that sits on the game's grid (its squares' lines are at SQUARE/2 past a multiple of SQUARE).
    off = (SQUARE / 2) % STEP
    return math.ceil((low - off) / STEP) * STEP + off


def export():
    obj = bpy.data.objects[LAND]
    tree, kinds, verts = land_tree(obj)
    xs, ys, zs = [-v.x for v in verts], [-v.y for v in verts], [v.z for v in verts]  # (in the game's x and z)
    x0, z0 = first_on_grid(min(xs)), first_on_grid(min(ys))
    cols, rows = int((max(xs) - x0) // STEP) + 1, int((max(ys) - z0) // STEP) + 1
    top, down = max(zs) + 100, Vector((0, 0, -1))
    heights, marks = [], bytearray()
    for j in range(rows):
        for i in range(cols):
            hit, _, index, _ = tree.ray_cast(Vector((-(x0 + i * STEP), -(z0 + j * STEP), top)), down)
            heights.append(round((hit.z - BASE) * 10) if hit else 0)
            marks.append(kinds[index] if hit else NONE)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'wb') as f:
        f.write(b'MAP1' + struct.pack('<iifff', cols, rows, x0, z0, STEP))
        f.write(struct.pack(f'<{len(heights)}h', *heights))
        f.write(bytes(marks))
    print(f'map: {cols} x {rows} points every {STEP} from ({x0}, {z0}) to {OUT}')


export()
