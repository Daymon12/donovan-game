MIXAMO -> BLENDER -> SPACE CHICKENS

Prepared upload files
  rebuild/assets/characters/mixamo/kid-Tpose.fbx
    The kid (the main character, from assets/characters/kid.blend) in T-pose, one mesh, no rig: upload this
    one and let Mixamo place its markers (chin, wrists, elbows, knees, groin; No Fingers).
  rebuild/assets/characters/mixamo/frontier-explorer-upload.fbx
    This is the current rigged explorer in neutral T-pose, ready to try uploading.
  rebuild/assets/characters/mixamo/frontier-explorer-body-Tpose.fbx
    Simpler unrigged body without helmet/pack/scanner, if auto-rigging is needed.

1. Sign in at https://www.mixamo.com/ with your Adobe account.
   Choose Upload Character and select frontier-explorer-upload.fbx. Mixamo
   supports uploaded rigged FBX characters and maps their skeletons. This
   specific rig has not yet been tested against the online service.
   If it cannot map the rig, use the body-Tpose file and place the requested
   wrist/elbow/knee/groin markers. Use No Fingers if offered for the mitten hands.

2. Pick an animation and preview it. For walking/running, select In Place
   when offered: the game's walker moves the character across the terrain;
   the clip should move his limbs without moving him away from his player root.

3. Download as FBX Binary, Without Skin, 30 fps. Retain a With Skin/T-pose
   download if you used Mixamo to generate a new skeleton: it is the reference
   for retargeting later animation-only downloads. Download settings depend
   on the chosen animation. Keep the same character selected for later clips.

4. Save the downloaded source FBX files here, with descriptive names:
   rebuild/assets/characters/mixamo/walk.fbx
   rebuild/assets/characters/mixamo/run.fbx
   rebuild/assets/characters/mixamo/jump.fbx
   These are source files; the browser game does not play FBX files directly.

5. In Blender, import an animation FBX alongside the current explorer. Transfer
   the motion onto Explorer_Rig, retargeting bone rotations/proportions if
   necessary, and bake a named Action. Matching mixamorig: names alone does
   not guarantee compatible rest orientations. Verify feet, hands and jetpack.
   Keep the current character's meshes, face, scanner, helmet and all other
   clips. Names used by the game include Explorer_Idle, Explorer_Walk_InPlace,
   Explorer_Wave and Explorer_Scan. A new clip can have a new explicit name.

6. Export the character, rig and named clips as one binary glTF (.glb), keeping
   Scanner_Emitter and material colors. Update the live runtime file:
   rebuild/assets/characters/frontier-explorer.glb
   Save the editable source as frontier-explorer.blend beside it.

7. Wire the named clip to a game state in rebuild/src/kit/explorer.js: walk,
   idle, jump, greeting, etc. The controller decides loops, interruptions and
   when to return to idle. Regenerate the offline list with
   node tools/offline.cjs, run checks, refresh the game and verify actual motion.

The folder is prepared. Download the desired FBX files into it; those can then
be imported and integrated through Blender MCP. No Mixamo upload has been made
as part of the face and scanner changes.

References
https://helpx.adobe.com/creative-cloud/help/mixamo-rigging-animation.html
https://helpx.adobe.com/creative-cloud/help/animate-characters-mixamo.html
https://www.cs.umd.edu/class/spring2019/cmsc425/handouts/CMSC425Mixamo.pdf
