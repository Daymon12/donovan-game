# Build the editable chicken coop and its game export in a fresh Blender scene.
from math import atan2, pi
from pathlib import Path
import sys

import bmesh
import bpy
from mathutils import Vector

output = Path(sys.argv[sys.argv.index("--") + 1])
output.mkdir(parents=True, exist_ok=True)
blend_path = output / "chicken-coop.blend"
glb_path = output / "chicken-coop.glb"
preview_path = output / "chicken-coop-preview.png"
if any(path.exists() for path in (blend_path, glb_path, preview_path)):
    raise RuntimeError("The coop destination already contains an asset.")

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = "Chicken Coop"
scene.unit_settings.system = "METRIC"
asset = bpy.data.collections.new("Chicken Coop")
scene.collection.children.link(asset)
studio = bpy.data.collections.new("Preview")
scene.collection.children.link(studio)

def move_to(obj, collection):
    collection.objects.link(obj)
    for original in tuple(obj.users_collection):
        if original != collection:
            original.objects.unlink(obj)

def empty(name, location):
    obj = bpy.data.objects.new(name, None)
    asset.objects.link(obj)
    obj.location = location
    obj.empty_display_size = .12
    return obj

root = empty("Chicken_Coop", (0, 0, 0))
hatch = empty("Egg_Hatch_Hinge", (1.093, .19, .98))
hatch.parent = root

def linear(v):
    return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4

def material(name, hex_value, roughness=.79, metallic=0):
    rgb = [linear(int(hex_value[i:i+2], 16)/255) for i in (0,2,4)]
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = mat.diffuse_color
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat

red = material("Oxide red | siding", "A94E40")
red_light = material("Faded red | siding", "B9624D")
red_dark = material("Deep red | siding", "953F36")
trim = material("Warm cream | painted trim", "D6BA8A")
grain = material("Honey brown | cut timber", "96673F")
wood = material("Dark timber | structure", "674934")
roof = material("Blue charcoal | roof", "344A4F", .74)
seam = material("Slate | folded roof trim", "506265", .66, .10)
iron = material("Dark iron | fittings", "424244", .58, .28)
interior = material("Dark wood | interior", "44312A")
ochre = material("Straw | nest", "C09653")
egg_mat = material("Warm ivory | egg", "EFDDAB", .63)

def finish(obj, mat, edge, parent):
    move_to(obj, asset)
    obj.parent = parent
    obj.data.materials.append(mat)
    if edge:
        bevel = obj.modifiers.new("Soft edges", "BEVEL")
        bevel.width = edge
        bevel.segments = 1
        bevel.affect = "EDGES"
        normals = obj.modifiers.new("Weighted faces", "WEIGHTED_NORMAL")
        normals.keep_sharp = True
    return obj

def box(name, at, dims, mat, edge=.009, rotation=(0,0,0), parent=root):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.rotation_euler = rotation
    return finish(obj, mat, edge, parent)

def beam(name, a, b, width, depth, mat, edge=.008, parent=root):
    a,b = Vector(a),Vector(b)
    d = b - a
    rotation = d.to_track_quat("Z","Y").to_euler()
    return box(name, (a+b)*.5, (width,depth,d.length), mat, edge, rotation, parent)

def prism(name, points, y0, y1, mat):
    count = len(points)
    verts = [(x,y,z) for y in (y0,y1) for x,z in points]
    faces = [tuple(range(count)), tuple(reversed(range(count,count*2)))]
    faces.extend((i,(i+1)%count,(i+1)%count+count,i+count) for i in range(count))
    data=bpy.data.meshes.new(name)
    data.from_pydata(verts,[],faces)
    bm=bmesh.new()
    bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(data)
    bm.free()
    obj=bpy.data.objects.new(name,data)
    asset.objects.link(obj)
    obj.parent=root
    data.materials.append(mat)
    return obj

def cylinder(name, at, radius, depth, mat, vertices=8, rotation=(0,0,0), parent=root):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices,radius=radius,depth=depth,location=at,rotation=rotation)
    obj=bpy.context.object
    obj.name=name
    return finish(obj,mat,min(.004, radius*.15),parent)

