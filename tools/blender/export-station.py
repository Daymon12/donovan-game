# Exports the new station for src/modes/station: what is shown in the owner's file, scene Orbital Ship, in metres, and its floors.
# Run it in the open Blender (it changes and saves nothing there): exec(compile(open(FILE).read(), FILE, 'exec'), {'__file__': FILE}), or in
# the background on a copy: blender -b copy.blend -P tools/blender/export-station.py (with build-orb-holder.py before it, till the holder is in
# the owner's file). It writes assets/station/station.bin for
# src/kit/packed.js: the parts hull, projection (the helipad of light on top), projection-board-<n> (the
# top boards, n as in the header's boards), projection-lower (the garage's), shuttle, orb
# (in the garage's stand) and engine; and for each pair of top boards
# (left, right) the middle of the thick line between them, line-<side>, and the floor that is there when it opens, gap-<side>. Game x, y, z are Blender x, z, y
# less MIDDLE. The header's floors: squares seen from above, for each deck its heights in centimetres (+SOLID where something stands in the
# way, NONE where there is no floor), as runs [value, how many, ...]; boards: each top board's square; pads: the beam pads' middles;
# start: where he stands at first; screens: each big screen's middle, its way right and up, and its size; orb: its place on each deck; ship:
# how far the small ship moves from the top helipad to the lower one (down), and the floor it is and has under it on the top one, as floors;
# roof: the small ship's screen, as screens; shield: for each half (left, right) the place of its inner edge shut and open, and how far it is
# tipped open. The halves are parts of their own, shield-<side>, each from its inner edge, shut;
# hinges: for the small ship's ramp and canopy (parts hinge-<name>, open, each from its hinge) where the hinge is and how far it turns to shut.
import bpy, bmesh, math, os, sys
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import pack

OUT = os.path.join(HERE, '..', '..', 'assets', 'station', 'station.bin')
MIDDLE = Vector((11, 0.5, 25))
SQUARE, NONE, SOLID = 0.2, -99999, 100000
DECKS = {'upper': 38.59, 'lower': 11.76}  # (how high the two decks' tops are in the file)
AREA = (-23.4, 45.4, -27.4, 28.4)  # (from x, to x, from y, to y)
UP, DOWN = 0.45, 1.1  # (how far over and under a deck its own floors are: a pad, and the boards down the stairs)
GAP, STEP = 3, 45  # (squares, centimetres)
LIGHT = ('Projector beam', 'Laser')  # (light is no wall)
START = (-2.75, 0.5, 38.59)  # (at the capsule stand, before the big screen)
LINE = {'x': 3.0, 'half': 0.22, 'open': 9.8955, 'left': 17.5353, 'right': -16.5353}  # (the line between two boards, and half its length, inside the borders)
BOARDS = {'left': 'left board', 'right': 'right board'}
HOLDER, SEAT = 'Orb holder | top deck', 0.785  # (how high over its foot the holder holds the orb's middle)
ORB = 'Orb | bottom deck'
SCREENS = {'boards': 'Screen | boards, top deck', 'garage': 'Screen | garage, bottom deck'}
ROOF, SHIELD = 'Landed shuttle | Roof screen', 'Landed shuttle | Roof shield '
HINGES, SHUT = {'ramp': 'Cargo ramp | rotate Y', 'canopy': 'Cockpit canopy | rotate Y'}, 56  # (as export-shuttle.py: the frame they are shut at)
PADS = {'upper': (-9.44, 0.5, 38.8), 'lower': (-0.15, 0.5, 11.9)}


def place_of(at):
    return [round(c, 3) for c in pack.game(Vector(at) - MIDDLE)]


def part_of(obj):
    name = obj.users_collection[0].name
    if obj.name == ORB:
        return 'orb'
    if obj.name.startswith('Projection | lower'):
        return 'projection-lower'
    return 'engine' if name.startswith('Engine |') else 'shuttle' if name.startswith('Tilt-jet') else \
        'projection' if name.startswith('Preview |') else 'hull'


