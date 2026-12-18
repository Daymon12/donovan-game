# The owner's three scale scenes (S611), 1 Blender unit = 1 m, the person 1.65 m tall, as the game draws them:
#   'Assets | game size': him and every asset of the game in labelled rows. Every new model is made in this one.
#   'World | game size': the planet he flies round: land, sea, clouds, air, stars, and the beams on it.
#   'Farm | game size': chicken planet's farm: its land, stream, forest, rocks, fences and crops, with the buildings and vehicles on it.
# Run it inside Blender with the owner's untitled.blend open (back it up first):
#   import runpy; runpy.run_path(r'<game folder>/tools/blender/build-scale-scene.py')
# The big ship is there in its real parts, copied once out of 'Lab Draft S483' with the deck before it (the projector's board) and all
# aboard but the spare UTV and hover bike; the owner's real UTV, hover bike and small ship stand there too. A real thing is all under its
# handle, '<name> | game size' (not marked): a rebuild only sets it in its row, and never makes it again or sizes it. Where there is no
# real one a stand-in is made: an instance of the owner's collection, or the file the game loads (assets/), as the person is. What the
# game draws by code is read from blender/scale-things.glb and scale-rooms.glb, which scale-things.js saves out of the running game with
# every size in scale-things.json. The planet and the farm's land are the owner's own meshes, made smaller by what holds them. Nothing in
# the other scenes is changed, nothing is saved, and a rebuild takes away only what this script made (marked MARK), never a model made
# here since; but what it made gets the game's size again, so read what the owner has resized first. It prints each size here against
# the game's, in metres.
import bpy, json, math, os, re, struct, sys
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '..', '..'))
SCENE, WORLD, FARM, MARK, BESIDE = 'Assets | game size', 'World | game size', 'Farm | game size', 'scale_scene', 'beside'
D = bpy.data
QUARTER = math.pi / 2


def number(file, pattern):  # (a size as the game's code has it, so this scene follows it)
    return float(re.search(pattern, open(os.path.join(GAME, *file.split('/')), encoding='utf-8').read()).group(1))


TALL = 1.65
UNITS = number('src/kit/person.js', r'HEIGHT = ([\d.]+)') / TALL  # (game units in a metre)
KID = TALL / number('src/kit/explorer.js', r'height: ([\d.]+)')  # (metres in a unit of the person's and the bike's files)
UTV = number('src/kit/jeep.js', r'BESIDE = ([\d.]+)') * TALL / number('src/kit/jeep.js', r'LONG = ([\d.]+)')
SMALL = number('src/kit/ship/blue-ship.js', r'METRE = \(HEIGHT / 1\.65\) \* ([\d.]+)')


def clear():
    for o in [o for o in D.objects if o.get(MARK)]:
        D.objects.remove(o)
    for c in [c for c in D.collections if c.get(MARK)]:
        D.collections.remove(c)
    for kind in (D.meshes, D.curves, D.armatures, D.lights, D.cameras, D.worlds, D.materials, D.images):
        for x in [x for x in kind if x.get(MARK) and not x.users]:
            kind.remove(x)


def mark(x):
    x[MARK] = True
    return x


def group(name, parent):
    c = mark(D.collections.new(name))
    parent.children.link(c)
    return c


def put(name, data, into):
    o = mark(D.objects.new(name, data))
    into.objects.link(o)
    return o


# Reads a .glb into `into`: its topmost objects. What it brings (meshes, materials, pictures) is marked too.
def read(path, into):
    kinds = (D.objects, D.meshes, D.materials, D.images, D.armatures, D.actions, D.collections)
    before = [set(k) for k in kinds]
    bpy.ops.import_scene.gltf(filepath=path)
    new = [[x for x in k if x not in old] for k, old in zip(kinds, before)]
    for x in (x for some in new for x in some):
        mark(x)
    for o in new[0]:
        for c in list(o.users_collection):
            c.objects.unlink(o)
        into.objects.link(o)
    return [o for o in new[0] if not o.parent], new[0], new[5]


