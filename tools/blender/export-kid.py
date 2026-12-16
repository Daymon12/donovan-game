# Exports Cruiser Kid from the owner's aiming file to the game's model. Run Blender in the background on a COPY of that file:
#   blender -b copy.blend -P tools/blender/export-kid.py -- assets/characters/cruiser-kid.glb prepared.blend ride.json
# The owner's file animates one long scene (raise, the blaster appears, five shots, lower); the game wants parts it can play itself:
#   - Kid_Aim: a short clip, its first frame his held aiming pose and the rest one shot's recoil (src/kit/aim-pose.js reads it);
#   - Cruiser_Wrist_Scanner: the device in one piece on his left forearm, with Scanner_Emitter at its laser;
#   - Scanner_Blaster: the see-through blaster in one piece, its pivot where it grows from, and Scanner_Pulse, the flash at its muzzle.
#   - Kid_Ride_On, Kid_Ride, Kid_Ride_Left and Kid_Ride_Right, from the cruiser's rider (ride.json, ride_clips.py).
# He is set back to the place and the size of the other clips. Nothing is saved over the file it reads.
import bpy
import os
import sys
from mathutils import Matrix, Vector

HOLD, SHOT_END, GROUND = 44, 53, 1.531
DROP = ('Kid_Walk_Before_Pack', 'Kid_Run_Before_Pack')
args = sys.argv[sys.argv.index('--') + 1:]
scene, D = bpy.context.scene, bpy.data
rig = D.objects['Kid_Rig']
if bpy.context.object and bpy.context.object.mode != 'OBJECT':
    bpy.ops.object.mode_set(mode='OBJECT')


def under(root):
    return [o for o in D.objects if any(p.name == root for p in parents(o))]


def parents(o):
    while o.parent:
        o = o.parent
        yield o


# One mesh from several, as they look now (bevels in), in the frame of `at`.
def joined(name, objects, at):
    deps, made = bpy.context.evaluated_depsgraph_get(), []
    for o in objects:
        mesh = D.meshes.new_from_object(o.evaluated_get(deps))
        mesh.transform(at.inverted() @ o.matrix_world)
        part = D.objects.new(name + ' part', mesh)
        scene.collection.objects.link(part)
        made.append(part)
    bpy.ops.object.select_all(action='DESELECT')
    for part in made:
        part.select_set(True)
    bpy.context.view_layer.objects.active = made[0]
    if len(made) > 1:
        bpy.ops.object.join()
    made[0].name = name
    return made[0]


def ride(o, parent, at, bone=None):
    o.parent = parent
    if bone:
        o.parent_type, o.parent_bone = 'BONE', bone
    bpy.context.view_layer.update()
    o.matrix_world = at


scene.frame_set(HOLD)
frames = []
for frame in range(HOLD, SHOT_END + 1):
    scene.frame_set(frame)
    frames.append({b.name: b.matrix_basis.decompose() for b in rig.pose.bones})
scene.frame_set(HOLD)
bpy.context.view_layer.update()

FORE = 'mixamorig:LeftForeArm'
mount, assembly = D.objects['Wrist scanner | Left forearm mount'], D.objects['Deployment | Hologram assembly']
old, pulse, emitter = D.objects['Cruiser_Wrist_Scanner'], D.objects['Scanner | Five-shot energy pulse'], D.objects['Scanner_Emitter']
holo = [o for o in under(assembly.name) if o.type == 'MESH' and o is not pulse]
housing = [o for o in under(mount.name) if o.type == 'MESH' and o not in holo and o is not pulse]
old.name = 'Old scanner'
mount_at, holo_at = mount.matrix_world.copy(), assembly.matrix_world.copy()

for m in {s.material for o in holo + housing + [pulse] for s in o.material_slots if s.material}:
    if m.node_tree.animation_data:
        m.node_tree.animation_data_clear()
scanner, blaster = joined('Cruiser_Wrist_Scanner', housing, mount_at), joined('Scanner_Blaster', holo, holo_at)
muzzle_at = holo_at @ Matrix.Translation(pulse.matrix_local.translation)
spark = D.objects.new('Scanner_Pulse', pulse.data.copy())
scene.collection.objects.link(spark)
look = D.materials['Scanner | Cyan emitter | Deployment'].copy()
look.name = 'Scanner | Shot pulse'
spark.data.materials.clear()
spark.data.materials.append(look)
ride(scanner, rig, mount_at, FORE)
ride(blaster, rig, holo_at, FORE)
ride(spark, blaster, muzzle_at)

lens = D.objects['Scanner nose | Blue laser aperture']
front = sum((lens.matrix_world @ v.co for v in lens.data.vertices), Vector()) / len(lens.data.vertices)
place = emitter.matrix_world.copy()
place.translation = front
emitter.matrix_world = place

# The two small jetpack inlays become part of him.
body = D.objects['Cruiser_Kid_Body']
bpy.ops.object.select_all(action='DESELECT')
for o in D.objects:
    if o.name.startswith('Jetpack collar inlay') or o is body:
        o.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.join()

# The clips: the owner's long scene out, the short one in, him at rest on the ground.
faces = [o.data.shape_keys for o in D.objects if o.type == 'MESH' and o.data.shape_keys]
for holder in [rig] + faces:
    if holder.animation_data:
        holder.animation_data.action = None
for keys in faces:
    for key in keys.key_blocks[1:]:
        key.value = 0
for track in [t for t in rig.animation_data.nla_tracks if t.name in DROP or t.name.startswith('Kid_Aim')]:
    rig.animation_data.nla_tracks.remove(track)
for action in [a for a in D.actions if a.name.startswith('Kid_Aim') or a.name in DROP]:
    D.actions.remove(action)
aim = D.actions.new('Kid_Aim')
rig.animation_data.action = aim
for i, pose in enumerate(frames):
    for bone in rig.pose.bones:
        bone.rotation_mode = 'QUATERNION'
        bone.location, bone.rotation_quaternion, bone.scale = pose[bone.name]
        for path in ('location', 'rotation_quaternion', 'scale'):
            bone.keyframe_insert(path, frame=1 + i, group=bone.name)
for curve in aim.fcurves:
    for key in curve.keyframe_points:
        key.interpolation = 'LINEAR'
rig.animation_data.action = None
track = rig.animation_data.nla_tracks.new()
track.name = 'Kid_Aim'
track.strips.new('Kid_Aim', 1, aim)
track.mute = True
rig.location.z = GROUND
if len(args) > 2:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from ride_clips import add_clips
    add_clips(rig, args[2], scene.render.fps)
for bone in rig.pose.bones:
    bone.matrix_basis = Matrix()
scene.frame_set(1)

wanted = {'Kid_Rig', 'Cruiser_Kid_Body', 'Cruiser_Kid_Face', 'Cruiser_Kid_Eyes', 'Cruiser_Wrist_Scanner', 'Scanner_Blaster', 'Scanner_Pulse',
          'Scanner_Emitter', 'Jet_Nozzle_Left', 'Jet_Nozzle_Right'}
for o in D.objects:
    if o.name in wanted:
        o.hide_viewport = False
        o.hide_set(False)
    o.select_set(o.name in wanted)
bpy.context.view_layer.objects.active = rig
if len(args) > 1:
    bpy.ops.wm.save_as_mainfile(filepath=args[1], copy=True)
bpy.ops.export_scene.gltf(filepath=args[0], export_format='GLB', use_selection=True, export_animations=True, export_nla_strips=True,
                          export_morph=True, export_colors=False)
