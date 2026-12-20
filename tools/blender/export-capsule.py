# Exports the capsule and its pod (S705) from blender/capsule.blend, made by build-capsule.py. Run Blender in the background:
#   blender -b blender/capsule.blend -P tools/blender/export-capsule.py -- assets/items/capsule.bin
# Its parts for src/kit/capsule-model.js, in metres, each about its own foot (0, 0, 0): shell, seams, wheel and globe (the emblems), pod and
# pod-light. The front, -Y here, is -z in the game, the way its camera looks from.
import bpy, os, sys
from mathutils import Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack import Pack, add_mesh

OUT = sys.argv[sys.argv.index('--') + 1]
PARTS = {'Capsule_Shell': 'shell', 'Capsule_Seams': 'seams', 'Emblem_Wheel': 'wheel', 'Emblem_Globe': 'globe', 'Pod_Base': 'pod', 'Pod_Glow': 'pod-light'}
D = bpy.data
for name in PARTS:
    D.objects[name].hide_viewport = False
for handle in ('Capsule', 'CapsulePod'):
    D.objects[handle].matrix_world = Matrix()
bpy.context.view_layer.update()
deps, pack = bpy.context.evaluated_depsgraph_get(), Pack()
for name, part in PARTS.items():
    add_mesh(pack, D.objects[name], part, D.objects[name].matrix_world, deps)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
pack.write(OUT)