# Every corner of what is seen under `holder` (a collection instance, or what is parented to it), as it is drawn now.
def corners(holder, beside=True):
    out, deps = [], bpy.context.evaluated_depsgraph_get()
    family = {holder, *holder.children_recursive}
    for i in deps.object_instances:
        o, whose = i.object, (i.parent.original if i.is_instance else i.object.original)
        if whose not in family or o.type not in ('MESH', 'CURVE') or (o.original.get(BESIDE) and not beside):
            continue
        at, mesh = i.matrix_world.copy(), o.to_mesh()
        if mesh:
            out += [at @ v.co for v in mesh.vertices]
            o.to_mesh_clear()
    return out


def box(points):
    return Vector([min(p[k] for p in points) for k in range(3)]), Vector([max(p[k] for p in points) for k in range(3)])


def holder(name, into, matrix, parts=(), instance=None):
    h = put(name, None, into)
    h.empty_display_size = 0.3
    if instance:
        h.instance_type, h.instance_collection = 'COLLECTION', instance
    h.matrix_world = matrix
    for p in parts:
        p.parent, p.matrix_parent_inverse = h, Matrix()
    return h


# The big ship in its real parts under its handle, by export-orbit.py's own rules of what belongs to it, its scale and its middle: copies,
# each with a mesh of its own and the owner's materials, as they stand with the projector open. The deck and the nubs it slides out on
# are BESIDE the ship: not in its size, as the game measures it. The small ship on its pad is left out: it stands here by itself.
def real_ship(scene):
    source = open(os.path.join(HERE, 'export-orbit.py'), encoding='utf-8').read()
    rules, kept = {'__name__': 'rules'}, sys.argv
    sys.argv = ['', '--', '']
    try:
        exec(source[:source.index('def export_ship')], rules)
    finally:
        sys.argv = kept
    lab, beside = rules['scene'], {*rules['MOVING'], rules['FLOOR']}
    names = ['Orbit world', 'Orbit exterior', rules['SHUTTLE'], rules['REFERENCE']]
    away = rules['spare']() | {o for n in names if n in D.collections for o in D.collections[n].all_objects}
    view, was = lab.view_layers[0], lab.frame_current
    lab.frame_set(rules['OPEN'])
    mine = [o for o in lab.objects if o not in away and o.type in ('MESH', 'CURVE', 'FONT') and not o.name.startswith('Projection')
            and (o.visible_get(view_layer=view) or o.name == 'Engine glow') and rules['aboard'](o)]  # (the glow: often switched off to work)
    cutters = {m.object for o in mine for m in o.modifiers if getattr(m, 'object', None)} - set(mine)  # (what cuts a hole in a part)
    into = D.collections.new('Assets | big ship')
    handle = D.objects.new('big-ship | game size', None)
    into.objects.link(handle)
    to, copies = Matrix.Translation(-rules['MIDDLE']), {}
    for o in [*mine, *cutters]:
        part = copies[o] = o.copy()
        part.data = o.data.copy()
        part.animation_data_clear()
        part.parent, part.matrix_parent_inverse = handle, Matrix()
        part.matrix_basis = to @ o.matrix_world
        part.hide_viewport = part.hide_render = o in cutters
        if o.name in beside:
            part[BESIDE] = True
        into.objects.link(part)
    for part in copies.values():
        for m in part.modifiers:
            if getattr(m, 'object', None):
                m.object = copies[m.object]
    lab.frame_set(was)
    scene.collection.children.link(into)
    handle.matrix_world = Matrix.Rotation(-QUARTER, 4, 'Z') @ Matrix.Scale(rules['SHIP'], 4)  # (its nose is +X in its scene)
    return handle


def paint(name, colour):
    m = mark(D.materials.new(name))
    m.use_nodes = True
    node = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    node.inputs['Base Color'].default_value = m.diffuse_color = (*colour, 1)
    node.inputs['Roughness'].default_value = 0.9
    return m


def label(text, at, size, into, colour, align='CENTER'):
    curve = mark(D.curves.new(f'label {text}', 'FONT'))
    curve.body, curve.size, curve.align_x, curve.align_y = text, size, align, 'TOP'
    curve.materials.append(colour)
    o = put(f'label | {text}', curve, into)
    o.location = at
    return o


