# Exports the orbit view (S495, S520, S521, S524): the big ship and the low-poly planet under it. Run Blender in the background on a COPY of
# the owner's untitled.blend:
#   blender -b copy.blend -P tools/blender/export-orbit.py -- assets/orbit
# It writes ship.bin, farm.bin (the land on its projector) and planet.bin for src/kit/packed.js; nothing is saved over the file it
# reads. The ship's middle is the game's 0, one game unit is 1000 Blender units (712 for the ship, BIG), game x, y, z are Blender x, z, y. Of the planet
# only the belt that can be seen from the ship's path goes in (it turns under the ship and never tips), cut like an orange into slices
# so the far ones are not drawn.
#
# File (little-endian): 'PAK1', int32 header length, the header (JSON, padded with spaces to 4 bytes), then the parts' arrays, each at a
# multiple of 4: places int16 x4 (x, y, z, 0; times the part's scale, plus its middle), normals int8 x4 (only where the header says
# so), colours uint8 x4 (sRGB and alpha; one a place, or one a triangle where the header says faces), corners uint16 x3 a triangle.
# A part: { name, kind (lit, glow, glass or add), middle, scale, verts, corners, normals, faces, at }.
import bpy, json, math, os, re, struct, sys
from array import array
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

OUT = sys.argv[sys.argv.index('--') + 1]
D = bpy.data
scene = D.scenes['Lab Draft S483']  # (the file has other scenes, and may be saved with one of those open)
bpy.context.window.scene = scene
UNIT = 0.001
# The owner scales the whole ship in the file as he sees fit (S542). The places this script names (its middle, its floors' levels, the
# ladder, the steps) are written as they were at first; fit() takes them to where they are now, found from the lower deck, which was
# FIRST then. GROWN is how much bigger the ship is now.
FIRST = (Vector((-7748, -23645, 42084)), Vector((5101, -18461, 42200)))


def deck_now():
    o = D.objects['Lower deck structural slab']
    spots = [o.matrix_world @ Vector(c) for c in o.bound_box]
    return Vector([min(p[k] for p in spots) for k in range(3)]), Vector([max(p[k] for p in spots) for k in range(3)])


LOW, HIGH = deck_now()
GROWN = (HIGH.x - LOW.x) / (FIRST[1].x - FIRST[0].x)


def fit(v):
    return LOW + (Vector(v) - FIRST[0]) * GROWN


def fit_z(z):
    return fit((0, 0, z)).z


MIDDLE = fit((-1700, -21000, 43500))
# The ship, its floors and the land on its projector are drawn so that the player, 1.65 tall in the game, is as big against them as the
# figure of him the owner sizes in the file (S541): REFERENCE, the game's own kid, kept out of what is exported. The planet keeps UNIT.
REFERENCE = 'Scale reference | player at game size'


def kid_height():
    spots = [o.matrix_world @ Vector(c) for o in D.collections[REFERENCE].all_objects if o.type == 'MESH' for c in o.bound_box]
    return max(p.z for p in spots) - min(p.z for p in spots)


bpy.context.view_layer.update()
# Without his figure in the file (the owner's untitled.blend as saved), the ship is drawn as big as the game draws it now: GAME_BIG, the
# pack's 'big' (src/modes/orbit/tuning.js BIG), game metres to the file's first units.
GAME_BIG = 1.65 / 1.175 * (19984 / 12849)
KID = kid_height() if REFERENCE in D.collections else 1.65 / (UNIT * GAME_BIG / GROWN)
BIG = 1.65 / (KID * UNIT)
# The floor map's numbers below are in units of a file where he is 1175 tall; FEW of them make one here (1 when he is).
FEW = KID / 1175
SHIP = UNIT * BIG
print(f'the player is {KID:.0f} tall in the file: the ship is drawn {BIG:.3f} times its size')
SLICES, BELT, LIMIT = 24, math.sin(math.radians(42)), 65000
CLOUD_KEEP = 0.3  # (how much of a cloud's detail stays)
# The projector's own parts: its two nubs. The blue grid the game draws itself, at any size, from the floor's numbers and the names of
# its squares.
MOVING = {'Projector | nub left': 'nub-left', 'Projector | nub right': 'nub-right'}
SHUTTLE = '04  Tilt-jet shuttle — hangar approach.001'  # (the small ship parked on the helipad: a part of its own, it flies off, S580)
FLOOR, MOST = 'Projector | floor', (20, 12)  # (the most squares across and deep)
PICTURE = 'Projection | whole cut (for the game)'  # (what is projected: cut-farm.py makes it; it has a file of its own)
METAL = 0.35  # (how much darker bare metal is drawn: the game has no reflections)
SOFT = 0.75  # (the engines' glow: the game adds light straight on the screen's colours, which is harsher than Blender's way)
OPEN, SHUT = 250, 1


