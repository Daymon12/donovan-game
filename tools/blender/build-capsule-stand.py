# Builds the capsule stand with its glowing orb, after mockups/capsule-stand/capsule-stand-drawing.png, in a file of their own:
#   blender -b --factory-startup -P tools/blender/build-capsule-stand.py -- blender/capsule-stand.blend [folder for pictures]
# 1 unit is 1 m; the floor is z 0 and the console faces -Y, where the avatar (1.65 m) stands. The materials have the station's names.
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix, Euler
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
ARGS = sys.argv[sys.argv.index('--') + 1:]
BLEND, OUT = os.path.abspath(ARGS[0]), os.path.abspath(ARGS[1]) if len(ARGS) > 1 else None
D, S = bpy.data, bpy.context.scene
for o in list(D.objects): D.objects.remove(o)
for c in list(D.collections): D.collections.remove(c)

def mat(name, rgb, glow=0, rough=.45, alpha=1):
    m = D.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough
    if glow: b.inputs['Emission'].default_value = (*rgb, 1); b.inputs['Emission Strength'].default_value = glow
    if alpha < 1: b.inputs['Alpha'].default_value = alpha; m.blend_method = 'BLEND'; m.shadow_method = 'NONE'
    return m
NAVY = mat('Orbital Ship | Navy enamel', (.025,.075,.18)); BLUE = mat('Orbital Ship | Blue armor', (.055,.16,.39)); IVORY = mat('Orbital Ship | Ivory armor', (.82,.81,.74))
CYAN = mat('Orbital Ship | Cyan indicator', (.025,.74,1), 1.8); ORANGE = mat('Orbital Ship | Safety orange', (1,.34,.025)); SCREEN = mat('Orbital Ship | Screen', (.01,.07,.14), .6, .2)
SHELL = mat('Orb | shell', (.05,.7,1), .35, .1, .22); CORE = mat('Orb | core', (.35,.93,1), 2.2); CAGE = mat('Orb | lines', (.1,.85,1), 2)
BEAM = mat('Capsule stand | Orb light', (.05,.7,1), 1, .5, .16)