def set_the_light(scene, eye_at, look_at, sky_colour=(0.75, 0.82, 0.9), sky_power=0.7):
    into = group(f'{scene.name} | light', scene.collection)
    world = scene.world = mark(D.worlds.new(f'{scene.name} | light'))
    world.use_nodes = True
    sky = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
    sky.inputs[0].default_value, sky.inputs[1].default_value = (*sky_colour, 1), sky_power
    sun = put('Scale | sun', mark(D.lights.new('Scale | sun', 'SUN')), into)
    sun.data.energy, sun.rotation_euler = 2.5, (math.radians(48), 0, math.radians(-32))
    eye = scene.camera = put('Scale | camera', mark(D.cameras.new('Scale | camera')), into)
    eye.data.lens, eye.data.clip_end, eye.location = 30, 5000, eye_at
    eye.rotation_euler = (Vector(look_at) - eye.location).to_track_quat('-Z', 'Y').to_euler()
    scene.render.resolution_x, scene.render.resolution_y = 1600, 900


def metres(name):  # (a scene of that name, in metres)
    scene = D.scenes.get(name) or D.scenes.new(name)
    scene.unit_settings.system, scene.unit_settings.scale_length, scene.unit_settings.length_unit = 'METRIC', 1.0, 'METERS'
    return scene


def build():
    window, was = bpy.context.window, bpy.context.window.scene
    clear()
    scene = metres(SCENE)
    scene.frame_start, scene.frame_end = 1, 56  # (1: the small ship's ramp down and canopy up; 56: both shut)
    real = lambda name: next((o for o in scene.objects if o.name == f'{name} | game size' and not o.get(MARK)), None)
    if not real('big-ship'):
        real_ship(scene)
    window.scene = scene
    scene.frame_set(1)
    game = json.load(open(os.path.join(GAME, 'blender', 'scale-things.json'), encoding='utf-8'))['sizes']
    turned = lambda by, size=1.0: Matrix.Rotation(by, 4, 'Z') @ Matrix.Scale(size, 4)
    rows, things = {}, {}

    def row(name):
        if name not in rows:
            rows[name] = (group(f'Scale | {name}', scene.collection), [])
        return rows[name]

    def add(where, name, matrix, parts=(), instance=None):
        into, line = row(where)
        things[name] = real(name) or holder(f'{name} | game size', into, matrix, parts, instance)
        line.append(name)

    for where in ('person', 'items', 'chickens', 'vehicles', 'zombies', 'buildings', 'ships', 'station'):
        row(where)
    for where, name, file in (('person', 'person', 'characters/cruiser-kid.glb'), ('vehicles', 'hover-bike', 'vehicles/cruiser.glb')):
        if real(name):
            add(where, name, None)
            continue
        tops, _, moves = read(os.path.join(GAME, 'assets', *file.split('/')), row(where)[0])
        add(where, name, turned(0, KID), tops)
        if moves:  # (the bike has none)
            stand(things[name], moves)
    add('vehicles', 'utv', turned(QUARTER, UTV), instance=D.collections['Roaster UTV | Vehicle'])  # (it faces -X in its scene, all here -Y)
    for file in ('scale-things.glb', 'scale-rooms.glb'):
        tops, _, _ = read(os.path.join(GAME, 'blender', file), row('items')[0])
        for top in tops:
            _, where, name = re.sub(r'\.\d+$', '', top.name).split('|')
            where, about = {'trees': 'buildings'}.get(where, where), math.pi if where in ('buildings', 'station') else 0
            add(where, name, turned(about, 1 / UNITS), [top])  # (a building's door is at its back as the game has it: turned to the front)
            for o in (top, *top.children_recursive):
                for c in list(o.users_collection):
                    c.objects.unlink(o)
                row(where)[0].objects.link(o)
    add('ships', 'small-ship', turned(QUARTER, SMALL), instance=D.collections['Tilt-Jet Shuttle | Vehicle'])
    add('ships', 'big-ship', None)
    bpy.context.view_layer.update()
    lay(rows, things)
    report = compare(scene, things, game)
    set_the_light(scene, (-2.5, -8, 6), (0, 14, 0))
    report += build_world(things) + build_farm(things, game)
    window.scene = was
    return report