# The floors of light are made of an emission and a see-through shader, which pack.look does not read.
def look(m, plain=pack.look):
    nodes = m.node_tree.nodes if m and m.node_tree else []
    if any(n.type == 'BSDF_PRINCIPLED' for n in nodes):
        return plain(m)
    shine, mix = (next((n for n in nodes if n.type == kind), None) for kind in ('EMISSION', 'MIX_SHADER'))
    if not shine or not mix:
        return plain(m)
    return 'glass', tuple(pack.srgb(c) for c in shine.inputs[0].default_value[:3]) + (round(mix.inputs[0].default_value * 255),), None


def shape(objs, deps, keep):
    verts, tris = [], []
    for o in objs:
        shown = o.evaluated_get(deps)
        mesh, first = shown.to_mesh(), len(verts)
        mesh.calc_loop_triangles()
        verts += [o.matrix_world @ v.co for v in mesh.vertices]
        names = [m.name if m else '' for m in mesh.materials] or ['']
        tris += [[first + v for v in t.vertices] for t in mesh.loop_triangles if keep(names[min(t.material_index, len(names) - 1)])]
        shown.to_mesh_clear()
    return BVHTree.FromPolygons(verts, tris)


def runs(values):
    out = []
    for v in values:
        if out and out[-2] == v:
            out[-1] += 1
        else:
            out += [v, 1]
    return out


def floor_at(tree, x, y, deck):
    z = deck + 1.25
    while True:
        hit, normal, _, _ = tree.ray_cast(Vector((x, y, z)), Vector((0, 0, -1)), z - deck + DOWN)
        if not hit:
            return None
        if hit.z <= deck + UP and abs(normal.z) > 0.5:
            return hit.z
        z = hit.z - 0.002


# A gap too narrow to matter under a foot (GAP squares, the slit between a stair and its board) is floor, where both its sides are a step
# apart at most.
def bridge(values, cols, rows):
    was = list(values)
    level = lambda v: v - SOLID if v > SOLID / 2 else v
    for n, v in enumerate(was):
        if v != NONE:
            continue
        i, j = n % cols, n // cols
        for di, dj in ((1, 0), (0, 1)):
            sides = []
            for way in (-1, 1):
                spots = [(i + di * way * k, j + dj * way * k) for k in range(1, GAP + 1)]
                sides.append(next(((k, level(was[b * cols + a])) for k, (a, b) in enumerate(spots, 1)
                                   if 0 <= a < cols and 0 <= b < rows and was[b * cols + a] != NONE), None))
            if all(sides) and sides[0][0] + sides[1][0] <= GAP + 1 and abs(sides[0][1] - sides[1][1]) <= STEP:
                values[n] = min(sides[0][1], sides[1][1])
    return values


def floors(objs, deps, decks=DECKS):
    solid = shape(objs, deps, lambda name: not any(w in name for w in LIGHT))
    x0, x1, y0, y1 = AREA
    cols, rows, maps = round((x1 - x0) / SQUARE), round((y1 - y0) / SQUARE), {}
    for name, deck in decks.items():
        values = []
        for j in range(rows):
            for i in range(cols):
                x, y = x0 + (i + 0.5) * SQUARE, y0 + (j + 0.5) * SQUARE
                z = floor_at(solid, x, y, deck)
                if z is None:
                    values.append(NONE)
                    continue
                stands = any(solid.find_nearest(Vector((x, y, z + h)), 0.2)[0] for h in (0.65, 1.1, 1.5))
                values.append(round((z - MIDDLE.z) * 100) + (SOLID if stands else 0))
        maps[name] = runs(bridge(values, cols, rows))
    return {'x': round(x0 - MIDDLE.x, 3), 'z': round(y0 - MIDDLE.y, 3), 'square': SQUARE, 'cols': cols, 'rows': rows,
            'none': NONE, 'solid': SOLID, **maps}