def obj(name, verts, faces, m, bevel=0):
    me = D.meshes.new(name); me.from_pydata(verts, [], faces); me.materials.append(m)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    o = D.objects.new(name, me); S.collection.objects.link(o)
    if bevel:
        b = o.modifiers.new('Bevel', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'ANGLE'; b.angle_limit = .5
    return o
def loft(name, rings, m, bevel=0):
    n = len(rings[0]); v = [p for r in rings for p in r]
    f = [(a*n+i, a*n+(i+1)%n, (a+1)*n+(i+1)%n, (a+1)*n+i) for a in range(len(rings)-1) for i in range(n)]
    return obj(name, v, f + [tuple(range(n))[::-1], tuple(range(len(v)-n, len(v)))], m, bevel)
def ring(r, z, n=8, c=(0,0)):
    return [(c[0]+r*math.cos(2*math.pi*(i+.5)/n), c[1]+r*math.sin(2*math.pi*(i+.5)/n), z) for i in range(n)]
def hoop(name, r0, r1, z0, z1, m, n=8, c=(0,0), bevel=0):
    a = ring(r1,z0,n,c)+ring(r1,z1,n,c)+ring(r0,z1,n,c)+ring(r0,z0,n,c)
    f = [(k*n+i, k*n+(i+1)%n, ((k+1)%4)*n+(i+1)%n, ((k+1)%4)*n+i) for k in range(4) for i in range(n)]
    return obj(name, a, f, m, bevel)
def extrude(name, prof, x0, x1, m, bevel=0):
    return loft(name, [[(x0,y,z) for y,z in prof], [(x1,y,z) for y,z in prof]], m, bevel)
def box(name, size, m, at, rot=None, bevel=0):
    x,y,z = (s/2 for s in size)
    o = loft(name, [[(-x,-y,-z),(x,-y,-z),(x,y,-z),(-x,y,-z)], [(-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)]], m, bevel)
    o.matrix_world = Matrix.Translation(at) @ (rot or Matrix()).to_4x4()
    return o

C = (0, .08)                                   # the middle of the stand, under the orb
# foot
loft('Foot', [ring(.50,0,c=C), ring(.50,.07,c=C), ring(.42,.13,c=C)], NAVY, .012)
hoop('Foot trim', .385,.47,.088,.138, IVORY, c=C, bevel=.008)
hoop('Foot light', .345,.383,.10,.137, CYAN, c=C)
# column: waisted, with a light line up the front
loft('Column', [[(x*w, C[1]+y*d, z) for x,y in ((-1,-.6),(-.6,-1),(.6,-1),(1,-.6),(1,.6),(.6,1),(-.6,1),(-1,.6))]
     for w,d,z in ((.25,.24,.12),(.17,.17,.34),(.17,.17,.50),(.27,.15,.72))], BLUE, .012)
extrude('Column light', [(C[1]-.185,.17),(C[1]-.176,.34),(C[1]-.176,.52),(C[1]-.166,.66),(C[1]-.10,.66),(C[1]-.10,.17)], -.018, .018, CYAN)
# head: the console slopes to the player, the orb's seat is the flat part behind it
F, B = Vector((0,-.40,.79)), Vector((0,-.09,1.03))  # the slope, from its front edge to its back edge
extrude('Console head', [(-.40,.79),(-.09,1.03),(.30,1.03),(.35,.97),(.35,.80),(.22,.68),(-.16,.66),(-.40,.73)], -.33, .33, BLUE, .018)
cheek = [(-.43,.79),(-.10,1.055),(.13,1.055),(.20,.98),(.10,.80),(-.20,.72),(-.43,.725)]
for s in (-1,1): 
    a, b = sorted((s*.325, s*.375)); extrude('Cheek', cheek, a, b, IVORY, .012)
    a, b = sorted((s*.37, s*.381)); extrude('Cheek light', [(-.33,.795),(-.10,.98),(-.06,.98),(-.06,.95),(-.31,.765)], a, b, CYAN)
    a, b = sorted((s*.32, s*.345)); extrude('Back tab', [(.24,.84),(.24,.95),(.29,.95),(.29,.84)], a, b, ORANGE, .004)
up = (B-F).normalized(); nrm = Vector((1,0,0)).cross(up); R = Matrix((Vector((1,0,0)), up, nrm)).transposed(); mid = (F+B)/2
L = (B-F).length
box('Screen trim', (.62,L-.02,.03), IVORY, mid+nrm*.006, R, .008)
box('Screen edge', (.545,L-.085,.012), CYAN, mid+nrm*.018, R)
sw, sh = .265, (L-.10)/2
screen = obj('Screen | capsule stand', [(-sw,-sh,0),(sw,-sh,0),(sw,sh,0),(-sw,sh,0)], [(0,1,2,3)], SCREEN)
uv = screen.data.uv_layers.new(name='UVMap')   # 0-1 over the whole face, for the game to draw its menu on
for k, c in enumerate(((0,0),(1,0),(1,1),(0,1))): uv.data[k].uv = c
screen.matrix_world = Matrix.Translation(mid+nrm*.0265) @ R.to_4x4()
# lip: two orange tabs under the screen
for s in (-1,1): box('Lip tab', (.06,.014,.022), ORANGE, (s*.24,-.403,.757), None, .004)
# seat of the orb
T = 1.03
loft('Seat', [ring(.185,T-.01,c=C), ring(.185,T+.02,c=C), ring(.155,T+.045,c=C)], NAVY, .006)
hoop('Seat trim', .125,.165,T+.03,T+.058, IVORY, c=C, bevel=.005)
hoop('Seat light', .085,.123,T+.03,T+.052, CYAN, 24, C)
loft('Seat cup', [ring(.08,T+.03,24,C), ring(.06,T+.056,24,C)], NAVY)
O = Vector((C[0], C[1], T+.165))               # the orb floats just over it
for i in range(4):
    a = math.pi/4 + i*math.pi/2; rot = Matrix.Rotation(a,4,'Z')
    def claw(name, prof, w, m, bv):
        o = extrude(name, prof, -w, w, m, bv); o.matrix_world = Matrix.Translation((C[0],C[1],T)) @ rot; return o
    claw('Claw', [(.115,.04),(.165,.04),(.158,.115),(.118,.158),(.100,.146),(.122,.100)], .019, IVORY, .005)
    claw('Claw tip', [(.1005,.147),(.1215,.101),(.1165,.099),(.094,.143)], .010, CYAN, 0)
loft('Beam', [ring(.05,T+.05,24,C), ring(.06,T+.11,24,C)], BEAM)
# the orb: the ball from the toss (softball, 13 cm): see-through, with a cage of lines and a bright heart
bpy.ops.mesh.primitive_uv_sphere_add(radius=.060, location=O, segments=24, ring_count=12); o = bpy.context.object; o.name='Orb shell'; o.data.materials.append(SHELL); bpy.ops.object.shade_smooth()
bpy.ops.mesh.primitive_ico_sphere_add(radius=.030, location=O, subdivisions=2); o = bpy.context.object; o.name='Orb core'; o.data.materials.append(CORE)
bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1)
pts = {}; 
edges = []
for e in bm.edges:
    a, b = e.verts; p, q = a.co.lerp(b.co,1/3), a.co.lerp(b.co,2/3); pts[(a.index,b.index)] = p; pts[(b.index,a.index)] = q; edges.append((p.copy(),q.copy()))