# The person standing, as the game first shows him; the moves that came with him are the game's, and leave with his file.
def stand(node, moves):
    idle = next(a for a in moves if a.name.startswith('Kid_Stand'))
    for o in node.children_recursive:
        if o.animation_data:
            for track in list(o.animation_data.nla_tracks):
                o.animation_data.nla_tracks.remove(track)
            if o.type == 'ARMATURE':
                o.animation_data.action = idle
                bpy.context.scene.frame_set(1)
                held = {b.name: b.matrix_basis.copy() for b in o.pose.bones}
                o.animation_data_clear()
                for b in o.pose.bones:
                    b.matrix_basis = held[b.name]
            else:
                o.animation_data_clear()
    for o in node.children_recursive:
        if o.name.startswith(('Scanner_Blaster', 'Scanner_Pulse')):  # (his wrist gun: the game shows it only while he aims)
            o.hide_viewport = o.hide_render = True
    for a in moves:
        D.actions.remove(a)


# Stands everything on the ground in rows, small things in front, each row's things side by side round the middle, with its name in front.
def lay(rows, things):
    ink, floor = paint('Scale | letters', (0.02, 0.03, 0.05)), paint('Scale | ground', (0.5, 0.55, 0.58))
    back, wide = 0.0, 0.0
    for name, (into, line) in rows.items():
        boxes = [box(corners(things[t])) for t in line]
        if name == 'ships':  # (clear ground behind the small ship's ramp, as long as the UTV, to drive up from)
            boxes[0][1].y += 6
        deep, size = max(hi.y - lo.y for lo, hi in boxes), {'person': 0.25, 'items': 0.14, 'chickens': 0.14, 'zombies': 0.25,
                                                             'vehicles': 0.4, 'buildings': 0.5}.get(name, 1.2)
        gap = size * 4
        x = -(sum(hi.x - lo.x for lo, hi in boxes) + gap * (len(line) - 1)) / 2
        front = back + size * 3
        for t, (lo, hi) in zip(line, boxes):
            things[t].location += Vector((x - lo.x, front - lo.y, -lo.z))
            tall = f'{hi.z - lo.z:.2f} m tall'
            label(f'{t}\n{tall}', (x + (hi.x - lo.x) / 2, front - size * 0.4, 0.01), size, into, ink)
            x += hi.x - lo.x + gap
        wide, back = max(wide, x), front + deep + size * 2
    mesh = mark(D.meshes.new('Scale | ground'))
    a, b = wide + 6, back + 4
    mesh.from_pydata([(-a, -8, -0.02), (a, -8, -0.02), (a, b, -0.02), (-a, b, -0.02)], [], [(0, 1, 2, 3)])
    mesh.materials.append(floor)
    put('Scale | ground', mesh, rows['person'][0]).hide_select = True
    bpy.context.view_layer.update()


def compare(scene, things, game):
    def size(name, frame=1):
        scene.frame_set(frame)
        lo, hi = box(corners(things[name], beside=False))
        return hi.x - lo.x, hi.z - lo.z, hi.y - lo.y
    mine = {('small-ship-open' if n == 'small-ship' else n): size(n) for n in things}
    mine['small-ship-shut'] = size('small-ship', 56)
    scene.frame_set(1)
    game = {**game, 'big-ship': game['big-ship'][::-1]}  # (it lies across in the game, its nose to the side)
    bad, out = 0, []
    for name in sorted(set(mine) | {n for n in game if not n.startswith('farm-')}):
        a, b = mine.get(name), game.get(name)
        off = max(abs(p - q) for p, q in zip(a, b)) if a and b else None
        good = off is not None and all(abs(p - q) <= max(0.01, 0.005 * q) for p, q in zip(a, b))
        bad += not good
        show = lambda s: ' x '.join(f'{v:.3f}' for v in s) if s else 'missing'
        out.append(f"{'ok ' if good else 'OFF'} {name}: here {show(a)} | game {show(b)}")
    print('\n'.join(out))
    print(f'{len(out)} sizes (across x tall x deep, metres), {bad} off')
    return out



