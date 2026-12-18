# Exports the UTV (the owner's Roaster UTV, S597), the jeep's model in the game. Run Blender in the background on a COPY of the
# owner's untitled.blend:
#   blender -b copy.blend -P tools/blender/export-utv.py -- assets/vehicles/utv.glb
# It takes the collection 'Roaster UTV | Vehicle' (scene 'Roaster UTV', in metres) and bakes it into two meshes, each with its modifiers
# applied and every part copied (Blender 3.5 drops glTF instancing, so nothing is left shared): UTV_Body, everything but the turret, and
# UTV_Gun, what swings with 'Turret swivel • Z rotation', under the node UTV_Turret at the swivel's foot. It faces the kid's way (-Y
# here, +z in the game), its middle on the floor at the origin, in metres: the game scales it to the kid (1.65 m). The turret's
# projector points backward as modelled. Nothing is saved over the file it reads; it prints where the seats and the turret are.
import bpy
import sys
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index('--') + 1:]
D = bpy.data
scene = D.scenes['Roaster UTV']
bpy.context.window.scene = scene
TURN = Matrix.Rotation(1.5707963267948966, 4, 'Z')  # (the UTV faces -X here, the kid -Y)
if bpy.context.object and bpy.context.object.mode != 'OBJECT':
    bpy.ops.object.mode_set(mode='OBJECT')

vehicle = D.collections['Roaster UTV | Vehicle']
swivel = next(o for o in vehicle.all_objects if o.name.startswith('Turret swivel'))
meshes = [o for o in vehicle.all_objects if o.type == 'MESH']
low = min((o.matrix_world @ Vector(c)).z for o in meshes for c in o.bound_box)
floor = Matrix.Translation((0, 0, -low))  # (its lowest point, the lift pods' undersides, on the floor)
pivot = floor @ TURN @ swivel.matrix_world


def swings(o):
    while o.parent:
        if o.parent == swivel:
            return True
        o = o.parent
    return False


deps = bpy.context.evaluated_depsgraph_get()


def bake(objects, name, frame):
    parts = []
    for o in objects:
        mesh = D.meshes.new_from_object(o.evaluated_get(deps), preserve_all_data_layers=True, depsgraph=deps)
        mesh.transform(frame.inverted() @ floor @ TURN @ o.matrix_world)
        part = D.objects.new(name, mesh)
        scene.collection.objects.link(part)
        parts.append(part)
    bpy.ops.object.select_all(action='DESELECT')
    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    body = parts[0]
    body.name = body.data.name = name
    return body


body = bake([o for o in meshes if not swings(o)], 'UTV_Body', Matrix())
gun = bake([o for o in meshes if swings(o)], 'UTV_Gun', pivot)
node = D.objects.new('UTV_Turret', None)
scene.collection.objects.link(node)
node.matrix_world = pivot
gun.parent = node
gun.matrix_parent_inverse = Matrix()
gun.matrix_world = pivot


def where(name):  # (the middle of its box)
    o = D.objects[name]
    corners = [floor @ TURN @ o.matrix_world @ Vector(c) for c in o.bound_box]
    return [round(sum(c[i] for c in corners) / 8, 3) for i in range(3)]


for name in ('Driver seat cushion', 'Passenger seat cushion', 'Gunner standing mat', 'Recessed cyan projector face', 'Yoke center hub'):
    print('AT', name, where(name))
print('AT turret', [round(v, 3) for v in pivot.translation])
print('SIZE', [round(v, 3) for v in body.dimensions], 'verts', len(body.data.vertices) + len(gun.data.vertices))

bpy.ops.object.select_all(action='DESELECT')
for o in (body, gun, node):
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=args[0], export_format='GLB', use_selection=True, use_active_scene=True, export_animations=False,
                          export_colors=False)