def box_of(name):
    obj = bpy.data.objects[name]
    at = [obj.matrix_world @ v.co for v in obj.data.vertices]
    return [Vector(f(v[k] for v in at) for k in range(3)) for f in (min, max)]


# The small ship stands on the top helipad in the file. down: from there to the lower helipad, in whole squares; floor: the squares it changes.
def ship(objs, deps, maps):
    (a, b), (c, d) = box_of('Projection | helipad zone'), box_of('Projection | lower helipad zone')
    way = (c + d - a - b) / 2
    whole = [round(way.x / SQUARE), round(way.y / SQUARE)]
    full = floors(objs, deps, {'upper': DECKS['upper']})
    spread = lambda r: [v for k in range(0, len(r), 2) for v in [r[k]] * r[k + 1]]
    was, now, cols = spread(maps['upper']), spread(full['upper']), maps['cols']
    cells = [n for n in range(len(was)) if abs(was[n] - now[n]) > 1]
    i0, i1 = min(n % cols for n in cells), max(n % cols for n in cells)
    j0, j1 = min(n // cols for n in cells), max(n // cols for n in cells)
    values = [now[j * cols + i] if abs(now[j * cols + i] - was[j * cols + i]) > 1 else NONE for j in range(j0, j1 + 1) for i in range(i0, i1 + 1)]
    return {'down': whole + [round((d.z - b.z) * 100)], 'i': i0, 'j': j0, 'cols': i1 - i0 + 1, 'rows': j1 - j0 + 1, 'floor': runs(values)}


def screen(name):
    low, high = box_of(name)
    up = Vector((low.x - high.x, 0, high.z - low.z))  # (it leans back, to -x)
    return {'at': place_of((low + high) / 2), 'right': [0, 0, 1], 'up': [round(c, 4) for c in pack.game(up.normalized())],
            'wide': round(high.y - low.y, 3), 'high': round(up.length, 3)}


# A board without its line, and the line by itself (as it is, and as floor).
def cut(obj, middle, deps):
    def cutter(keep_piece, floor):
        bm = bmesh.new()
        bm.from_mesh(obj.evaluated_get(deps).data)
        bm.transform(obj.matrix_world)
        x, half, wide = LINE['x'], LINE['half'], LINE['open']
        for co, no in (((x - half, 0, 0), (1, 0, 0)), ((x + half, 0, 0), (1, 0, 0)), ((0, middle - wide, 0), (0, 1, 0)), ((0, middle + wide, 0), (0, 1, 0))):
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no)
        names = [m.name for m in obj.data.materials]
        ground = next(i for i, n in enumerate(names) if 'floor' in n.lower())
        out = []
        for f in bm.faces:
            c = f.calc_center_median()
            inside = abs(c.x - x) < half and abs(c.y - middle) < wide and f.material_index != ground
            if inside != keep_piece:
                out.append(f)
            elif floor:
                f.material_index = ground
        bmesh.ops.delete(bm, geom=out, context='FACES')
        mesh = bpy.data.meshes.new('export piece')
        for m in obj.data.materials:
            mesh.materials.append(m)
        bm.to_mesh(mesh)
        bm.free()
        return bpy.data.objects.new('export piece', mesh)
    return cutter(False, False), cutter(True, False), cutter(True, True)


def boards(objs):
    out = []
    for o in objs:
        side = next((s for s, name in BOARDS.items() if o.name.startswith('Projection | ' + name)), None)
        if side:
            at = [o.matrix_world @ v.co for v in o.data.vertices]
            low, high = ([f(getattr(v, k) for v in at) for k in 'xy'] for f in (min, max))
            out.append({'side': side, 'x': [round(v - MIDDLE.x, 3) for v in (low[0], high[0])], 'z': [round(v - MIDDLE.y, 3) for v in (low[1], high[1])]})
    return sorted(out, key=lambda b: (b['side'], b['x'][0]))