# The same thing once more, at `matrix` (where its handle would be): sharing its models, or holding his pose still (he is on bones).
def again(thing, matrix, name, into):
    copy = put(name, None, into)
    copy.empty_display_size, copy.matrix_world = 0.3, matrix
    if thing.instance_collection:
        copy.instance_type, copy.instance_collection = 'COLLECTION', thing.instance_collection
        return copy
    deps, back = bpy.context.evaluated_depsgraph_get(), thing.matrix_world.inverted()
    for o in thing.children_recursive:
        if o.type != 'MESH' or o.hide_viewport:
            continue
        data = mark(D.meshes.new_from_object(o.evaluated_get(deps))) if o.modifiers else o.data
        part = put(f'{name} | {o.name}', data, into)
        part.parent, part.matrix_parent_inverse = copy, Matrix()
        part.matrix_basis = back @ o.matrix_world
    return copy


def line(good, text):
    return f"{'ok ' if good else 'OFF'} {text}"


# The size of some parts of a pack the game loads (export-orbit.py says how it is written), in metres: [across, tall, deep].
def packed(file, named):
    data = open(os.path.join(GAME, 'assets', 'orbit', file), 'rb').read()
    size = struct.unpack('<i', data[4:8])[0]
    lo, hi = [math.inf] * 3, [-math.inf] * 3
    for p in json.loads(data[8:8 + size])['parts']:
        if p['name'].startswith(named):
            at = struct.unpack_from(f"<{p['verts'] * 4}h", data, 8 + size + p['at'])
            for k in range(3):
                lo[k] = min(lo[k], min(at[k::4]) * p['scale'] + p['middle'][k])
                hi[k] = max(hi[k], max(at[k::4]) * p['scale'] + p['middle'][k])
    return [b - a for a, b in zip(lo, hi)]


# The planet, 900 m across (a unit of the owner's file is a millimetre here, as export-orbit.py takes it: UNIT), its top at 0 with him
# standing on it. Still copies of what is seen of it, sharing the owner's meshes: it turns there.
def build_world(things):
    lab, view = D.scenes['Lab Draft S483'], D.scenes['Lab Draft S483'].view_layers[0]
    was, unit = lab.frame_current, 0.001
    lab.frame_set(1)  # (as the game's planet is taken)
    pivot = D.objects['Orbit | planet turns'].matrix_world.translation.copy()
    seen = [(o, o.matrix_world.copy()) for o in D.collections['Orbit world'].all_objects if o.type == 'MESH' and o.visible_get(view_layer=view)]
    lab.frame_set(was)
    scene = bpy.context.window.scene = metres(WORLD)
    kinds = {'Planet': 'planet', 'Cloud': 'clouds', 'Orbit | Clouds': 'clouds', 'Orbit | Atmosphere': 'air', 'Orbit | Stars': 'stars', 'Beam': 'beams'}
    groups = {kind: group(f'World | {kind}', scene.collection) for kind in dict.fromkeys(kinds.values())}
    to, made = Matrix.Scale(unit, 4) @ Matrix.Translation(-pivot), {kind: [] for kind in groups}
    for o, at in seen:
        kind = next(kind for start, kind in kinds.items() if o.name.startswith(start))
        part = put(f'World | {o.name}', o.data, groups[kind])
        part.matrix_world = to @ at
        made[kind].append(part)
    wide = lambda kind: box([o.matrix_world @ v.co for o in made[kind] for v in o.data.vertices])
    land = BVHTree.FromPolygons(*polygons(made['planet']))
    top = land.ray_cast(Vector((0, 0, 2000)), Vector((0, 0, -1)))[0].z
    for o in (o for some in made.values() for o in some):
        o.matrix_world = Matrix.Translation((0, 0, -top)) @ o.matrix_world
    again(things['person'], Matrix.Scale(KID, 4), 'World | person', group('World | person', scene.collection))
    out = []
    for kind, part in (('planet', 'land'), ('clouds', 'cloud')):  # (the game cuts both ends off, so only round its middle is compared)
        lo, hi = wide(kind)
        here, game = (hi.x - lo.x, hi.z - lo.z), packed('planet.bin', part)[:2]
        good = all(abs(a - b) <= max(0.01, 0.005 * b) for a, b in zip(here, game))
        out.append(line(good, f'world {kind}: here {here[0]:.2f} x {here[1]:.2f} | game {game[0]:.2f} x {game[1]:.2f} (across x tall)'))
    set_the_light(scene, (-620, -1150, 60), (0, 0, -450), (0.01, 0.015, 0.04), 1.0)
    print('\n'.join(out))
    return out


