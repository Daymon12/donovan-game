# Cuts the farm yard out of the owner's Chicken Planet (scene "Scene" in untitled.blend: the object "landscape" and what stands on it)
# and lays it on the big ship's blue floor, as one painted object "Projection | farm yard" (S523). Nothing in the Chicken Planet scene
# changes. Run it inside Blender with that file open; running it again replaces the last cut. export-orbit.py then packs it.
# The snip is U0..U1 wide and V0..V1 deep in the farm's own units (right and up as the farm is seen from above, its back at the top).
# Life size is 27.1 Blender units to one of those; SCALE is how big it is shown. It fills the grid's squares, inside its border (build-projector.py).
# The mountains and all that is up on them are only a faint blue light (S525); the low ground and what stands on it are in their colours.
import bpy, bmesh
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

SCALE = 5.544
SNIP, WHOLE = (-1073, 1923, -1215, 490), (-1739, 2589, -2105, 490)  # (what the grid shows in Blender; all the game may show: S528)
BASE, HIGH, LOW = 0, 75, 0.36  # (how deep the cut earth goes; land above HIGH is mountain, shown this much lower, not to hide the ship)
AT = (-1030, -25350 - 750, 42338)  # (the middle of the back of the grid's squares, on its top: build-projector.py)
STEP, LIFE = 20, 27.14  # (how far apart the ground's heights are read; life size: 1650 high, as 60.8 of the farm's units)
NAME, ALL, SHOWN = 'Projection | farm yard', 'Projection | whole cut (for the game)', 'Ship rough | projection'
EARTH, GHOST = (0.085, 0.045, 0.018, 1), (0.06, 0.42, 1.0)
D = bpy.data
farm, ship = D.scenes['Scene'], D.scenes['Lab Draft S483']
TURN = Matrix.Rotation(3.141592653589793, 4, 'Z')  # (the farm came into Blender turned round)


def colour(m):
    n = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if m and m.node_tree else None
    if not n:
        return (*m.diffuse_color[:3], 1) if m else (0.5, 0.5, 0.5, 1)
    base, shine, power = (n.inputs[k].default_value for k in ('Base Color', 'Emission', 'Emission Strength'))
    return (*(min(1, max(base[i], shine[i] * power)) for i in range(3)), 1)


class Cut:
    def __init__(self):
        self.verts, self.faces, self.paint = [], [], []

    def face(self, spots, c):
        n = len(self.verts)
        self.verts += [tuple(s) for s in spots]
        self.faces.append(range(n, n + len(spots)))
        self.paint.append(c)

    def mesh(self, bm, colours):
        for f in bm.faces:
            self.face([v.co for v in f.verts], colours[min(f.material_index, len(colours) - 1)])


