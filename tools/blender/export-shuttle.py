# Exports the small blue ship (the owner's Roaster Tilt-Jet Shuttle, S606, S608) on its own, with its back ramp and its canopy as parts
# that open. Run Blender in the background on a COPY of the owner's untitled.blend:
#   blender -b copy.blend -P tools/blender/export-shuttle.py -- assets/vehicles/shuttle.glb
# It takes the collection 'Tilt-Jet Shuttle | Vehicle' (scene 'Roaster Tilt-Jet Shuttle', in metres, at the size it is designed: its hold
# made for the full-size UTV) at frame SHUT (ramp up, canopy down) and bakes it, modifiers applied and every part copied (Blender 3.5
# drops glTF instancing): Shuttle_Body, and Shuttle_Ramp and Shuttle_Canopy each under its hinge node (Shuttle_RampHinge,
# Shuttle_CanopyHinge), baked in that hinge's own frame, its axis the file's y. It faces the kid's way (-Y here, +z in the game), the
# file's ground under its middle at the origin (it hovers over it, its ramp, open, reaching down to it). It prints how far each hinge turns from shut to open. Nothing is saved over the file it reads.
import bpy
import sys
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index('--') + 1:]
D = bpy.data
scene = D.scenes['Roaster Tilt-Jet Shuttle']
bpy.context.window.scene = scene
TURN = Matrix.Rotation(1.5707963267948966, 4, 'Z')  # (it faces -X here, the kid -Y)
OPEN, SHUT = 1, 56  # (frames: landed with the door down and the canopy up; shut)
HINGES = {'Cargo ramp | rotate Y': 'Ramp', 'Cockpit canopy | rotate Y': 'Canopy'}
if bpy.context.object and bpy.context.object.mode != 'OBJECT':
    bpy.ops.object.mode_set(mode='OBJECT')

ship = D.collections['Tilt-Jet Shuttle | Vehicle']


def turn_at(name, frame):  # (a hinge's turn about its y at a frame, read from its animation)
    curve = next(c for c in D.objects[name].animation_data.action.fcurves if c.data_path == 'rotation_euler' and c.array_index == 1)
    return curve.evaluate(frame)


# Every moving part held still at SHUT (its animation taken off this copy), so what is baked is the ship shut, whatever frame is open.
opened = {n: turn_at(n, OPEN) for n in HINGES}
turn_at_shut = {n: turn_at(n, SHUT) for n in HINGES}
for o in ship.all_objects:
    if o.animation_data and o.animation_data.action:
        curves = o.animation_data.action.fcurves
        values = {(c.data_path, c.array_index): c.evaluate(SHUT) for c in curves}
        o.animation_data.action = None
        for (path, i), value in values.items():
            getattr(o, path)[i] = value
bpy.context.view_layer.update()
meshes = [o for o in ship.all_objects if o.type == 'MESH' and o.visible_get()]
spots = [TURN @ o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
lo = [min(p[k] for p in spots) for k in range(3)]
hi = [max(p[k] for p in spots) for k in range(3)]
floor = Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, 0))  # (centred over 0, on the file's ground)
deps = bpy.context.evaluated_depsgraph_get()


def hinge_of(o):
    while o.parent:
        if o.parent.name in HINGES:
            return o.parent.name
        o = o.parent
    return None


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
    parts[0].name = parts[0].data.name = name
    return parts[0]


out = [bake([o for o in meshes if not hinge_of(o)], 'Shuttle_Body', Matrix())]
for empty, part in HINGES.items():
    at = floor @ TURN @ D.objects[empty].matrix_world
    node = D.objects.new(f'Shuttle_{part}Hinge', None)
    scene.collection.objects.link(node)
    node.matrix_world = at
    piece = bake([o for o in meshes if hinge_of(o) == empty], f'Shuttle_{part}', at)
    piece.parent = node
    piece.matrix_parent_inverse = Matrix()
    piece.matrix_world = at
    out += [node, piece]
    print('HINGE', part, [round(v, 3) for v in at.translation], 'opens', round(opened[empty] - turn_at_shut[empty], 4))
print('SIZE', [round(hi[k] - lo[k], 3) for k in range(3)])

bpy.ops.object.select_all(action='DESELECT')
for o in out:
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=args[0], export_format='GLB', use_selection=True, use_active_scene=True, export_animations=False,
                          export_colors=False)
