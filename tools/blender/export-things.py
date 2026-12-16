# Blender things export (S406, S413): run inside Blender with the farm map open, with export-map.py and export-ground.py. It writes
# assets/maps/chicken-planet-things.json for src/modes/farm/land.js: every tree in the Trees collection and every rock in the Rocks
# collection where they stand, as the game's own models sized to match (a pine is 0.92 of its size tall; a rock about 24 units
# wide a size), and where the farm's own things stand (PLACES: barn, pen, dock...), in the game's axes as export-map.py says:
# the game's x is Blender's -x and its z Blender's -y (the farm came into Blender turned round). Nothing in the .blend changes.
import bpy, json, os, math

# (written beside this script's own game folder: run it from its file, with runpy.run_path(path) or blender --python, not pasted in)
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'maps', 'chicken-planet-things.json')
TREE_TALL, ROCK_WIDE = 0.92, 24.0
PLACES = ('barn', 'pen', 'school', 'military', 'storage', 'workbench', 'dock', 'ship', 'jeep', 'tractor', 'trailer')


def spot(obj):
    p = obj.matrix_world.translation
    return round(-p.x, 1), round(-p.y, 1)


def export():
    bpy.context.view_layer.update()
    trees = [[*spot(o), round(o.dimensions.z / TREE_TALL, 1)] for o in bpy.data.collections['Trees'].all_objects if o.type == 'MESH']
    rocks = [[*spot(o), round(max(o.dimensions.x, o.dimensions.y) / ROCK_WIDE, 2)]
             for o in bpy.data.collections['Rocks'].all_objects if o.type == 'MESH']
    places = {}
    for name in PLACES:
        obj = bpy.data.objects.get(name)
        if obj:  # (turned round with the map: a Blender turn about z is the same turn in the game, half a circle on)
            places[name] = [*spot(obj), round((obj.matrix_world.to_euler().z + math.pi) % (2 * math.pi), 3), round(obj.scale.x, 3)]
    with open(OUT, 'w') as fh:
        json.dump({'trees': trees, 'rocks': rocks, 'places': places}, fh, separators=(',', ':'))
    print(f'things: {len(trees)} trees, {len(rocks)} rocks, places {sorted(places)} to {OUT}')


export()