bm.verts.index_update()
for f in bm.faces:
    vs = f.verts[:]
    for i in range(3): edges.append((vs[i].co.lerp(vs[i-1].co,1/3), vs[i].co.lerp(vs[(i+1)%3].co,1/3)))
cu = D.curves.new('Orb lines','CURVE'); cu.dimensions='3D'; cu.bevel_depth=.0021; cu.bevel_resolution=0; cu.materials.append(CAGE)
for p,q in edges:
    sp = cu.splines.new('POLY'); sp.points.add(2)
    for k in range(3): sp.points[k].co = (*(p.lerp(q,k/2).normalized()*.063),1)
bm.free(); o = D.objects.new('Orb lines',cu); S.collection.objects.link(o); o.location = O; o.rotation_euler=(.3,.2,.1)
# the round pad he stands on
P = (0,-.86)
pad = [loft('Pad', [ring(.36,0,24,P), ring(.36,.025,24,P), ring(.33,.04,24,P)], NAVY), hoop('Pad trim', .30,.335,.02,.046, IVORY, 24, P), hoop('Pad light', .265,.298,.02,.043, CYAN, 24, P)]

# one object for each thing that the game moves or switches by itself, origins on the floor (the orb's in its middle)
def join(name, parts, at=(0,0,0)):
    bpy.context.view_layer.update()
    for o in D.objects: o.select_set(o in parts)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.convert(target='MESH'); bpy.ops.object.join(); o = bpy.context.object
    o.data.transform(Matrix.Translation(at).inverted() @ o.matrix_world); o.matrix_world = Matrix.Translation(at)
    o.name = o.data.name = name; o.data.validate(); return o
every = list(D.objects); orbs = [o for o in every if o.name.startswith('Orb ')]; beams = [o for o in every if o.name.startswith('Beam')]
join('Capsule stand', [o for o in every if o not in orbs+beams+pad+[screen]])
join('Orb', orbs, O); join('Orb light | capsule stand', beams); join('Round pad | capsule stand', pad)
home = D.collections.new('Capsule stand'); S.collection.children.link(home)
total = 0
for o in list(S.collection.objects):
    home.objects.link(o); S.collection.objects.unlink(o)
    n = sum(len(p.vertices)-2 for p in o.data.polygons); total += n
    bm = bmesh.new(); bm.from_mesh(o.data); bad = sum(not e.is_manifold for e in bm.edges); bm.free()
    print('PART', o.name, 'tris', n, 'size', [round(v,3) for v in o.dimensions], 'at', [round(v,3) for v in o.location], 'open edges', bad, [m.name for m in o.data.materials])
print('TOTAL', total)
S.unit_settings.system = 'METRIC'
for a in D.screens:
    for ar in a.areas:
        if ar.type == 'VIEW_3D': ar.spaces[0].shading.type = 'MATERIAL'; ar.spaces[0].region_3d.view_distance = 3; ar.spaces[0].region_3d.view_location = (0,-.2,.6)
