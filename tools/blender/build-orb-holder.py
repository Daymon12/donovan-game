# Builds the small holder for the small ship's orb at the back of the new station's top deck, beside the helipad's stairs: a low post with the
# claws and the glow of the capsule stand (build-capsule-stand.py), without a screen. It works on the open file, scene Orbital Ship, in a
# collection of its own, and saves nothing: exec(compile(open(FILE).read(), FILE, 'exec')) in the open Blender, or on a copy before
# export-station.py: blender -b copy.blend -P tools/blender/build-orb-holder.py -P tools/blender/export-station.py
import bpy, bmesh, math
from mathutils import Matrix

AT = (24.1, 4.35, 38.59)  # (on the deck, 1 unit is 1 m)
TOP = 0.62  # (how high its seat is)
HOME = '12 Orb holder'
D = bpy.data


def mat(name):
    return D.materials['Orbital Ship | ' + name]


def obj(name, verts, faces, m, bevel=0):
    mesh = D.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(m)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel:
        sharp = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle() > 0.5]
        bmesh.ops.bevel(bm, geom=sharp, offset=bevel, segments=2, affect='EDGES', profile=0.5)
    bm.to_mesh(mesh)
    bm.free()
    return D.objects.new(name, mesh)


def ring(r, z, n=8):
    return [(r * math.cos(2 * math.pi * (i + .5) / n), r * math.sin(2 * math.pi * (i + .5) / n), z) for i in range(n)]


def loft(name, rings, m, bevel=0):
    n, v = len(rings[0]), [p for r in rings for p in r]
    f = [(a * n + i, a * n + (i + 1) % n, (a + 1) * n + (i + 1) % n, (a + 1) * n + i) for a in range(len(rings) - 1) for i in range(n)]
    return obj(name, v, f + [tuple(range(n))[::-1], tuple(range(len(v) - n, len(v)))], m, bevel)


def hoop(name, r0, r1, z0, z1, m, n=8, bevel=0):
    a = ring(r1, z0, n) + ring(r1, z1, n) + ring(r0, z1, n) + ring(r0, z0, n)
    f = [(k * n + i, k * n + (i + 1) % n, ((k + 1) % 4) * n + (i + 1) % n, ((k + 1) % 4) * n + i) for k in range(4) for i in range(n)]
    return obj(name, a, f, m, bevel)


def extrude(name, prof, half, m, bevel, turn):
    o = loft(name, [[(-half, y, z) for y, z in prof], [(half, y, z) for y, z in prof]], m, bevel)
    o.data.transform(Matrix.Translation((0, 0, TOP)) @ Matrix.Rotation(turn, 4, 'Z'))
    return o


def build():
    navy, blue, ivory, cyan, orange = (mat(n) for n in ('Navy enamel', 'Blue armor', 'Ivory armor', 'Cyan indicator', 'Safety orange'))
    T = TOP
    parts = [loft('Foot', [ring(.30, 0), ring(.30, .05), ring(.245, .095)], navy, .008),
             hoop('Foot trim', .215, .275, .06, .10, ivory, bevel=.006), hoop('Foot light', .19, .213, .07, .10, cyan),
             loft('Post', [ring(.15, .09), ring(.095, .26), ring(.095, .40), ring(.17, T)], blue, .008),
             loft('Seat', [ring(.21, T - .03), ring(.21, T + .02), ring(.165, T + .045)], navy, .006),
             hoop('Seat trim', .125, .165, T + .03, T + .058, ivory, bevel=.005), hoop('Seat light', .085, .123, T + .03, T + .052, cyan, 24),
             loft('Seat cup', [ring(.08, T + .03, 24), ring(.06, T + .056, 24)], navy)]
    claw = [(.115, .04), (.165, .04), (.158, .115), (.118, .158), (.100, .146), (.122, .100)]
    tip = [(.1005, .147), (.1215, .101), (.1165, .099), (.094, .143)]
    for i in range(4):
        turn = math.pi / 4 + i * math.pi / 2
        parts += [extrude('Claw', claw, .019, ivory, .005, turn), extrude('Claw tip', tip, .010, cyan, 0, turn)]
        # (a light line up the post and an orange tab on the foot, each on a flat side)
        side = i * math.pi / 2 + math.pi / 8 * 0
        line = obj('Post light', [(x, y, z) for z, y in ((.27, .0895), (.39, .0895)) for x, y in ((-.012, y - .03), (.012, y - .03), (.012, y + .003), (-.012, y + .003))],
                   [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], cyan)
        line.data.transform(Matrix.Rotation(side, 4, 'Z'))
        tab = obj('Foot tab', [(x, y, z) for z in (.012, .036) for x, y in ((-.04, .26), (.04, .26), (.04, .283), (-.04, .283))],
                  [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], orange)
        tab.data.transform(Matrix.Rotation(side, 4, 'Z'))
        parts += [line, tab]
    return parts


def put(parts):
    scene = D.scenes['Orbital Ship']
    home = D.collections.get(HOME) or D.collections.new(HOME)
    if home.name not in scene.collection.children:
        scene.collection.children.link(home)
    for o in list(home.objects):
        D.objects.remove(o)
    slots, verts, faces, looks = [], [], [], []
    for o in parts:
        m, first = o.data.materials[0], len(verts)
        if m not in slots:
            slots.append(m)
        verts += [v.co[:] for v in o.data.vertices]
        faces += [[first + v for v in p.vertices] for p in o.data.polygons]
        looks += [slots.index(m)] * len(o.data.polygons)
        D.meshes.remove(o.data)
    mesh = D.meshes.new('Orb holder | top deck')
    mesh.from_pydata(verts, [], faces)
    for m in slots:
        mesh.materials.append(m)
    mesh.polygons.foreach_set('material_index', looks)
    holder = D.objects.new('Orb holder | top deck', mesh)
    holder.location = AT
    home.objects.link(holder)
    bpy.context.view_layer.update()
    print('HOLDER', len(mesh.polygons), 'faces at', AT)


put(build())