# How high the low ground is every STEP, row by row from the front, in tenths; -1 under the mountains and past them. The game closes the
# land's cut sides with these when it is shown bigger (S527).
def heights(bm, solid):
    bm.faces.ensure_lookup_table()
    tree, out = BVHTree.FromBMesh(bm), []
    for j in range((V1 - V0) // STEP + 1):
        for i in range((U1 - U0) // STEP + 1):
            u, v = min(max(U0 + i * STEP, U0 + 1), U1 - 1), min(max(V0 + j * STEP, V0 + 1), V1 - 1)
            at, _, n, _ = tree.ray_cast(Vector((u, v, 5000)), Vector((0, 0, -1)))
            out.append(round(at.z * 10) if at and bm.faces[n] in solid else -1)
    return out


def ground(cut, land):
    bm = bmesh.new()
    bm.from_mesh(land.data)
    bm.transform(TURN @ land.matrix_world)
    for co, no in (((U0, 0, 0), (-1, 0, 0)), ((U1, 0, 0), (1, 0, 0)), ((0, V0, 0), (0, -1, 0)), ((0, V1, 0), (0, 1, 0))):
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, clear_outer=True)
    bm.normal_update()
    colours, rock = [colour(m) for m in land.data.materials], land.data.materials.find('mountain-#6f7378')
    solid = set()
    for f in bm.faces:
        if f.material_index == rock or max(v.co.z for v in f.verts) > HIGH:
            lean = 0.5 + 0.5 * f.normal.dot(Vector((-0.55, -0.45, 0.7)))  # (a little more light on the sides that face the sun, for its shape)
            spots = [(v.co.x, v.co.y, v.co.z if v.co.z < HIGH else HIGH + (v.co.z - HIGH) * LOW) for v in f.verts]
            cut.face(spots, (*GHOST, 0.035 + 0.10 * max(0, lean)))
        else:
            solid.add(f)
            cut.face([v.co for v in f.verts], colours[f.material_index])
    bm.faces.index_update()
    high = heights(bm, solid)
    on = lambda e, axis, at: all(abs(v.co[axis] - at) < 0.01 for v in e.verts)
    for e in [e for e in bm.edges if e.is_boundary and any(on(e, a, q) for a, q in ((0, U0), (0, U1), (1, V0), (1, V1)))]:
        if e.link_faces[0] not in solid:
            continue
        loop = next(l for l in e.link_faces[0].loops if l.edge == e)
        a, b = loop.vert.co, loop.link_loop_next.vert.co
        cut.face([b, a, (a.x, a.y, BASE), (b.x, b.y, BASE)], EARTH)  # (the cut side, down to the grid)
    bm.free()
    return high


def things(cut, land):
    count = 0
    for o in farm.objects:
        if o.type != 'MESH' or o is land or not o.visible_get(view_layer=farm.view_layers[0]) or o.name.startswith('parking-station'):
            continue
        to = TURN @ o.matrix_world
        spots = [to @ Vector(c) for c in o.bound_box]
        mid = sum(spots, Vector()) / 8
        if not (U0 + 25 < mid.x < U1 - 25 and V0 + 25 < mid.y < V1 - 25 and min(s.z for s in spots) < HIGH):
            continue
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bm.transform(to)
        if to.determinant() < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        cut.mesh(bm, [colour(m) for m in o.data.materials] or [(0.5, 0.5, 0.5, 1)])
        bm.free()
        count += 1
    return count


def painted(name, clear):  # (a material that shows the colours painted on the mesh; clear: as see-through light)
    m = D.materials.get(name) or D.materials.new(name)
    m.use_nodes = True
    tree = m.node_tree
    tree.nodes.clear()
    paint, out = tree.nodes.new('ShaderNodeVertexColor'), tree.nodes.new('ShaderNodeOutputMaterial')
    paint.layer_name = 'Col'
    shade = tree.nodes.new('ShaderNodeBsdfPrincipled')
    shade.inputs['Specular'].default_value = 0.1
    tree.links.new(paint.outputs['Color'], shade.inputs['Emission' if clear else 'Base Color'])
    tree.links.new(shade.outputs[0], out.inputs['Surface'])
    if clear:
        shade.inputs['Base Color'].default_value = (0, 0, 0, 1)
        tree.links.new(paint.outputs['Alpha'], shade.inputs['Alpha'])
        m.blend_method, m.shadow_method, m.show_transparent_back = 'BLEND', 'NONE', True
    return m


def lay(name, snip, hidden):
    global U0, U1, V0, V1
    U0, U1, V0, V1 = snip
    cut, land = Cut(), D.objects['landscape']
    high = ground(cut, land)
    count = things(cut, land)
    if name in D.objects:
        D.objects.remove(D.objects[name])
    mesh = D.meshes.new(name)
    mesh.from_pydata(cut.verts, [], [list(f) for f in cut.faces])
    paint = mesh.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    for m in (painted('Projection | painted', False), painted('Projection | mountains', True)):
        mesh.materials.append(m)
    for face, c in zip(mesh.polygons, cut.paint):
        for n in face.loop_indices:
            paint.data[n].color = c
        face.material_index = 0 if c[3] == 1 else 1
    mesh.transform(Matrix.Scale(SCALE, 4) @ Matrix.Translation((-(U0 + U1) / 2, -V1, -BASE)))
    home = D.collections.get(SHOWN) or D.collections.new(SHOWN)
    if home.name not in ship.collection.children:
        ship.collection.children.link(home)
    o, deck = D.objects.new(name, mesh), D.objects['Lower deck structural slab']
    home.objects.link(o)
    o['heights'], o['cols'], o['step'], o['scale'], o['life'] = high, (U1 - U0) // STEP + 1, STEP, SCALE, LIFE / SCALE
    o['size'] = [U1 - U0, V1 - V0]
    o.parent, o.matrix_parent_inverse, o.location = deck, deck.matrix_world.inverted(), AT
    for frame, tall in ((1, 0.0001), (165, 0.0001), (205, 1), (380, 1), (400, 0.0001)):  # (it grows up out of the open floor)
        o.scale[2] = tall
        o.keyframe_insert('scale', index=2, frame=frame)
    o.hide_viewport = o.hide_render = hidden
    print(f'{name}: {count} things, {len(mesh.polygons)} faces, shown at 1/{27.1 / SCALE:.1f} of life size')


lay(NAME, SNIP, False)
lay(ALL, WHOLE, True)
