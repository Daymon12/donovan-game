# Gives the player his dodge, the clip Kid_Roll, from a Mixamo roll. Two steps, the first in Blender, the second plain Python with numpy:
#   blender -b --factory-startup -P tools/blender/add-roll.py -- "blender/mixamo/kid-roll/Stand To Roll.fbx" roll.json
#   python tools/blender/add-roll.py assets/characters/street-raider.glb roll.json out.glb
# He rolls on the spot, facing ahead: the game moves him (kit/walker.js) by how far the clip had come, printed at the end for
# ROLL.travel in kit/kid-moves.js. The jetpack on his back never goes into the floor: he is lifted over it. Run on a file that has the
# clip already, it is made anew.
import json
import struct
import sys

NAME, FIRST, LAST, FPS = 'Kid_Roll', 14, 72, 30  # (the frames of the Mixamo clip that are used)
UP = 57  # (he is on his feet again: the rest he only stands, while the clip fades out)
MAP = {'Hips': 'Hips', 'Spine': 'Spine', 'Chest': 'Spine2', 'Neck': 'Neck', 'Head': 'Head'}
for a, b in (('L', 'Left'), ('R', 'Right')):
    MAP.update({f'{n}.{a}': b + o for n, o in dict(Shoulder='Shoulder', UpperArm='Arm', LowerArm='ForeArm', Hand='Hand',
                UpperLeg='UpLeg', LowerLeg='Leg', Foot='Foot').items()})
ENDS = {'UpperArm': 'LowerArm', 'LowerArm': 'Hand', 'UpperLeg': 'LowerLeg', 'LowerLeg': 'Foot'}


def read_fbx(source, out):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=source)
    rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    rig.animation_data.action = next(a for a in bpy.data.actions if 'mixamo.com' in a.name)
    bones = {b.name.split(':')[-1]: b for b in rig.pose.bones}

    # (Blender's z up to the game file's y up)
    def place(m):
        t, q = m.to_translation(), m.to_quaternion()
        return [[t.x, t.z, -t.y], [q.x, q.z, -q.y, q.w]]
    rest = {o: place(rig.matrix_world @ bones[o].bone.matrix_local) for o in MAP.values()}
    frames = []
    for f in range(FIRST, LAST + 1):
        bpy.context.scene.frame_set(f)
        frames.append({o: place(rig.matrix_world @ bones[o].matrix) for o in MAP.values()})
    json.dump({'rest': rest, 'frames': frames}, open(out, 'w'))