# Which of the header's boards this one is.
def number_of(obj, all):
    at = obj.matrix_world @ (sum((Vector(c) for c in obj.bound_box), Vector()) / 8) - MIDDLE
    return next(n for n, b in enumerate(all) if b['x'][0] < at.x < b['x'][1] and b['z'][0] < at.y < b['z'][1])


def shield(side):
    shut, out = (bpy.data.objects[SHIELD + side + ' | ' + how] for how in ('closed', 'open'))
    return {'shut': place_of(shut.matrix_world.translation), 'open': place_of(out.matrix_world.translation),
            'tip': round(-out.matrix_world.to_euler().x, 4)}  # (the other way round: game z is Blender y)


def hinge_of(obj):
    while obj:
        for name, mark in HINGES.items():
            if obj.type == 'EMPTY' and mark in obj.name:
                return name, obj
        obj = obj.parent
    return None, None


# How far it turns, about the game's z, from open (as it stands here) to shut: read from the owner's own shuttle, which opens and shuts.
def hinge(name, landed):
    own = next(o for o in bpy.data.objects if o.type == 'EMPTY' and o.name == HINGES[name])
    curve = next(c for c in own.animation_data.action.fcurves if c.data_path == 'rotation_euler' and c.array_index == 1)
    shut = landed.matrix_world @ Matrix.Rotation(curve.evaluate(SHUT) - landed.matrix_local.to_euler().y, 4, 'Y')
    turn = (shut @ landed.matrix_world.inverted()).to_3x3()
    return {'at': place_of(landed.matrix_world.translation), 'shut': round(-math.atan2(turn[0][2], turn[0][0]), 4)}


def roof():
    low, high = box_of(ROOF)
    return {'at': place_of((low + high) / 2), 'right': [1, 0, 0], 'up': [0, 0, 1], 'wide': round(high.x - low.x, 3), 'high': round(high.y - low.y, 3)}


def export():
    pack.look = look
    deps = bpy.context.evaluated_depsgraph_get()
    objs = [o for o in bpy.context.visible_objects if o.type == 'MESH']
    out = pack.Pack()
    to, tops = Matrix.Translation(-MIDDLE), boards(objs)
    hinges = {}
    for side in ('left', 'right'):
        half = bpy.data.objects[SHIELD + side + ' | closed']
        pack.add_mesh(out, half, 'shield-' + side, Matrix.Translation(-half.matrix_world.translation) @ half.matrix_world, deps)
    for o in objs:
        if o.name.startswith(SHIELD):
            continue
        name, at = hinge_of(o)
        if name:
            hinges[name] = at
            pack.add_mesh(out, o, 'hinge-' + name, Matrix.Translation(-at.matrix_world.translation) @ o.matrix_world, deps)
            continue
        side = next((s for s, name in BOARDS.items() if o.name.startswith('Projection | ' + name)), None)
        if not side:
            pack.add_mesh(out, o, part_of(o), to @ o.matrix_world, deps)
            continue
        for piece, name in zip(cut(o, LINE[side], deps), ('projection-board-%d' % number_of(o, tops), 'line-' + side, 'gap-' + side)):
            pack.add_mesh(out, piece, name, to, deps)
            bpy.data.meshes.remove(piece.data)  # (and the piece with it)
    walked = [o for o in objs if part_of(o) not in ('engine', 'orb')]
    maps = floors([o for o in walked if part_of(o) != 'shuttle'], deps)
    low, high = box_of(ORB)
    held = bpy.data.objects[HOLDER].matrix_world.translation + Vector((0, 0, SEAT))
    out.extra = {'floors': maps, 'ship': ship(walked, deps, maps), 'screens': {k: screen(v) for k, v in SCREENS.items()},
                 'orb': {'lower': place_of((low + high) / 2), 'upper': place_of(held)},
                 'pads': {k: place_of(v) for k, v in PADS.items()}, 'start': place_of(START),
                 'boards': tops, 'roof': roof(), 'shield': {side: shield(side) for side in ('left', 'right')},
                 'hinges': {name: hinge(name, at) for name, at in hinges.items()}}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    out.write(OUT)


export()
