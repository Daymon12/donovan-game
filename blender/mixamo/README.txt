MIXAMO -> BLENDER -> SPACE CHICKENS

Cruiser Kid is the only character. His editable source is blender/cruiser-kid.blend; the game plays assets/characters/cruiser-kid.glb.

1. Upload cruiser-kid-Tpose.fbx (one mesh, T-pose, no rig, the size the game uses) at https://www.mixamo.com/ and place the
   markers (chin, wrists, elbows, knees, groin; No Fingers). Do not upload an export of Cruiser.blend: that is the bike-riding
   copy, in many pieces on its own small riding rig.
2. Pick an animation. Tick In Place for anything that walks or runs: the game moves him, the clip only moves his limbs.
3. Download as FBX Binary, Without Skin, 30 fps. Keep the same character for later clips.
4. Save the FBX in this folder with a plain name (strafe-left.fbx).
5. In Blender, open cruiser-kid.blend, import the FBX and bake its motion onto Kid_Rig as a named action on its own NLA track
   (as Kid_Walk and Kid_Run are). Matching mixamorig: names do not promise matching rest poses: check his feet, hands and jetpack.
6. Export to assets/characters/cruiser-kid.glb: the rig, body, face, eyes, wrist scanner, Scanner_Emitter and both Jet_Nozzle empties selected, NLA
   tracks and shape keys on, vertex colours off (old paint on a mesh reddened his face).
7. Name the clip in src/kit/explorer.js, run node tools/offline.cjs and the checks, and look at him moving in the game.
