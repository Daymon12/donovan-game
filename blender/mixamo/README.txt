MIXAMO -> BLENDER -> SPACE CHICKENS

Cruiser Kid is the only character. The game plays assets/characters/cruiser-kid.glb. Its source is the
owner's file "Cruiser Kid - Aiming - Chest Recoil.blend" (his outfit, scanner, blaster and aiming); tools/blender/export-kid.py makes the
model from a COPY of it, and can save the prepared file too (blender/cruiser-kid-aiming.blend). blender/cruiser-kid.blend is the earlier look.

1. Upload cruiser-kid-Tpose.fbx (one mesh, T-pose, no rig, the size the game uses) at https://www.mixamo.com/ and place the
   markers (chin, wrists, elbows, knees, groin; No Fingers). Do not upload an export of Cruiser.blend: that is the bike-riding
   copy, in many pieces on its own small riding rig.
2. Pick an animation. Tick In Place for anything that walks or runs: the game moves him, the clip only moves his limbs.
3. Download as FBX Binary, Without Skin, 30 fps. Keep the same character for later clips.
4. Save the FBX in this folder with a plain name (strafe-left.fbx).
5. In Blender, open his file, import the FBX and bake its motion onto Kid_Rig as a named action on its own NLA track
   (as Kid_Walk and Kid_Run are). Matching mixamorig: names do not promise matching rest poses: check his feet, hands and jetpack.
6. Save, then export from a copy: blender -b copy.blend -P tools/blender/export-kid.py -- assets/characters/cruiser-kid.glb
   (NLA tracks and shape keys on, vertex colours off: old paint on a mesh reddened his face). Kid_Aim in the model is his held aiming
   pose and one shot's kick, taken from frames 44 to 53 of the owner's scene.
   With ride.json as its last argument, export-kid.py also gives him the cruiser's clips (Kid_Ride...). Make it, and the bike's own
   assets/vehicles/cruiser.glb, from a copy of blender/Cruiser.blend: blender -b copy.blend -P tools/blender/export-cruiser.py --
   assets/vehicles/cruiser.glb ride.json. Export the kid with it every time, or he loses them.
7. Name the clip in src/kit/explorer.js, run node tools/offline.cjs and the checks, and look at him moving in the game.