# The 2.17 x 1.52 m walls match the existing pen blockout. The front faces -Y
# in the artist file and maps to the current pen's entrance when exported.
half_width, half_depth = 1.085, .76
front_y, back_y = -.720, .720
wall_bottom, eaves, ridge = .105, 1.23, 1.86
opening_half, opening_top = .36, .87
box("Base | sill", (0,0,.078), (2.17,1.52,.125), wood,.022)
box("Interior floor", (0,0,.143), (2.04,1.40,.061), grain,.010)
for x in (-.91,.91):
    for y in (-.602,.602):
        box("Foot | timber block", (x,y,.051),(.26,.25,.102),wood,.016)
box("Interior wall",(-1.055,0,.684),(.070,1.42,1.095),interior,.008)
for a,b in ((-.710,-.136),(.516,.710)):
    box("Hatch side | inner wall",(1.055,(a+b)*.5,.684),(.070,b-a,1.095),interior,.008)
for a,b in ((.136,.487),(.958,1.232)):
    box("Hatch side | inner wall",(1.055,.190,(a+b)*.5),(.070,.652,b-a),interior,.008)
box("Interior rear wall",(0,.689,.684),(2.04,.073,1.095),interior,.008)
for x in (-.727,.727):
    box("Interior entrance wall",(x,-.686,.684),(.713,.100,1.095),interior,.008)
box("Interior header",(0,-.688,(opening_top+eaves)*.5),(.74,.100,eaves-opening_top),interior,.008)

course = (eaves - wall_bottom) / 7
for i in range(7):
    z = wall_bottom+(i+.5)*course
    mat=(red,red_light,red,red_dark,red,red_light,red)[i]
    box("Side | clapboard",(-1.058,0,z),(.047,1.445,course-.006),mat,.007)
    low,high=z-course*.5+.003,z+course*.5-.003
    if high<=.487 or low>=.958:
        box("Hatch side | clapboard",(1.058,0,z),(.047,1.445,course-.006),mat,.007)
    else:
        for a,b in ((-.7225,-.136),(.516,.7225)):
            box("Hatch side | clapboard around hatch",(1.058,(a+b)*.5,z),(.047,b-a,course-.006),mat,.007)
        for a,b in ((low,min(high,.487)),(max(low,.958),high)):
            if b-a>.004:
                box("Hatch side | header or sill board",(1.058,.190,(a+b)*.5),(.047,.652,b-a),mat,.006)
    box("Rear | clapboard",(0,back_y,z),(2.118,.043,course-.006),mat,.007)
    cell_low, cell_high = z-course*.5+.003, z+course*.5-.003
    if cell_low>=opening_top:
        box("Front | clapboard",(0,front_y,z),(2.118,.043,course-.006),mat,.007)
    else:
        for sign in (-1,1):
            width=1.059-opening_half
            box("Front | clapboard around door",(sign*(opening_half+width*.5),front_y,z),
                (width,.043,course-.006),mat,.007)
        if cell_high>opening_top+.006:
            box("Front | plank over entrance",(0,front_y,(opening_top+cell_high)*.5),
                (2*opening_half,.043,cell_high-opening_top),mat,.005)

for y, sign in ((front_y,-1),(back_y,1)):
    prism("Gable wood", [(-half_width,eaves),(half_width,eaves),(0,ridge)], y-.024,y+.024,red_dark)
    for i in range(5):
        bottom=eaves + i * (ridge-eaves)/5
        top=min(ridge, bottom+(ridge-eaves)/5-.005)
        a=half_width*(ridge-bottom)/(ridge-eaves)
        b=half_width*(ridge-top)/(ridge-eaves)
        prism("Gable | tapered clapboard", [(-a,bottom),(a,bottom),(b,top),(-b,top)], 
              y+sign*.018,y+sign*.038, red if i%2 else red_light)

for y in (front_y,back_y):
    for sign in (-1,1):
        box("Cream corner stile",(sign*1.045,y,.677),(.094,.090,1.14),trim,.012)
for sign in (-1,1):
    box("Door | jamb",(sign*(opening_half+.029),-.759,.498),(.075,.085,.765),trim,.011)