def polygons(objects):
    verts, faces = [], []
    for o in objects:
        n = len(verts)
        verts += [o.matrix_world @ v.co for v in o.data.vertices]
        faces += [[n + i for i in p.vertices] for p in o.data.polygons]
    return verts, faces


# The farm, out of the owner's map (scene 'Scene', in game units), its tan yard (BASE there) at 0. Of the map only the land and what
# grows or is laid on it is shown; the buildings and vehicles (where export-things.py has them) are the assets scene's, at their own size.
def build_farm(things, game):
    scene, shown, base = metres(FARM), mark(D.collections.new('Farm | land, as the map has it')), 26.0
    bpy.context.window.scene = scene
    laid = ('landscape', 'jump-log-end', 'hay-field', 'seedling-field', 'parking-')
    grows = {o for name in ('Trees', 'Rocks', 'Fence plan') for o in D.collections[name].all_objects}
    for o in D.collections['Chicken Planet'].all_objects:
        if o.type == 'MESH' and (o in grows and not under_a_rig(o) or o.name.startswith(laid)):
            shown.objects.link(o)
    to = Matrix.Scale(1 / UNITS, 4) @ Matrix.Translation((0, 0, -base))
    holder('Farm | land', group('Farm | land', scene.collection), to, instance=shown)
    stands, ground = group('Farm | buildings and vehicles', scene.collection), BVHTree.FromPolygons(*polygons([D.objects['landscape']]))
    down = lambda x, y: ground.ray_cast(Vector((x, y, 5000)), Vector((0, 0, -1)))[0]
    for place, name in {**{n: n for n in ('barn', 'pen', 'school', 'military', 'storage', 'workbench', 'dock', 'tractor', 'trailer')},
                        'ship': 'small-ship', 'jeep': 'utv'}.items():
        at, thing = D.objects[place].matrix_world, things[name]
        turn = at.to_euler().z + {'small-ship': QUARTER, 'utv': QUARTER}.get(name, 0)
        copy = again(thing, Matrix.Rotation(turn, 4, 'Z') @ Matrix.Scale(thing.matrix_world.to_scale().x, 4), f'Farm | {name}', stands)
        bpy.context.view_layer.update()
        lo, _ = box(corners(copy))
        copy.location = to @ down(*at.translation.xy) - Vector((0, 0, lo.z))
    again(things['person'], Matrix.Translation(to @ down(0, 0)) @ Matrix.Scale(KID, 4), 'Farm | person', stands)
    bpy.context.view_layer.update()
    verts, faces = polygons([D.objects['landscape']])  # (only corners of a face: a stray point in it is never drawn)
    lo, hi = box([to @ verts[i] for i in {i for f in faces for i in f}])
    trees = [o for o in shown.objects if o in set(D.collections['Trees'].all_objects)]
    tall = max(o.dimensions.z for o in trees) / UNITS
    here = {'farm-land': (hi.x - lo.x, hi.z - lo.z, hi.y - lo.y), 'farm-tallest-pine': (tall,), 'farm-pines': (len(trees),)}
    out = []
    for name, mine in here.items():
        theirs = game.get(name, [])
        good = len(theirs) == len(mine) and all(abs(a - b) <= max(0.01, 0.005 * b) for a, b in zip(mine, theirs))
        out.append(line(good, f"{name}: here {' x '.join(f'{v:.3f}' for v in mine)} | game {' x '.join(f'{v:.3f}' for v in theirs)}"))
    set_the_light(scene, (-22, 34, 20), (0, -2, 0))
    print('\n'.join(out))
    return out


def under_a_rig(o):  # (a figure of him that stands among the rocks)
    while o.parent:
        o = o.parent
        if o.type == 'ARMATURE' or o.name.startswith('Kid '):
            return True
    return False


REPORT = build()