def add_clip(source, roll, out):
    import numpy as np
    raw = open(source, 'rb').read()
    n = struct.unpack('<I', raw[12:16])[0]
    j, body = json.loads(raw[20:20 + n]), bytearray(raw[28 + n:])
    roll, nodes = json.load(open(roll)), j['nodes']
    ids = {x['name']: i for i, x in enumerate(nodes)}
    up = {c: i for i, x in enumerate(nodes) for c in x.get('children', [])}
    unit = lambda v: v / np.linalg.norm(v)
    inv = lambda q: np.array([-q[0], -q[1], -q[2], q[3]])

    def mul(a, b):
        return np.array([*(a[3] * b[:3] + b[3] * a[:3] + np.cross(a[:3], b[:3])), a[3] * b[3] - a[:3] @ b[:3]])

    def spin(q, v):
        t = 2 * np.cross(q[:3], v)
        return v + q[3] * t + np.cross(q[:3], t)

    def world(pose):
        seen = {}

        def of(i):
            if i not in seen:
                p = np.array(pose.get((i, 'translation'), nodes[i].get('translation', [0, 0, 0])), float)
                q = np.array(pose.get((i, 'rotation'), nodes[i].get('rotation', [0, 0, 0, 1])), float)
                if i in up:
                    P, Q = of(up[i])
                    p, q = P + spin(Q, p), mul(Q, q)
                seen[i] = (p, q)
            return seen[i]
        return {i: of(i) for i in range(len(nodes))}

    def data(i):
        a = j['accessors'][i]
        v, kind = j['bufferViews'][a['bufferView']], {5121: 'u1', 5123: '<u2', 5126: '<f4'}[a['componentType']]
        w = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
        at, size = v.get('byteOffset', 0) + a.get('byteOffset', 0), np.dtype(kind).itemsize
        step = v.get('byteStride', w * size)
        return np.stack([np.frombuffer(body, kind, w, at + k * step) for k in range(a['count'])])

    his, theirs = world({}), {o: (np.array(p), np.array(q)) for o, (p, q) in roll['rest'].items()}

    def lean(name):  # (how far his bone's own resting line is off theirs)
        base, side = name.split('.')[0], name[-2:]
        if base == 'Hand':
            return lean('LowerArm' + side)
        if base not in ENDS:
            return np.array([0, 0, 0, 1.])
        a = unit(his[ids[ENDS[base] + side]][0] - his[ids[name]][0])
        b = unit(theirs[MAP[ENDS[base] + side]][0] - theirs[MAP[name]][0])
        return unit(np.array([*np.cross(a, b), 1 + a @ b]))

    lean_of, hips = {m: lean(m) for m in MAP}, ids['Hips']
    size = his[hips][0][1] / theirs['Hips'][0][1]
    stand = next(a for a in j['animations'] if a['name'] == 'Kid_Stand')
    still = {(c['target']['node'], c['target']['path']): data(stand['samplers'][c['sampler']]['output'])[0].astype(float)
             for c in stand['channels']}  # (his fingers, and all else the roll says nothing of)
    skins = []
    for name in ('StreetRaider2_Near', 'StreetRaider2_Jetpack_Near', 'StreetRaider2_ArmDevice_Near'):
        for p in j['meshes'][nodes[ids[name]]['mesh']]['primitives']:
            a = p['attributes']
            weights = data(a['WEIGHTS_0']).astype(float)
            weights /= weights.sum(1, keepdims=True)
            skins.append((data(a['POSITION']).astype(float), data(a['JOINTS_0']), weights))
    joints = j['skins'][0]['joints']
    bind = data(j['skins'][0]['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1).astype(float)

    def lowest(pose):
        w, mats = world(pose), []
        for joint, b in zip(joints, bind):
            p, q = w[joint]
            m = np.eye(4)
            m[:3, :3] = np.stack([spin(q, e) for e in np.eye(3)], 1)
            m[:3, 3] = p
            mats.append((m @ b)[1])
        rows = np.array(mats)
        return min((np.einsum('vk,vkc,vc->v', wt, rows[jt], np.c_[at, np.ones(len(at))])).min() for at, jt, wt in skins)

    poses, gone, floor = [], [], lowest({})
    for f in roll['frames']:
        pose, shift = dict(still), (np.array(f['Hips'][0]) - theirs['Hips'][0]) * size
        gone.append(shift[2])
        pose[hips, 'translation'] = np.array(nodes[hips]['translation'], float) + [0, shift[1], 0]
        for name, o in MAP.items():
            turn = mul(np.array(f[o][1]), inv(theirs[o][1]))
            want = mul(mul(turn, lean_of[name]), his[ids[name]][1])
            pose[ids[name], 'rotation'] = unit(mul(inv(world(pose)[up[ids[name]]][1]), want))
        poses.append(pose)
    sunk = np.array([max(0, floor - lowest(p)) for p in poses])
    wide = np.array([sunk[max(0, i - 2):i + 3].max() for i in range(len(sunk))])
    lift = np.array([np.pad(wide, 2, 'edge')[i:i + 5].mean() for i in range(len(wide))])
    for pose, by in zip(poses, lift):
        pose[hips, 'translation'] = pose[hips, 'translation'] + [0, by, 0]

    def accessor(values, kind, bounds=False):
        values = np.asarray(values, '<f4')
        body.extend(b'\0' * (-len(body) % 4))
        j['bufferViews'].append({'buffer': 0, 'byteOffset': len(body), 'byteLength': values.nbytes})
        body.extend(values.tobytes())
        a = {'bufferView': len(j['bufferViews']) - 1, 'componentType': 5126, 'count': len(values), 'type': kind}
        if bounds:
            a.update(min=[float(values.min())], max=[float(values.max())])
        j['accessors'].append(a)
        return len(j['accessors']) - 1

    clip = {'name': NAME, 'channels': [], 'samplers': []}
    times = accessor(np.arange(len(poses))[:, None] / FPS, 'SCALAR', True)
    ends = accessor([[0], [(len(poses) - 1) / FPS]], 'SCALAR', True)
    for node, path in still:
        values = np.array([p[node, path] for p in poses])
        if path == 'rotation':
            for k in range(1, len(values)):
                if values[k] @ values[k - 1] < 0:
                    values[k] = -values[k]
        fixed = np.ptp(values, axis=0).max() < 1e-5
        kind = 'VEC4' if path == 'rotation' else 'VEC3'
        clip['samplers'].append({'input': ends if fixed else times, 'interpolation': 'LINEAR', 'output': accessor(values[[0, -1]] if fixed else values, kind)})
        clip['channels'].append({'sampler': len(clip['samplers']) - 1, 'target': {'node': node, 'path': path}})
    j['animations'] = [a for a in j['animations'] if a['name'] != NAME] + [clip]
    body.extend(b'\0' * (-len(body) % 4))
    j['buffers'] = [{'byteLength': len(body)}]
    text = json.dumps(j, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    open(out, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(body)) + struct.pack('<I4s', len(text), b'JSON') + text
                          + struct.pack('<I4s', len(body), b'BIN\0') + bytes(body))
    until = UP - FIRST
    way = np.maximum.accumulate((np.array(gone[:until + 1]) - gone[0]) / (gone[until] - gone[0]))
    print('clip ms', (len(poses) - 1) * 1000 / FPS, 'on his feet at ms', until * 1000 / FPS, 'ground (game units)', round((gone[until] - gone[0]) * 60.8 / 1.65, 1))
    print('lifted at most (m)', round(lift.max(), 3), 'lowest now', [round(lowest(p) - floor, 3) for p in poses[::6]])
    print('travel', [round(float(np.interp(k / 10 * until, range(until + 1), way)), 3) for k in range(11)])
    print(out, (28 + len(text) + len(body)) // 1024, 'KB')


if '--' in sys.argv:
    read_fbx(*sys.argv[sys.argv.index('--') + 1:])
else:
    add_clip(*sys.argv[1:4])
