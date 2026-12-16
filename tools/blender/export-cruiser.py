# Exports the cruiser (the owner's hover bike) and reads how he gets on and rides it. Run Blender in the background on a COPY of the
# owner's Cruiser.blend:
#   blender -b copy.blend -P tools/blender/export-cruiser.py -- assets/vehicles/cruiser.glb ride.json
# The .glb is the bike alone, in one piece under Cruiser_Bank, the point it leans about. ride.json is the rider's joints, frame by frame,
# for export-kid.py to lay on the game's own kid (the rider in this file has an earlier look and other bones). Both face the kid's way
# and are the kid's size. Nothing is saved over the file it reads.
import bpy
import json
import sys
from mathutils import Matrix

args = sys.argv[sys.argv.index('--') + 1:]
scene, D = bpy.context.scene, bpy.data
SIZE = 3.075 / 2.864  # (the game's kid against the rider here, both standing)
TURN = Matrix.Scale(SIZE, 4) @ Matrix.Rotation(-1.5707963267948966, 4, 'Z')  # (the bike faces +X here, the kid -Y)
ON, SEATED, LEFT, RIGHT = 1, 56, 73, 105
rig, bank = D.objects['Kid | Riding rig'], D.objects['Cruiser | Corner bank']
if bpy.context.object and bpy.context.object.mode != 'OBJECT':
    bpy.ops.object.mode_set(mode='OBJECT')


def rows(m):
    return [list(r) for r in m]


scene.frame_set(SEATED)
upright = bank.matrix_world.copy()


def pose(frame):
    scene.frame_set(frame)
    to = TURN @ upright @ bank.matrix_world.inverted() @ rig.matrix_world  # (as if the bike stood upright: the game leans it)
    curl = {s: D.objects[n].data.shape_keys.key_blocks['Wrap handle grip'].value for s, n in (('L', 'Left hand'), ('R', 'Right hand'))}
    return {'bones': {b.name: rows(to @ b.matrix) for b in rig.pose.bones}, 'curl': curl}


ride = {'size': SIZE, 'fps': scene.render.fps, 'rest': {b.name: rows(b.matrix_local) for b in rig.data.bones},
        'on': [pose(f) for f in range(ON, SEATED + 1)], 'left': pose(LEFT), 'right': pose(RIGHT)}

scene.frame_set(SEATED)
deps, parts = bpy.context.evaluated_depsgraph_get(), []
grips = {}
pivot = Matrix.Translation((TURN @ upright).translation)
for o in [o for o in D.objects if o.type == 'MESH' and o.parent and o.parent.name == 'Cruiser']:
    mesh = D.meshes.new_from_object(o.evaluated_get(deps))
    mesh.transform(TURN @ o.matrix_world)
    if 'sweep grip' in o.name:  # (mirrored: one mesh, a grip each side; its line from the inside out)
        for side, sign in (('L', 1), ('R', -1)):
            mine = sorted((v.co.copy() for v in mesh.vertices if v.co.x * sign > 0), key=lambda v: v.x * sign)
            half = len(mine) // 2
            grips[side] = [list(sum(p[1:], p[0]) / len(p)) for p in (mine[:half], mine[half:])]
    mesh.transform(pivot.inverted())
    part = D.objects.new('Cruiser part', mesh)
    scene.collection.objects.link(part)
    parts.append(part)
ride['grips'] = grips
json.dump(ride, open(args[1], 'w'))

bpy.ops.object.select_all(action='DESELECT')
for part in parts:
    part.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
body = parts[0]
bpy.ops.object.select_all(action='DESELECT')
body.name = body.data.name = 'Cruiser_Body'
node = D.objects.new('Cruiser_Bank', None)
scene.collection.objects.link(node)
node.matrix_world = pivot
body.parent = node
node.select_set(True)
body.select_set(True)
bpy.ops.export_scene.gltf(filepath=args[0], export_format='GLB', use_selection=True, use_active_scene=True, export_animations=False, export_colors=False)