box("Door | lintel",(0,-.758,.907),(.866,.093,.087),trim,.013)
box("Door | low threshold",(0,-.746,.117),(.77,.090,.092),grain,.013)
box("Door | front step",(0,-.813,.041),(.79,.167,.080),wood,.017)
box("Door | shadow baffle",(0,.512,.52),(1.26,.055,.92),interior,.006)
beam("Interior | perch",(-.84,.30,.44),(.85,.30,.44),.055,.054,grain,.009)

# Chamfered metal roof with raised seams, ridge cap and visible pale fascia.
run, rise = 1.185, .660
roof_center_z = ridge - rise*.5 + .045
for sign in (-1,1):
    angle = -sign*atan2(rise,run)
    length = (run**2+rise**2)**.5
    box("Roof | panel",(sign*run*.5,0,roof_center_z),(length,1.715,.083),roof,.016,(0,-angle,0))
    for y in (-.798,-.397,0,.397,.798):
        box("Roof | standing seam",(sign*run*.5,y,roof_center_z+.052),
            (length-.048,.027,.029),seam,.006,(0,-angle,0))
    for y in (-.850,.850):
        beam("Roof | raked fascia",(0,y,ridge+.046),(sign*run,y,ridge-rise+.043),.069,.048,trim,.008)
    box("Roof | eave drip rail",(sign*1.176,0,ridge-rise+.050),(.050,1.734,.068),seam,.010)
box("Roof | ridge cap",(0,0,ridge+.099),(.137,1.741,.071),seam,.024)

# Front ventilation, inset slats and two simple fasteners.
box("Gable | inset vent frame",(0,-.769,1.372),(.430,.059,.212),trim,.017)
box("Gable | vent shadow",(0,-.801,1.372),(.342,.012,.152),interior,.006)
for i in range(3):
    box("Gable | vent slat",(0,-.813,1.327+i*.044),(.333,.026,.022),wood,.005,(.18,0,0))
for x in (-.182,.182):
    cylinder("Gable | frame pin",(x,-.798,1.372),.012,.012,iron,7,(pi/2,0,0))

# Side hatch pivots out on its upper hinge. Keep its parts editable and
# export them as a dedicated group alongside the static coop shell.
for y in (-.181,.561):
    box("Egg hatch | trim stile",(1.101,y,.709),(.062,.085,.543),trim,.012)
for z in (.438,.982):
    box("Egg hatch | horizontal trim",(1.102,.190,z),(.064,.817,.065),trim,.010)
for i in range(3):
    z = -.100 - .158*i
    box("Egg hatch | door plank",(.063,0,z),(.057,.687,.153),
        (red,red_light,red_dark)[i],.011,parent=hatch)
for y in (-.292,.292):
    box("Egg hatch | stile",(.103,y,-.257),(.036,.050,.458),wood,.007,parent=hatch)
    cylinder("Egg hatch | hinge barrel",(.049,y,0),.026,.132,iron,10,(pi/2,0,0),hatch)
box("Egg hatch | latch strap",(.110,.016,-.369),(.029,.042,.170),iron,.006,parent=hatch)
cylinder("Egg hatch | latch button",(.135,.016,-.391),.035,.028,iron,10,(0,pi/2,0),hatch)
box("Egg hatch | cill",(1.110,.19,.389),(.111,.870,.056),trim,.011)

# A small nest and eggs sit inside, behind the entrance silhouette.
for i in range(9):
    x=(-.30+i*.075)
    beam("Nest | bundled straw",(x,-.005,.196),(x+.022,.298,.235),.052,.047,ochre,.008)
for x,y in ((-.20,.24),(.10,.20)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=1, location=(x,y,.268))
    egg=bpy.context.object
    egg.name="Nest | egg"
    egg.scale=(.055,.047,.073)
    finish(egg,egg_mat,0,root)
    for poly in egg.data.polygons:
        poly.use_smooth=True

# Export joined geometry evaluated from the editable source so the GLB has
# one body and one rigid hinged hatch, with their material assignments.
def baked_group(name, parent, source_objects):
    bpy.context.view_layer.update()
    eval_graph=bpy.context.evaluated_depsgraph_get()
    baked=[]
    for source in source_objects:
        evaluated=source.evaluated_get(eval_graph)
        mesh=bpy.data.meshes.new_from_object(evaluated,depsgraph=eval_graph)
        mesh.transform(parent.matrix_world.inverted() @ source.matrix_world)
        obj=bpy.data.objects.new(name,mesh)
        asset.objects.link(obj)
        baked.append(obj)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in baked:
        obj.select_set(True)
    bpy.context.view_layer.objects.active=baked[0]
    bpy.ops.object.join()
    merged=bpy.context.object
    merged.name=name
    merged.data.name=name
    merged.parent=parent
    return merged

