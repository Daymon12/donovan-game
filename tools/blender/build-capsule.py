# Builds the capsule and the pod it floats over (S705, S706), after mockups/capsule-garage-emblem.png, in a file of their own:
#   blender -b --factory-startup -P tools/blender/build-capsule.py -- blender/capsule.blend
# 1 unit is 1 m, the person is 1.65 m tall, and the front faces -Y (+z in the game). The collection 'Capsule' holds two handles, each
# with its parts: 'Capsule' (Capsule_Shell, Capsule_Seams and the emblems Emblem_Wheel and Emblem_Globe, one shown at a time) and
# 'CapsulePod' (Pod_Base, Pod_Glow). export-capsule.py packs them for the game.
import math
import sys
import bpy
from mathutils import Matrix, Vector

OUT = sys.argv[sys.argv.index('--') + 1]
D = bpy.data
for o in list(D.objects):
    D.objects.remove(o)
home = D.collections.new('Capsule')
bpy.context.scene.collection.children.link(home)


def paint(name, hexed, glow=0.0):
    rgb = [int(hexed[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    line = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb] + [1]
    m = D.materials.new(name)
    m.use_nodes = True
    m.diffuse_color = line
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = line if not glow else [0, 0, 0, 1]
    b.inputs['Roughness'].default_value = 0.6
    b.inputs['Specular'].default_value = 0.2
    if glow:
        b.inputs['Emission'].default_value = line
        b.inputs['Emission Strength'].default_value = glow
    return m


BLUE, SKY, DEEP = paint('Capsule | blue', '#3b4b6b'), paint('Capsule | light blue', '#50638a'), paint('Capsule | deep blue', '#2b3957')
TEAL, DUSK = paint('Capsule | teal', '#2f7473'), paint('Capsule | dark teal', '#24565b')
SEAM, CREAM = paint('Capsule | seam', '#5fe3f5', 1.3), paint('Capsule | emblem', '#ebe7da')
HULL, PLATE, TRIM = paint('Pod | hull', '#24485a'), paint('Pod | plate', '#1b2a38'), paint('Pod | trim', '#8b9096')
RING, SOFT, OCHRE = paint('Pod | blue light', '#35b6ff', 1.4), paint('Pod | soft light', '#1c6fae', 0.9), paint('Pod | ochre', '#d98a2b')


class Shape:
    def __init__(self):
        self.spots, self.faces, self.paints = [], [], []

    def face(self, points, colour):
        n = len(self.spots)
        self.spots += [tuple(p) for p in points]
        self.faces.append(range(n, n + len(points)))
        self.paints.append(colour)

    def loft(self, rings, colour, caps=True):  # (rings from the bottom up, each anticlockwise from above; colour(band, side) or one)
        pick = colour if callable(colour) else (lambda band, side: colour)
        for b, (low, high) in enumerate(zip(rings, rings[1:])):
            for i in range(len(low)):
                j = (i + 1) % len(low)
                self.face([low[i], low[j], high[j], high[i]], pick(b, i))
        if caps:
            self.face(list(reversed(rings[0])), pick(-1, 0))
            self.face(rings[-1], pick(len(rings), 0))

    def band(self, inner, outer, low, high, colour):  # (a flat ring with a thickness: two outlines of as many (x, y))
        up = lambda line, z: [(x, y, z) for x, y in line]
        a, b, c, d = up(inner, low), up(outer, low), up(outer, high), up(inner, high)
        for i in range(len(inner)):
            j = (i + 1) % len(inner)
            for p, q in ((b, c), (c, d), (d, a), (a, b)):
                self.face([p[i], p[j], q[j], q[i]], colour)

    def slab(self, outline, low, high, colour):
        self.loft([[(x, y, low) for x, y in outline], [(x, y, high) for x, y in outline]], colour)

    def to(self, name, parent, turn=Matrix()):
        mesh = D.meshes.new(name)
        mesh.from_pydata([turn @ Vector(p) for p in self.spots], [], [list(f) for f in self.faces])
        used = list(dict.fromkeys(self.paints))
        for m in used:
            mesh.materials.append(m)
        for poly, m in zip(mesh.polygons, self.paints):
            poly.material_index = used.index(m)
        mesh.validate()
        o = D.objects.new(name, mesh)
        home.objects.link(o)
        o.parent = parent
        return o


def handle(name):
    o = D.objects.new(name, None)
    o.empty_display_size = 0.2
    home.objects.link(o)
    return o


def circle(r, n, at=0.0, squash=1.0):
    return [(r * squash * math.cos(math.tau * (i + at) / n), r * math.sin(math.tau * (i + at) / n)) for i in range(n)]


# ----- The capsule: an eight-sided pill, wide flat faces with narrow corners, 0.8 m tall and 0.4 m across.
def eight(z, w, c):
    return [(w - c, -w, z), (w, c - w, z), (w, w - c, z), (w - c, w, z), (c - w, w, z), (-w, w - c, z), (-w, c - w, z), (c - w, -w, z)]


LOW, HIGH = 0.185, 0.56  # (its two belts)
W, C = 0.2, 0.054
rings = [eight(0, 0.07, 0.03), eight(0.075, 0.145, 0.046), eight(LOW, W, C), eight(HIGH, W, C), eight(0.69, 0.152, 0.05), eight(0.8, 0.066, 0.028)]
# (sides 7, 1, 3, 5 are the wide faces: front, right, back, left; the others are the corners)
WIDE, NARROW = {0: DEEP, 1: BLUE, 2: BLUE, 3: BLUE, 4: SKY}, {0: DUSK, 1: DUSK, 2: TEAL, 3: TEAL, 4: DUSK}
capsule = handle('Capsule')
shell = Shape()
shell.loft(rings, lambda band, side: DEEP if band < 0 else SKY if band > 4 else (WIDE if side in (7, 3) else NARROW)[band])
shell.to('Capsule_Shell', capsule)


def rod(shape, a, b, wide, colour):  # (a flat light laid along an edge of the shell, standing a little out of it)
    a, b = Vector(a), Vector(b)
    out = ((a + b) / 2 - Vector((0, 0, (a.z + b.z) / 2))).normalized()
    along = (b - a).normalized()
    side = along.cross(out).normalized() * wide / 2
    a, b = a + (b - a) * 0.08, b - (b - a) * 0.08
    inside, proud = -out * 0.006, out * 0.007
    low = [a - side + inside, a + side + inside, a + side + proud, a - side + proud]
    shape.loft([low, [p + (b - a) for p in low]], colour)


seams = Shape()
for z in (LOW, HIGH):
    flat = lambda w: [(x, y) for x, y, _ in eight(0, w, C)]
    seams.band(flat(W - 0.01), flat(W + 0.004), z - 0.0065, z + 0.0065, SEAM)
for corner in (0, 4):  # (the front right corner, and the one across from it)
    rod(seams, rings[4][corner], rings[5][corner], 0.022, SEAM)
    rod(seams, rings[3][corner], rings[4][corner], 0.012, SEAM)
    rod(seams, rings[1][corner], rings[2][corner], 0.022, SEAM)
seams.to('Capsule_Seams', capsule)

# The emblems, drawn lying flat and stood up on the front face: each a part of its own, so one takes another's place.
STOOD = Matrix.Translation((0, -W, (LOW + HIGH) / 2)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
THICK = (-0.004, 0.012)


def wheel():
    s, n, treads = Shape(), 120, 12
    tall = lambda i: 0.136 if (i * treads / n + 0.28) % 1 < 0.56 else 0.122
    rim = [(tall(i) * math.cos(math.tau * i / n + math.pi / 2), tall(i) * math.sin(math.tau * i / n + math.pi / 2)) for i in range(n)]
    hole = [(0.094 * math.cos(math.tau * i / n + math.pi / 2), 0.094 * math.sin(math.tau * i / n + math.pi / 2)) for i in range(n)]
    s.band(hole, rim, *THICK, CREAM)
    s.band(circle(0.018, 24), circle(0.034, 24), *THICK, CREAM)
    for k in range(3):
        turn = Matrix.Rotation(math.tau * k / 3, 2)
        s.slab([tuple(turn @ Vector(p)) for p in ((0.012, 0.028), (0.02, 0.0965), (-0.02, 0.0965), (-0.012, 0.028))], *THICK, CREAM)
    return s


def globe():
    s, n, r, t = Shape(), 64, 0.13, 0.013
    s.band(circle(r - t * 1.3, n), circle(r, n), *THICK, CREAM)
    s.band([(x * 0.43, y) for x, y in circle(r - t, n)], [(x * 0.55, y) for x, y in circle(r - t * 0.6, n)], *THICK, CREAM)
    s.slab([(t / 2, t - r), (t / 2, r - t), (-t / 2, r - t), (-t / 2, t - r)], *THICK, CREAM)
    for y in (-0.062, 0, 0.062):
        x = math.sqrt((r - t) ** 2 - y * y)
        s.slab([(-x, y - t / 2), (x, y - t / 2), (x, y + t / 2), (-x, y + t / 2)], *THICK, CREAM)
    return s


wheel().to('Emblem_Wheel', capsule, STOOD)
globe().to('Emblem_Globe', capsule, STOOD).hide_render = True
D.objects['Emblem_Globe'].hide_viewport = True

# ----- The pod: a low sixteen-sided plate of the ship's own metal with one blue circle of light, and four readers round the capsule.
pod = handle('CapsulePod')
base, light = Shape(), Shape()
N, HALF = 16, 0.5
ring = lambda r, z, n=N: [(x, y, z) for x, y in circle(r, n, HALF)]
base.loft([ring(0.62, 0), ring(0.66, 0.03), ring(0.66, 0.055), ring(0.6, 0.09)], lambda band, side: PLATE if band in (-1, 0) else HULL)
base.band(circle(0.555, N, HALF), circle(0.6, N, HALF), 0.07, 0.1, TRIM)
base.band(circle(0.385, N, HALF), circle(0.425, N, HALF), 0.07, 0.1, TRIM)
base.loft([ring(0.385, 0.09), ring(0.385, 0.093)], PLATE)
light.band(circle(0.43, N, HALF), circle(0.55, N, HALF), 0.085, 0.098, RING)  # (the blue circle)
# (the seat under the capsule: eight sides like its own, and a soft light in it)
base.band(circle(0.17, 8, HALF), circle(0.235, 8, HALF), 0.09, 0.125, HULL)
light.loft([ring(0.17, 0.09, 8), ring(0.17, 0.108, 8)], SOFT)
light.band(circle(0.1, 8, HALF), circle(0.12, 8, HALF), 0.1, 0.112, RING)
for k in range(4):
    turn = Matrix.Rotation(math.tau * (k + 0.5) / 4, 4, 'Z')
    at = lambda *points: [turn @ Vector(p) for p in points]
    foot = lambda x0, x1, w, z: at((x0, -w, z), (x1, -w, z), (x1, w, z), (x0, w, z))
    base.loft([foot(0.295, 0.375, 0.055, 0.09), foot(0.29, 0.36, 0.045, 0.17), foot(0.265, 0.31, 0.03, 0.25)], lambda band, side: TRIM if band == 1 else HULL)
    light.loft([foot(0.272, 0.293, 0.018, 0.178), foot(0.256, 0.28, 0.014, 0.238)], RING)  # (its eye, looking in at the capsule)
    for side in (-1, 1):
        mark = lambda z: [p + turn @ Vector((0, side * 0.03, 0)) for p in foot(0.56, 0.595, 0.011, z)]
        base.loft([mark(0.099), mark(0.103)], OCHRE)
base.to('Pod_Base', pod)
light.to('Pod_Glow', pod)
pod.location = (1.4, 0, 0)  # (side by side here)

s = bpy.context.scene
s.name = 'Capsule'
s.unit_settings.system = 'METRIC'
for o in home.objects:
    if o.type == 'MESH':
        print(o.name, len(o.data.polygons), 'faces', [round(v, 3) for v in o.dimensions])
bpy.ops.wm.save_as_mainfile(filepath=OUT)