def srgb(c):
    c = max(0.0, min(1.0, c))
    return round(255 * (12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055))


def game(v):
    return (v[0], v[2], v[1])


class Part:
    def __init__(self, name, kind, normals, faces):
        self.name, self.kind, self.normals, self.faces = name, kind, normals, faces
        self.seen, self.rows, self.corners, self.paint = {}, [], [], []

    def corner(self, at, normal, colour):
        key = (round(at[0], 3), round(at[1], 3), round(at[2], 3), normal, None if self.faces else colour)
        if key not in self.seen:
            self.seen[key] = len(self.rows)
            self.rows.append((at, normal, colour))
        if self.faces and len(self.corners) % 3 == 0:
            self.paint.append(colour)
        self.corners.append(self.seen[key])


class Pack:
    def __init__(self):
        self.parts, self.extra = {}, {}

    def part(self, name, kind, normals=False, faces=False):
        n = 0
        while True:
            p = self.parts.setdefault((name, kind, n), Part(name, kind, normals, faces))
            if len(p.rows) < LIMIT:
                return p
            n += 1

    def write(self, file):
        head, body = [], b''
        for p in self.parts.values():
            if not p.corners:
                continue
            lo = [min(r[0][k] for r in p.rows) for k in range(3)]
            hi = [max(r[0][k] for r in p.rows) for k in range(3)]
            mid, scale = [(a + b) / 2 for a, b in zip(lo, hi)], max(b - a for a, b in zip(lo, hi)) / 2 / 32767
            head.append({'name': p.name, 'kind': p.kind, 'middle': [round(m, 5) for m in mid], 'scale': scale, 'verts': len(p.rows),
                         'corners': len(p.corners), 'normals': p.normals, 'faces': p.faces, 'at': len(body)})
            body += array('h', [q for at, _, _ in p.rows for q in (*(max(-32767, min(32767, round((at[k] - mid[k]) / scale)))
                                                                     for k in range(3)), 0)]).tobytes()
            if p.normals:
                body += array('b', [q for _, n, _ in p.rows for q in (*n, 0)]).tobytes()
            body += bytes(q for c in (p.paint if p.faces else [r[2] for r in p.rows]) for q in c)
            corners = array('H', p.corners).tobytes()
            body += corners + b'\0' * (-len(corners) % 4)
        text = json.dumps({**self.extra, 'parts': head}, separators=(',', ':')).encode()
        text += b' ' * (-len(text) % 4)
        open(os.path.join(OUT, file), 'wb').write(b'PAK1' + struct.pack('<i', len(text)) + text + body)
        print(file, len(text) + len(body) + 8, 'bytes,', sum(h['corners'] for h in head) // 3, 'triangles,', len(head), 'parts')


# What a material is in the game: its kind, its colour, and the name of the colours painted on the mesh when it uses those.
def look(m):
    node = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if m and m.node_tree else None
    if not node:
        c = m.diffuse_color if m else (0.5, 0.5, 0.5, 1)
        return 'lit', tuple(srgb(c[k]) for k in range(3)) + (255,), None
    get = lambda name: node.inputs[name].default_value
    base, shine, power, alpha = get('Base Color'), get('Emission'), get('Emission Strength'), get('Alpha')
    glows = power > 0.5 and max(shine[:3]) > 0.001
    if glows:
        rgb = [shine[k] * power + base[k] * 0.2 for k in range(3)]
    else:
        rgb = [base[k] * (1 - METAL * get('Metallic')) for k in range(3)]
    painted = next((n.layer_name for n in m.node_tree.nodes if n.type == 'VERTEX_COLOR'), None) if node.inputs['Base Color'].is_linked else None
    kind = 'glass' if alpha < 0.99 else 'glow' if glows else 'lit'
    return kind, tuple(srgb(c) for c in rgb) + (round(alpha * 255),), painted


def add_mesh(pack, obj, name_of, to, deps):
    shown = obj.evaluated_get(deps)
    mesh = shown.to_mesh()
    mesh.calc_normals_split()
    mesh.calc_loop_triangles()
    turn, looks = to.to_3x3().inverted().transposed(), [look(m) for m in mesh.materials] or [look(None)]
    flip = to.to_3x3().determinant() < 0
    for t in mesh.loop_triangles:
        kind, flat, painted = looks[min(t.material_index, len(looks) - 1)]
        layer = mesh.color_attributes.get(painted) if painted else None
        part = pack.part(name_of, kind, True)
        for loop in (reversed(t.loops) if flip else t.loops):
            at = to @ mesh.vertices[mesh.loops[loop].vertex_index].co
            n = (turn @ mesh.loops[loop].normal).normalized()
            c = flat
            if layer:
                c = tuple(srgb(q) for q in layer.data[loop if layer.domain == 'CORNER' else mesh.loops[loop].vertex_index].color[:3]) + (255,)
            part.corner(game(at), tuple(round(127 * q) for q in game(n)), c)
    shown.to_mesh_clear()


# What is aboard: not the owner's spare things set out beside or under the ship to size it by (a landing pad, bikes and buggies, S542).
def aboard(o):
    if o.name.startswith(('Projector', 'Projection')):
        return True
    mid = o.matrix_world @ (sum((Vector(c) for c in o.bound_box), Vector()) / 8)
    lo, hi = fit((-10000, -30000, 40000)), fit((8500, -17000, 56000))  # (round the ship as first made; its grid reaches out front)
    return all(lo[k] < mid[k] < hi[k] for k in range(3))


# The owner's spare hover bike and buggy in the right lower room, set there to size them by (S610): left out, the game's own drivable
# ones are the only ones.
SPARE = ('02  Roaster bike.001', '03  Hover UTV.001')


def spare():
    return {o for name in SPARE if name in D.collections for o in D.collections[name].all_objects}


def export_ship():
    pack, out = Pack(), Matrix.Scale(SHIP, 4) @ Matrix.Translation(-MIDDLE)
    pack.extra['big'] = round(BIG * GROWN, 4)  # (game metres to the file's first ones: src/modes/orbit/tuning.js BIG)
    scene.frame_set(SHUT)
    shut = {o: D.objects[o].matrix_world.translation.copy() for o in MOVING}
    scene.frame_set(OPEN)
    deps = bpy.context.evaluated_depsgraph_get()
    pack.extra['slide'] = {part: [round(q, 4) for q in game((shut[o] - D.objects[o].matrix_world.translation) * SHIP)]
                           for o, part in MOVING.items()}
    floor = D.objects[FLOOR]
    pack.extra['edge'] = [round(q, 4) for q in game((floor.matrix_world.translation - MIDDLE) * SHIP)]  # (the middle of its back edge)
    pack.extra['grid'] = {'cell': floor['cell'] * GROWN * SHIP, 'border': floor['border'] * GROWN * SHIP, 'across': floor['across'], 'deep': floor['deep'],
                          'most': MOST}
    for name in [str(n + 1) for n in range(MOST[0])] + [chr(65 + n) for n in range(MOST[1])]:
        curve = D.curves.new('name', 'FONT')
        curve.body, curve.size, curve.align_x, curve.align_y, curve.resolution_u = name, floor['letter'] * GROWN, 'CENTER', 'CENTER', 3
        o = D.objects.new('name', curve)
        mesh, part = o.to_mesh(), pack.part(f'name-{name}', 'glass')
        mesh.calc_loop_triangles()
        for t in mesh.loop_triangles:
            for v in t.vertices:
                part.corner(game(mesh.vertices[v].co * SHIP), None, (225, 251, 255, 242))
        o.to_mesh_clear()
    world = spare() | set(D.collections['Orbit world'].all_objects) | set(D.collections['Orbit exterior'].all_objects) | (set(D.collections[REFERENCE].all_objects) if REFERENCE in D.collections else set())
    small = {o for o in D.collections[SHUTTLE].all_objects if o.visible_get() and aboard(o)} if SHUTTLE in D.collections else set()
    seen = [o for o in scene.objects if o not in world and o not in small and o.visible_get() and aboard(o)]
    pack.extra['decks'] = decks([o for o in seen if o.name not in (PICTURE, 'Projection | farm yard', FLOOR)], deps)
    if small:  # (its middle on the pad, and how big it is, in game metres)
        spots = [game(out @ o.matrix_world @ Vector(c)) for o in small if o.type == 'MESH' for c in o.bound_box]
        lo, hi = [min(p[k] for p in spots) for k in range(3)], [max(p[k] for p in spots) for k in range(3)]
        pack.extra['shuttle'] = {'middle': [round((lo[0] + hi[0]) / 2, 4), round(lo[1], 4), round((lo[2] + hi[2]) / 2, 4)],
                                 'size': [round(hi[k] - lo[k], 4) for k in range(3)]}
    pad = next((o for o in seen if o.name.startswith('Helipad landing surface')), None)
    if pad:  # (the middle of the helipad's top, where the small ship sits: in the file it hovers over it)
        spots = [game(out @ pad.matrix_world @ Vector(c)) for c in pad.bound_box]
        pack.extra['helipad'] = [round(sum(p[0] for p in spots) / 8, 4), round(max(p[1] for p in spots), 4), round(sum(p[2] for p in spots) / 8, 4)]
    for o in scene.objects:
        if o in world or not aboard(o) or o.name in (PICTURE, 'Projection | farm yard', FLOOR) or o.type not in ('MESH', 'CURVE', 'FONT') or not o.visible_get():
            continue
        if o.name == 'Engine glow':
            part, to = pack.part('engines', 'add'), out @ o.matrix_world
            paint = o.data.color_attributes['Glow'].data
            o.data.calc_loop_triangles()
            for t in o.data.loop_triangles:
                for v in t.vertices:
                    part.corner(game(to @ o.data.vertices[v].co), None, tuple(round(255 * min(1, q) ** SOFT) for q in paint[v].color[:3]) + (255,))
            continue
        add_mesh(pack, o, 'shuttle' if o in small else MOVING.get(o.name, 'ship'), out @ o.matrix_world, deps)
    pack.write('ship.bin')


# Where he can go aboard (S534): for each level a map of squares, seen from above, read from the model itself so it follows any change to
# it. A square holds how high its floor is (in millimetres over the ship's middle), or NONE, or with SOLID added to it when something
# stands there (a wall, a desk, a parked bike: anything within REACH of him, from his shins to his head; a doorway
# he fits under is open, S538).
LEVELS = {'lower': fit_z(43400), 'upper': fit_z(46300)}  # (where each is looked down at from)
FLOORS = re.compile('Inset lower deck panel|Lower deck structural slab|Dark roof of cassette|Ceiling deck|Upper inset deck panel|Helipad landing')
THROUGH = re.compile('Ladder|Model spot|floor lights|you are here|Mockup|stair|Projector|Projection|Engine glow|Shuttle lane|Coolant', re.I)
# The ladder between them: across, then how deep its foot, its rungs and where he steps off at the top are, and its bottom and top.
LADDER = {'x': 1242, 'foot': -23120, 'at': -23010, 'away': -23480, 'edge': -22860, 'off': -22350, 'low': 42362, 'high': 45278}
SQUARE, REACH, NONE, SOLID = 100 * FEW, 150 * FEW, -99999, 100000
LOWEST, HEAD = round(520 * FEW), round(1000 * FEW)  # (from his knees, over sills and stripes he steps over, to just under his head: he is 1175 tall here)
STAIR = tuple(tuple(fit((v, v, v))[k] for v, k in zip(pair, axes)) for pair, axes in
              (((-2941, 45890), (0, 2)), ((-2138, 45402), (0, 2)), ((-21331, -20788), (1, 1))))  # (from the helipad down to the bridge: across from and to, and how deep)


def tree_of(objects, deps):
    verts, faces = [], []
    for o in objects:
        shown = o.evaluated_get(deps)
        mesh, n = shown.to_mesh(), len(verts)
        verts += [o.matrix_world @ v.co for v in mesh.vertices]
        faces += [[n + i for i in p.vertices] for p in mesh.polygons]
        shown.to_mesh_clear()
    return BVHTree.FromPolygons(verts, faces)


def decks(objects, deps):
    shape = [o for o in objects if o.type == 'MESH']
    floors = tree_of([o for o in shape if FLOORS.search(o.name)], deps)
    pad = set(D.collections['01  Rooftop helipad'].all_objects)  # (its height alone stops him)
    things = tree_of([o for o in shape if o not in pad and not FLOORS.search(o.name) and not THROUGH.search(o.name)], deps)
    corner = fit((-8700, -23800, 0))
    x0, y0, cols, rows, out = corner.x, corner.y, math.ceil(139 * GROWN / FEW), math.ceil(54 * GROWN / FEW), {}
    (sx0, sz0), (sx1, sz1), (sy0, sy1) = STAIR
    for level, top in LEVELS.items():
        squares = []
        for j in range(rows):
            for i in range(cols):
                x, y = x0 + (i + 0.5) * SQUARE, y0 + (j + 0.5) * SQUARE  # (squares of the same size: finer, now the ship is bigger)
                at = floors.ray_cast(Vector((x, y, top)), Vector((0, 0, -1)), 1500 * GROWN)[0]
                z = at.z if at else None
                stair = level == 'upper' and sx0 < x < sx1 and sy0 < y < sy1  # (always free to walk)
                if stair:
                    z = sz0 + (sz1 - sz0) * (x - sx0) / (sx1 - sx0)
                if z is None:
                    squares.append(NONE)
                    continue
                stands = not stair and any(things.find_nearest(Vector((x, y, z + up)), REACH)[0] for up in range(LOWEST, HEAD + 1, round(175 * FEW)))
                squares.append(round((z - MIDDLE.z) * BIG) + (SOLID if stands else 0))
        out[level] = squares
    deep = {k: round((fit((0, LADDER[k], 0)).y - MIDDLE.y) * SHIP, 4) for k in ('foot', 'at', 'away', 'edge', 'off')}
    high = {k: (fit_z(LADDER[k]) - MIDDLE.z) * SHIP for k in ('low', 'high')}
    out['ladder'] = {'x': (fit((LADDER['x'], 0, 0)).x - MIDDLE.x) * SHIP, **deep, **high}
    roof = [D.objects['Raised crown inset'].matrix_world @ Vector(c) for c in D.objects['Raised crown inset'].bound_box]
    lo, hi = ([(f(v[k] for v in roof) - MIDDLE[k]) * SHIP for k in range(3)] for f in (min, max))
    out['roof'] = {'x0': lo[0], 'x1': hi[0], 'z0': lo[1], 'z1': hi[1], 'low': lo[2], 'high': hi[2]}
    out['ceiling'] = (fit_z(45106) - MIDDLE.z) * SHIP  # (the underside of the top deck)
    seat = [D.objects["Bridge | captain's chair"].matrix_world @ Vector(c) for c in D.objects["Bridge | captain's chair"].bound_box]
    lo, hi = ([(f(v[k] for v in seat) - MIDDLE[k]) * SHIP for k in range(3)] for f in (min, max))
    out['chair'] = {'x0': lo[0], 'x1': hi[0], 'z0': lo[1], 'z1': hi[1], 'y0': lo[2], 'y1': hi[2]}  # (where he sits to fly it: S535)
    return {'x': (x0 - MIDDLE.x) * SHIP, 'z': (y0 - MIDDLE.y) * SHIP, 'square': SQUARE * SHIP, 'cols': cols, 'none': NONE, 'solid': SOLID, **out}


# The projected land, standing on the middle of the back of the grid's squares (its own 0), its colours painted on; the mountains see-through.
def export_farm():
    scene.frame_set(OPEN)
    pack, o = Pack(), D.objects[PICTURE]
    # (it is hidden, so Blender neither places it nor plays its growing: it is taken as grown, its own size every way)
    grown = Matrix.LocRotScale(o.location, o.rotation_euler, Vector([o.scale.x] * 3))
    place = o.parent.matrix_world @ o.matrix_parent_inverse @ grown
    turn, size = place.to_3x3(), o['scale'] * GROWN
    pack.extra['middle'] = [round(q, 4) for q in game((place.translation - MIDDLE) * SHIP)]
    # (heights: the low ground's, in tenths of unit, cols to a row, step apart, from the front left; half: half its width and depth;
    # life: how much bigger life size is)
    pack.extra['ground'] = {'cols': o['cols'], 'step': o['step'] * size * SHIP, 'unit': size * SHIP / 10,
                            'heights': list(o['heights'])}
    pack.extra['life'] = round(KID / 60.8 / size, 4)  # (life size: the farm's 60.8 to him)
    pack.extra['half'] = [round(q * size * SHIP / 2, 4) for q in o['size']]
    mesh, paint = o.data, o.data.color_attributes['Col'].data
    mesh.calc_loop_triangles()
    for t in mesh.loop_triangles:
        shade = paint[t.loops[0]].color
        c = tuple(srgb(q) for q in shade[:3]) + (round(255 * shade[3]),)
        part = pack.part('farm', 'lit' if c[3] == 255 else 'glass', faces=True)
        for v in t.vertices:
            part.corner(game(turn @ mesh.vertices[v].co * SHIP), None, c)
    pack.write('farm.bin')


# Which slice of the planet a spot is in (None: out of the belt). at: from the planet's middle, its pole Blender's y.
def slice_of(at):
    if abs(at.y) > at.length * BELT:
        return None
    return int((math.atan2(at.z, at.x) / (2 * math.pi) % 1) * SLICES) % SLICES


# A soft beam of white light standing on the planet, fading out upward, as rings of fading light.
def beam(pack, name, foot, up):
    side = up.orthogonal().normalized()
    across, part = up.cross(side), pack.part(f'beam-{name}', 'add')
    ring = lambda h, r, s: foot + up * h + (side * math.cos(s * math.pi / 8) + across * math.sin(s * math.pi / 8)) * r
    for width, light in ((0.45, 0.30), (1.0, 0.16)):
        rows = [(h, width * (1 + h / 30), light * (1 - h / 17) ** 1.6) for h in (0, 2, 4, 6.5, 9, 12, 14.5, 17)]
        for (h0, r0, l0), (h1, r1, l1) in zip(rows, rows[1:]):
            for s in range(16):
                quad = [(h0, r0, l0, s), (h0, r0, l0, s + 1), (h1, r1, l1, s + 1), (h1, r1, l1, s)]
                for k in (0, 1, 2, 0, 2, 3):
                    h, r, l, q = quad[k]
                    part.corner(game(ring(h, r, q % 16)), None, (round(255 * l),) * 3 + (255,))


def export_planet():
    scene.frame_set(1)
    pack, pivot = Pack(), D.objects['Orbit | planet turns']
    middle = pivot.matrix_world.translation.copy()
    out = Matrix.Scale(UNIT, 4) @ Matrix.Translation(-middle)
    deps = bpy.context.evaluated_depsgraph_get()
    pack.extra.update(middle=[round(q, 4) for q in game((middle - MIDDLE) * UNIT)], radius=450,
                      sites={n: None for n in ('Farmstead', 'Pine Ridge', 'Coastal Relay')})
    for o in [o for o in pivot.children if o.type == 'MESH']:
        to, mesh = out @ o.matrix_world, o.data
        mesh.calc_loop_triangles()
        paint = mesh.color_attributes[0].data
        for t in mesh.loop_triangles:
            spots = [to @ mesh.vertices[v].co for v in t.vertices]
            n = slice_of(sum(spots, Vector()) / 3)
            if n is None:
                continue
            c = tuple(srgb(q) for q in paint[t.loops[0]].color[:3]) + (255,)
            part = pack.part(f'land-{n}', 'lit', faces=True)
            for at in spots:
                part.corner(game(at), None, c)
    shapes = {}
    for o in [o for o in D.collections['Orbit world'].objects if o.name.startswith(('Cloud ', 'Orbit | Clouds'))]:
        to = out @ o.matrix_world
        if o.data.name not in shapes:
            copy = D.objects.new('thin', o.data)
            scene.collection.objects.link(copy)
            less = copy.modifiers.new('less', 'DECIMATE')
            less.ratio = CLOUD_KEEP
            bpy.context.view_layer.update()
            shapes[o.data.name] = D.meshes.new_from_object(copy.evaluated_get(bpy.context.evaluated_depsgraph_get()))
            D.objects.remove(copy)
        mesh = shapes[o.data.name]
        mesh.calc_loop_triangles()
        spots = [to @ v.co for v in mesh.vertices]
        flip = to.to_3x3().determinant() < 0
        for t in mesh.loop_triangles:
            n = slice_of(spots[t.vertices[0]])
            if n is None:
                continue
            part = pack.part(f'cloud-{n}', 'lit', faces=True)
            for v in (reversed(t.vertices) if flip else t.vertices):
                part.corner(game(spots[v]), None, (238, 244, 249, 255))
    for name in pack.extra['sites']:
        foot = out @ D.objects[f'Beam base | {name}'].matrix_world.translation
        pack.extra['sites'][name] = [round(q, 4) for q in game(foot)]
        beam(pack, name, foot, foot.normalized())
    pack.write('planet.bin')


export_ship()
export_farm()
export_planet()