body_inputs=[o for o in asset.objects if o.type=="MESH" and o.parent==root]
hatch_inputs=[o for o in asset.objects if o.type=="MESH" and o.parent==hatch]
body_mesh=baked_group("Coop_Body",root,body_inputs)
hatch_mesh=baked_group("Egg_Hatch",hatch,hatch_inputs)
bpy.ops.object.select_all(action="DESELECT")
for o in (root,body_mesh,hatch,hatch_mesh):
    o.select_set(True)
# Match the existing pen's front (-Z in the browser) while keeping the
# Blender file's authored entrance facing -Y.
root.rotation_euler.z=pi
bpy.context.view_layer.update()
bpy.ops.export_scene.gltf(filepath=str(glb_path),export_format="GLB",use_selection=True,export_yup=True)
root.rotation_euler.z=0
for o in (body_mesh,hatch_mesh):
    mesh=o.data
    bpy.data.objects.remove(o,do_unlink=True)
    bpy.data.meshes.remove(mesh)

def target(obj, point):
    obj.rotation_euler=(Vector(point)-obj.location).to_track_quat("-Z","Y").to_euler()

camera_data=bpy.data.cameras.new("Coop overview")
camera=bpy.data.objects.new("Coop overview",camera_data)
studio.objects.link(camera)
camera.location=(4.2,-6.5,3.55)
target(camera,(0,-.035,.94))
camera_data.type="ORTHO"
camera_data.ortho_scale=3.82
scene.camera=camera
def light(name, at, power, size, tint):
    data=bpy.data.lights.new(name,"AREA")
    data.energy=power
    data.size=size
    data.color=tint
    obj=bpy.data.objects.new(name,data)
    studio.objects.link(obj)
    obj.location=at
    target(obj,(0,0,.78))
light("Warm key",(-3,-4,5),490,4.0,(1,.89,.75))
light("Diffuse fill",(4,-1,3),280,3.6,(.78,.86,1))
light("Soft rim",(1.5,4,4.5),470,3.5,(1,.89,.75))
world=bpy.data.worlds.new("Neutral studio")
scene.world=world
world.use_nodes=True
background=world.node_tree.nodes.get("Background")
background.inputs[0].default_value=(.31,.34,.42,1)
background.inputs[1].default_value=.48
ground_mat=material("Preview ground | desaturated pasture","647450")
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.007))
ground=bpy.context.object
ground.name="Preview floor"
move_to(ground,studio)
ground.data.materials.append(ground_mat)
scene.render.engine="CYCLES"
scene.cycles.samples=24
scene.cycles.use_denoising=True
scene.render.resolution_x=1200
scene.render.resolution_y=1040
scene.render.resolution_percentage=100
scene.view_settings.view_transform="Filmic"
scene.render.filepath=str(preview_path)
bpy.ops.object.select_all(action="DESELECT")
bpy.context.view_layer.objects.active=None
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=="VIEW_3D":
            view=area.spaces.active
            view.shading.type="SOLID"
            view.shading.color_type="MATERIAL"
            view.overlay.show_floor=False
            view.overlay.show_axis_x=False
            view.overlay.show_axis_y=False
            view.overlay.show_extras=False
            view.region_3d.view_location=(0,0,.94)
            view.region_3d.view_rotation=camera.rotation_euler.to_quaternion()
            view.region_3d.view_distance=4.8
            view.region_3d.view_perspective="ORTHO"
ground.hide_set(True)
root["Wall footprint metres"]="2.17 × 1.52"
root["Entrance clear opening metres"]="0.72 × 0.71 above sill"
bpy.ops.wm.save_as_mainfile(filepath=str(blend_path),check_existing=False)
ground.hide_set(False)
bpy.ops.render.render(write_still=True)
print("COOP MODEL VERIFIED",len(body_inputs),len(hatch_inputs))

