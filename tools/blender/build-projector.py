# Builds the big ship's projector in the owner's untitled.blend (S521, S524): two short nubs that slide out from under the ends of its
# lower rooms, and the wide blue see-through grid that spreads from their tips, with a
# blue border all round that names its squares: 1, 2, 3 across and A, B, C from the ship outward (S526). Run it inside Blender with that file open; running it
# again replaces the last one. cut-farm.py lays the land on it; export-orbit.py packs both. Sizes are Blender units (1000 a metre).
import bpy, bmesh

D = bpy.data
ship, deck = D.scenes['Lab Draft S483'], D.objects['Lower deck structural slab']
HOME = 'Ship rough | projector'
CELL, ACROSS, DEEP, BORDER = 1200, 14, 8, 750  # (the grid's squares, how many of them, and the border round them)
LETTER = 430  # (how big the names on the border are)
MIDDLE, BACK, TOP, THICK = -1030, -25350, 42330, 42  # (its middle across, where it starts: the nubs' tips; its top and thickness)
IN = 2100  # (how far back under the floor the nubs go)


def light(name, colour, alpha):
    m = D.materials.get(name) or D.materials.new(name)
    m.use_nodes = True
    put = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs
    for key, value in (('Base Color', (0, 0, 0, 1)), ('Emission', (*colour, 1)), ('Emission Strength', 1), ('Alpha', alpha)):
        put[key].default_value = value
    m.blend_method, m.shadow_method, m.show_transparent_back = 'BLEND', 'NONE', True
    return m


class Shape:
    def __init__(self):
        self.verts, self.faces, self.mats = [], [], []

    def bar(self, y0, y1, x, z, w0, w1, h0, h1, mat, round_by=0.22):  # (a bevelled bar along y, narrowing)
        n = len(self.verts)
        for y, w, h in ((y0, w0 / 2, h0 / 2), (y1, w1 / 2, h1 / 2)):
            c = min(w, h) * 2 * round_by
            for px, pz in ((c - w, -h), (w - c, -h), (w, c - h), (w, h - c), (w - c, h), (c - w, h), (-w, h - c), (-w, c - h)):
                self.verts.append((x + px, y, z + pz))
        self.faces += [(n + i, n + (i + 1) % 8, n + 8 + (i + 1) % 8, n + 8 + i) for i in range(8)]
        self.faces += [tuple(n + i for i in reversed(range(8))), tuple(n + 8 + i for i in range(8))]
        self.mats += [mat] * 10

    def box(self, x0, x1, y0, y1, z0, z1, mat):
        n = len(self.verts)
        self.verts += [(x, y, z) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
        self.faces += [tuple(n + i for i in f) for f in ((3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7))]
        self.mats += [mat] * 6

    def text(self, words, x, y, z, mat):  # (flat writing, its middle at x, y, read from in front of the ship)
        curve = D.curves.new('name', 'FONT')
        curve.body, curve.size, curve.align_x, curve.align_y, curve.resolution_u = words, LETTER, 'CENTER', 'CENTER', 3
        o = D.objects.new('name', curve)
        mesh, n = o.to_mesh(), len(self.verts)
        self.verts += [(x + v.co.x, y + v.co.y, z) for v in mesh.vertices]
        self.faces += [tuple(n + i for i in p.vertices) for p in mesh.polygons]
        self.mats += [mat] * len(mesh.polygons)
        o.to_mesh_clear()
        D.objects.remove(o)
        D.curves.remove(curve)

    def make(self, name, materials, at=(0, 0, 0)):
        mesh = D.meshes.new(name)
        mesh.from_pydata(self.verts, [], self.faces)
        for m in materials:
            mesh.materials.append(m)
        for face, mat in zip(mesh.polygons, self.mats):
            face.material_index = mat
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        bm.to_mesh(mesh)
        bm.free()
        o = D.objects.new(name, mesh)
        D.collections[HOME].objects.link(o)
        o.parent, o.matrix_parent_inverse, o.location = deck, deck.matrix_world.inverted(), at
        return o


def key(o, path, axis, steps):
    for frame, value in steps:
        getattr(o, path)[axis] = value
        o.keyframe_insert(path, index=axis, frame=frame)


def nubs():
    body = [D.materials[n] for n in ('Station petrol-blue armor', 'Station warm titanium edge', 'Station cyan guide emitters', 'Station caution ochre')]
    for side, x in (('left', -6850), ('right', 4750)):
        s, z = Shape(), 42288
        s.bar(-23300, -24750, x, z, 430, 400, 130, 126, 0)  # the nub
        s.bar(-24700, -25050, x, z, 440, 420, 136, 134, 1)  # its collar
        s.bar(-25040, -25300, x, z, 380, 250, 118, 84, 0)  # its nose
        s.bar(-25290, -25350, x, z, 200, 170, 60, 50, 2)  # the lens the light comes out of
        for k in range(3):
            s.bar(-24250 - 150 * k, -24325 - 150 * k, x, z + 62, 260, 256, 14, 14, 3)
        for edge in (-1, 1):
            s.bar(-23700, -24650, x + edge * 208, z, 24, 18, 30, 26, 2)
        key(s.make(f'Projector | nub {side}', body), 'location', 1, ((1, IN), (24, IN), (80, 0), (470, 0), (516, IN)))


def grid():
    paints = [light('Projector | floor', (0.02, 0.30, 0.85), 0.16), light('Projector | floor lines', (0.25, 0.8, 1.0), 0.5),
              light('Projector | floor names', (0.75, 0.96, 1.0), 0.95)]
    s, w, d, b = Shape(), CELL * ACROSS / 2, CELL * DEEP, BORDER
    s.box(-w - b, w + b, -d - 2 * b, 0, -THICK, 0, 0)
    for x in (-w - b, w + b):
        s.box(x - 24, x + 24, -d - 2 * b, 0, 0, 6, 1)
    for y in (0, -d - 2 * b):
        s.box(-w - b, w + b, y - 24, y + 24, 0, 6, 1)
    for i in range(ACROSS + 1):
        half, x = (24 if i in (0, ACROSS) else 8), -w + i * CELL
        s.box(x - half, x + half, -d - b, -b, 0, 6, 1)
    for j in range(DEEP + 1):
        half, y = (24 if j in (0, DEEP) else 8), -b - j * CELL
        s.box(-w, w, y - half, y + half, 0, 6, 1)
    for i in range(ACROSS):
        for y in (-b / 2, -d - b * 1.5):
            s.text(str(i + 1), -w + (i + 0.5) * CELL, y, 10, 2)
    for j in range(DEEP):
        for x in (-w - b / 2, w + b / 2):
            s.text('ABCDEFGHIJKLMNOPQRSTUVWXYZ'[j], x, -b - (j + 0.5) * CELL, 10, 2)
    o = s.make('Projector | floor', paints, (MIDDLE, BACK, TOP))
    o['cell'], o['border'], o['across'], o['deep'], o['letter'] = CELL, BORDER, ACROSS, DEEP, LETTER  # (the game draws its own: S528)
    key(o, 'scale', 0, ((1, 0.0001), (70, 0.0001), (110, 1), (430, 1), (460, 0.0001)))  # (a line of light between the nubs and past them,)
    key(o, 'scale', 1, ((1, 0.003), (100, 0.003), (165, 1), (400, 1), (440, 0.003)))  # (that then spreads away from the ship)


if HOME not in D.collections:
    ship.collection.children.link(D.collections.new(HOME))
for old in [o for o in D.collections[HOME].objects if o.name.startswith('Projector | ')]:
    D.objects.remove(old)
nubs()
grid()
