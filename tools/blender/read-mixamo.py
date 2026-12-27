# Reads Mixamo movements (.fbx, 30 a second) into plain numbers for tools/blender/zombie-moves.py: each bone's turn and place in the world at
# each moment (R, P) and standing with the arms out (rr, rp), y up and facing +z as in the game's files.
# blender -b --python tools/blender/read-mixamo.py -- <folder of .fbx> <folder for the numbers>
import glob, os, sys
import bpy
import numpy as np
d,out=sys.argv[-2:]; C=np.array([[1,0,0],[0,0,1],[0,-1,0]],float)
N=['Hips','Spine','Spine1','Spine2','Neck','Head']+[s+p for s in('Left','Right') for p in('Shoulder','Arm','ForeArm','Hand','UpLeg','Leg','Foot','ToeBase')]
def norm(m): m=np.array(m.to_3x3()); return m/np.linalg.norm(m,axis=0)
for f in sorted(glob.glob(d+'/*.fbx')):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=f)
    arm=next(o for o in bpy.data.objects if o.type=='ARMATURE'); W=arm.matrix_world; key={n:next(b.name for b in arm.data.bones if b.name.split(':')[-1]==n) for n in N}
    base=os.path.splitext(os.path.basename(f))[0].replace(' ','-').replace('(','').replace(')',''); rr=np.array([C@norm(W@arm.data.bones[key[n]].matrix_local) for n in N]); rp=np.array([C@np.array(W@arm.data.bones[key[n]].head_local) for n in N])
    a=max(bpy.data.actions,key=lambda a:a.frame_range[1]); fr=range(int(a.frame_range[0]),int(a.frame_range[1])+1); R=[];P=[]
    for k in fr:
        bpy.context.scene.frame_set(k); R.append([C@norm(W@arm.pose.bones[key[n]].matrix) for n in N]); P.append([C@np.array(W@arm.pose.bones[key[n]].head) for n in N])
    np.savez(out+'/'+base+'.npz',R=np.array(R),P=np.array(P),rr=rr,rp=rp,names=N); print('#',base,len(R),rp[0].round(2),rp[N.index('LeftFoot')].round(3),rp[N.index('LeftHand')].round(2),np.array(P)[0,0].round(2))