D.orphans_purge(do_recursive=True)
bpy.ops.wm.save_as_mainfile(filepath=BLEND, compress=True)
if not OUT: sys.exit()
# --- pictures only, from here on; nothing below is in the saved file
bpy.ops.mesh.primitive_plane_add(size=200); g = bpy.context.object; g.name='Deck'; g.data.materials.append(mat('Deck', (.10,.15,.23), 0, .7))
# the avatar
before = set(D.objects)
bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT,'assets/characters/street-raider.glb'))
new = [o for o in D.objects if o not in before]; arm = next(o for o in new if o.type=='ARMATURE')
print('ACTIONS', [a.name for a in D.actions])
act = next((a for a in D.actions if a.name.startswith('Kid_Stand')), None) or next(a for a in D.actions if 'Ball_Throw' in a.name)
arm.animation_data_create()
for t in arm.animation_data.nla_tracks: t.mute = True
arm.animation_data.action = act; S.frame_set(int(act.frame_range[1]) if 'Throw' in act.name else 1)
for o in new:
    if o.type=='MESH' and any(w in o.name.lower() for w in ('icosphere','rifle','ball','cable','holo')): o.hide_render = True
print('MESHES', [(o.name, o.hide_render) for o in new if o.type=='MESH'])
root = D.objects.new('Avatar', None); S.collection.objects.link(root)
for o in new:
    if o.parent is None: o.parent = root
bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
def bounds():
    zs=[]
    for o in new:
        if o.type=='MESH' and not o.hide_render:
            e=o.evaluated_get(dg); me=e.to_mesh(); zs += [(e.matrix_world@v.co) for v in me.vertices]; e.to_mesh_clear()
    return [(min(p[i] for p in zs), max(p[i] for p in zs)) for i in range(3)]
bb = bounds(); print('AVATAR', act.name, bb)
k = 1.65/(bb[2][1]-bb[2][0]); root.scale=(k,)*3
def stand(x,y,turn,z=.043):
    c = Matrix.Rotation(turn,3,'Z') @ Vector(((bb[0][0]+bb[0][1])/2*k,(bb[1][0]+bb[1][1])/2*k,0))
    root.rotation_euler=(0,0,turn); root.location=(x-c.x, y-c.y, z-bb[2][0]*k)
# lights and cameras
w = S.world or D.worlds.new('World'); S.world = w; w.use_nodes=True
bg = next(n for n in w.node_tree.nodes if n.type=='BACKGROUND'); bg.inputs[0].default_value=(.10,.15,.24,1); bg.inputs[1].default_value=.9
def light(at, e, size, col=(1,1,1)):
    l = D.lights.new('Light','AREA'); l.energy=e; l.size=size; l.color=col; o=D.objects.new('Light',l); S.collection.objects.link(o)
    o.location=at; o.rotation_euler=(Vector((0,-.2,.8))-Vector(at)).to_track_quat('-Z','Y').to_euler()
light((-2.5,-3,3.2),130,1.6,(1,.96,.9)); light((3,-1.5,2.5),60,2,(.7,.85,1)); light((1,3,3),120,2,(.6,.8,1))
E = S.eevee; S.render.engine='BLENDER_EEVEE'; E.use_bloom=True; E.bloom_intensity=.035; E.bloom_radius=4; E.use_gtao=True; E.gtao_distance=.3; E.use_ssr=True; E.taa_render_samples=64
S.view_settings.view_transform='Standard'
cam = D.objects.new('Camera', D.cameras.new('Camera')); S.collection.objects.link(cam); S.camera=cam
def shot(name, eye, aim, size, ortho=None, lens=50):
    cam.location=eye; cam.rotation_euler=(Vector(aim)-Vector(eye)).to_track_quat('-Z','Y').to_euler()
    cam.data.type='ORTHO' if ortho else 'PERSP'; cam.data.lens=lens
    if ortho: cam.data.ortho_scale=ortho
    S.render.resolution_x, S.render.resolution_y = size; S.render.filepath=os.path.join(OUT,name+'.png'); bpy.ops.render.render(write_still=True)
stand(0,-.86,math.pi)
shot('hero', (-3.35,-2.25,1.95), (0,-.40,.80), (1400,1400), lens=66)
for o in new: o.hide_render = True
shot('three', (-1.9,-2.7,1.9), (0,-.22,.62), (1400,1400), lens=68)
shot('back', (2.0,2.7,1.9), (0,-.1,.62), (1400,1400), lens=68)
shot('player', (0,-1.15,1.52), (0,.02,.97), (1400,1000), lens=38)
D.objects['Orb'].hide_render = D.objects['Orb light | capsule stand'].hide_render = True
shot('empty', (-.75,-1.15,1.75), (0,-.03,1.0), (1400,1000), lens=50)
