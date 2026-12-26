# Makes the player's file from the Street Raider's phone model: python tools/blender/kid-into-game.py <street-raider.glb> <cruiser-kid.glb> <out.glb>
# (plain Python with numpy, no Blender). It keeps his close-up meshes, the rifle and the ball, and gives him:
#   - the first kid's moves (walking, turning, waving, aiming the device, riding), turned onto his own bones; riding and the arm that
#     holds the device also reach the same spots, so his hands stay on the bars and his feet on the pegs;
#   - the rifle's own walks and runs, each started on the same foot as the plain ones, so they blend (kit/kid-moves.js);
#   - Scanner_Emitter at the front of the device on his arm, and Jet_Nozzle_Left and _Right under the jetpack.
import json
import struct
import sys
import numpy as np

SRC, OLD, OUT = sys.argv[1:4]
FPS, S = 30, 1.65 / 3.075  # (S: the first kid's units in his metres; both stand 60.8 tall in the game)
MAP = {'Hips': 'Hips', 'Spine': 'Spine', 'Chest': 'Spine2', 'Neck': 'Neck', 'Head': 'Head'}
for a, b in (('L', 'Left'), ('R', 'Right')):
    MAP.update({f'{n}.{a}': b + o for n, o in dict(Shoulder='Shoulder', UpperArm='Arm', LowerArm='ForeArm', Hand='Hand',
                UpperLeg='UpLeg', LowerLeg='Leg', Foot='Foot').items()})
ENDS = {'UpperArm': 'LowerArm', 'LowerArm': 'Hand', 'UpperLeg': 'LowerLeg', 'LowerLeg': 'Foot'}
OLD_ENDS = {'Arm': 'ForeArm', 'ForeArm': 'Hand', 'UpLeg': 'Leg', 'Leg': 'Foot'}
RIDE = ['Kid_Ride_On', 'Kid_Ride', 'Kid_Ride_Left', 'Kid_Ride_Right']
STEPS = {'Rifle_Walk': 'Kid_Walk', 'Rifle_WalkBack': 'Kid_Walk_Back', 'Rifle_StrafeLeft': 'Kid_Strafe_Walk_Left',
         'Rifle_StrafeRight': 'Kid_Strafe_Walk_Right', 'Rifle_Run': 'Kid_Run', 'Rifle_RunBack': 'Kid_Run_Back',
         'Rifle_StrafeLeftRun': 'Kid_Strafe_Run_Left', 'Rifle_StrafeRightRun': 'Kid_Strafe_Run_Right'}
CLIPS = ['Explorer_Wave', 'Explorer_Idle', 'Kid_Idle', 'Kid_Stand', 'Kid_Aim', 'Kid_Turn_Left', 'Kid_Turn_Right', 'Kid_Turn90_Left',
         'Kid_Turn90_Right', *STEPS.values(), *RIDE]
KEEP = ['Rifle_Form', 'Rifle_Aim', 'Rifle_Fire', 'Rifle_Idle', *[c for c in STEPS if not c.endswith(('Run', 'RunBack'))], 'Ball_Form', 'Ball_Aim', 'Ball_Throw']
SIZES = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
KINDS = {5120: 'i1', 5121: 'u1', 5122: 'i2', 5123: 'u2', 5125: 'u4', 5126: 'f4'}

mul = lambda a, b: np.array([a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1], a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],
                             a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3], a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]])
inv = lambda q: np.array([-q[0], -q[1], -q[2], q[3]])
unit = lambda v: v / (np.linalg.norm(v) or 1)


def spin(q, v):
    t = 2 * np.cross(q[:3], v)
    return v + q[3] * t + np.cross(q[:3], t)


def between(a, b):
    a, b = unit(a), unit(b)
    return unit(np.array([*np.cross(a, b), 1 + a @ b]))


class Glb:
    def __init__(self, path):
        raw = open(path, 'rb').read()
        n = struct.unpack('<I', raw[12:16])[0]
        self.j, self.bin = json.loads(raw[20:20 + n]), raw[28 + n:]
        self.nodes = self.j['nodes']
        self.id = {n['name'].replace('mixamorig:', ''): i for i, n in enumerate(self.nodes)}
        self.up = {c: i for i, n in enumerate(self.nodes) for c in n.get('children', [])}
        self.rest = self.world({})

    def data(self, i):
        a = self.j['accessors'][i]
        v = self.j['bufferViews'][a['bufferView']]
        w, kind = SIZES[a['type']], np.dtype(KINDS[a['componentType']])
        at, step = v.get('byteOffset', 0) + a.get('byteOffset', 0), v.get('byteStride', w * kind.itemsize)
        return np.stack([np.frombuffer(self.bin, kind, w, at + k * step) for k in range(a['count'])])

    # A clip as frames, each { (node, path): value }.
    def clip(self, name):
        a = next(a for a in self.j['animations'] if a['name'] == name)
        tracks = [(c['target']['node'], c['target']['path'], self.data(a['samplers'][c['sampler']]['input'])[:, 0].astype(float),
                   self.data(a['samplers'][c['sampler']]['output']).astype(float)) for c in a['channels'] if c['target']['path'] != 'weights']
        first, last = min(t[2][0] for t in tracks), max(t[2][-1] for t in tracks)
        frames = []
        for k in range(int(round((last - first) * FPS)) + 1):
            t, pose = first + k / FPS, {}
            for node, path, times, values in tracks:
                i = min(max(np.searchsorted(times, t + 1e-6) - 1, 0), len(times) - 1)
                n = min(i + 1, len(times) - 1)
                f = 0 if n == i else min(1, max(0, (t - times[i]) / (times[n] - times[i])))
                a_, b_ = values[i], values[n]
                if path == 'rotation':
                    b_ = -b_ if a_ @ b_ < 0 else b_
                    pose[node, path] = unit(a_ + (b_ - a_) * f)
                else:
                    pose[node, path] = a_ + (b_ - a_) * f
            frames.append(pose)
        return frames

    # Every node's place and turn in the world: { node: (place, turn) }.
    def world(self, pose):
        out = {}

        def of(i):
            if i not in out:
                n = self.nodes[i]
                p = np.array(pose.get((i, 'translation'), n.get('translation', [0, 0, 0])), float)
                q = np.array(pose.get((i, 'rotation'), n.get('rotation', [0, 0, 0, 1])), float)
                if i in self.up:
                    P, Q = of(self.up[i])
                    p, q = P + spin(Q, p), mul(Q, q)
                out[i] = (p, q)
            return out[i]
        for i in range(len(self.nodes)):
            of(i)
        return out


new, old = Glb(SRC), Glb(OLD)
name_of = {i: n for n, i in new.id.items()}
where = lambda g, w, n: w[g.id[n]][0]
base = lambda n: n.split('.')[0]


# How far his bone's own resting line is off the first kid's.
def lean(n):
    b = base(n)
    if b in ('Hand', 'Foot'):
        return lean('LowerArm' + n[-2:]) if b == 'Hand' else np.array([0, 0, 0, 1.])
    if b not in ENDS:
        return np.array([0, 0, 0, 1.])
    o = MAP[n]
    side = 'Left' if o.startswith('Left') else 'Right'
    mine = where(new, new.rest, ENDS[b] + n[-2:]) - where(new, new.rest, n)
    theirs = where(old, old.rest, side + OLD_ENDS[o[len(side):]]) - where(old, old.rest, o)
    return between(mine, theirs)


LEAN = {n: lean(n) for n in MAP}


class Pose:
    def __init__(self):
        self.local = {}

    def world(self):
        return new.world(self.local)

    def turn(self, n, q, w=None):  # (to a turn in the world)
        w = w or self.world()
        self.local[new.id[n], 'rotation'] = unit(mul(inv(w[new.up[new.id[n]]][1]), q))

    # Bends an arm or a leg so that its end is at `to`, its elbow or knee staying on the side it is.
    def reach(self, side, limb, to):
        a, b, c = [f'{x}.{side}' for x in (('UpperArm', 'LowerArm', 'Hand') if limb == 'arm' else ('UpperLeg', 'LowerLeg', 'Foot'))]
        w = self.world()
        A, B, E = [where(new, w, x) for x in (a, b, c)]
        keep = w[new.id[c]][1]
        l1, l2 = np.linalg.norm(B - A), np.linalg.norm(E - B)
        d = min(np.linalg.norm(to - A), (l1 + l2) * .999)
        way = unit(to - A)
        out = unit((B - A) - way * ((B - A) @ way))
        x = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
        knee = A + way * x + out * np.sqrt(max(0, l1 * l1 - x * x))
        self.turn(a, mul(between(B - A, knee - A), w[new.id[a]][1]), w)
        w = self.world()
        self.turn(b, mul(between(where(new, w, c) - where(new, w, b), A + way * d - where(new, w, b)), w[new.id[b]][1]), w)
        self.turn(c, keep)


CURL = {'Index': 1, 'Middle': 1, 'Ring': 1.1, 'Pinky': 1.15}


# His fingers: a little bent, or closed round a grip (angle of each joint, radians).
def fingers(p, side, bend):
    w = new.rest
    for f, k in CURL.items():
        for i in (1, 2, 3):
            n = new.id[f'{f}{i}.{side}']
            along = unit(where(new, w, f'{f}3.{side}') - where(new, w, f'{f}1.{side}'))
            across = unit(where(new, w, f'Pinky1.{side}') - where(new, w, f'Index1.{side}'))
            into = np.array([-1. if side == 'L' else 1., 0, 0])  # (his palms face his legs as he rests)
            axis = across if np.cross(across, along) @ into > 0 else -across
            axis = spin(inv(w[n][1]), axis)
            p.local[n, 'rotation'] = mul(np.array(new.nodes[n].get('rotation', [0, 0, 0, 1]), float),
                                         np.array([*axis * np.sin(bend * k / 2), np.cos(bend * k / 2)]))


def move(name):
    frames, hips = [], new.id['Hips']
    for f in old.clip(name):
        ow, p = old.world(f), Pose()
        shift = (where(old, ow, 'Hips') - where(old, old.rest, 'Hips')) * S
        p.local[hips, 'translation'] = np.array(new.nodes[hips].get('translation', [0, 0, 0]), float) + spin(inv(new.rest[new.up[hips]][1]), shift)
        for n, o in MAP.items():
            turn = mul(ow[old.id[o]][1], inv(old.rest[old.id[o]][1]))
            p.turn(n, mul(mul(turn, LEAN[n]), new.rest[new.id[n]][1]))
        for side, theirs in (('L', 'Left'), ('R', 'Right')):
            fingers(p, side, .95 if name in RIDE[1:] else .22)
            if name in RIDE:
                p.reach(side, 'leg', where(old, ow, theirs + 'Foot') * S)
                p.reach(side, 'arm', where(old, ow, theirs + 'Hand') * S)
        if name == 'Kid_Aim':  # (his right hand stays under the device's arm)
            w = p.world()
            p.reach('R', 'arm', where(new, w, 'Hand.L') + (where(old, ow, 'RightHand') - where(old, ow, 'LeftHand')) * S)
        frames.append(p.local)
    return frames


feet = lambda frames: np.array([[*where(new, w, 'Foot.L') - where(new, w, 'Hips'), *where(new, w, 'Foot.R') - where(new, w, 'Hips')]
                                for w in map(new.world, frames)])


# The loop started at another frame, where its feet are most like the plain walk's.
def in_step(frames, plain):
    loop, a, b = frames[:-1], feet(frames[:-1]), feet(plain[:-1])
    n = len(loop)
    at = np.linspace(0, len(b), n, endpoint=False)
    b = np.stack([np.interp(at, np.arange(len(b) + 1), np.r_[c, c[:1]]) for c in b.T], 1)
    a_, b = a - a.mean(0), b - b.mean(0)
    off = min(range(n), key=lambda k: ((np.roll(a_, -k, 0) - b) ** 2).sum())
    out = loop[off:] + loop[:off]
    return out + [dict(out[0])], off


# How much ground one stride covers (metres): how far the standing feet go back under him.
def ground(frames):
    f, total = feet(frames), np.zeros(2)
    for a, b in zip(f, f[1:]):
        lower = 0 if a[1] + b[1] < a[4] + b[4] else 3
        total += (b - a)[[lower, lower + 2]]
    return total


made, notes = {}, {}
for c in CLIPS:
    made[c] = move(c)
for c in KEEP:
    made[c] = new.clip(c)
for c, plain in ((c, p) for c, p in STEPS.items() if c in KEEP):
    made[c], off = in_step(made[c], made[plain])
    notes[c] = off
for c in [*STEPS.values(), *(c for c in STEPS if c in KEEP)]:
    g = ground(made[c])
    print('Q', c, 'ms', round((len(made[c]) - 1) * 1000 / FPS), 'ground (game units)', round(float(np.hypot(*g)) * 60.8 / 1.65, 1), 'way', np.round(g, 2), 'started at', notes.get(c, 0))

# ---- the file ----
j, chunks, views = new.j, [], []
size = 0


def view(raw, **more):
    global size
    pad = -size % 4
    chunks.append(b'\0' * pad + raw)
    views.append({'buffer': 0, 'byteOffset': size + pad, 'byteLength': len(raw), **more})
    size += pad + len(raw)
    return len(views) - 1


accessors = []


def accessor(values, kind, bounds=False):
    values = np.asarray(values, 'f4')
    a = {'bufferView': view(values.tobytes()), 'componentType': 5126, 'count': len(values), 'type': kind}
    if bounds:
        a.update(min=[float(values.min())], max=[float(values.max())])
    accessors.append(a)
    return len(accessors) - 1


def kept(i, seen={}):
    if i not in seen:
        a = dict(j['accessors'][i])
        v = dict(j['bufferViews'][a['bufferView']])
        at = v.pop('byteOffset', 0)
        n = v.pop('byteLength')
        v.pop('buffer')
        if ('v', a['bufferView']) not in seen:
            seen['v', a['bufferView']] = view(new.bin[at:at + n], **v)
        a['bufferView'] = seen['v', a['bufferView']]
        accessors.append(a)
        seen[i] = len(accessors) - 1
    return seen[i]


# Only the frames a straight line between their neighbours would miss.
def thin(values, near):
    keep, i = [0], 0
    while i < len(values) - 1:
        n = i + 1
        while n + 1 < len(values):
            k = np.linspace(0, 1, n + 2 - i)[1:-1, None]
            line = values[i] + (values[n + 1] - values[i]) * k
            if np.abs(line - values[i + 1:n + 1]).max() > near:
                break
            n += 1
        keep.append(n)
        i = n
    return keep


# Where the device's front is, and the two nozzles, from the meshes themselves.
def points(mesh):
    g = j['meshes'][new.nodes[new.id[mesh]]['mesh']]['primitives']
    return np.concatenate([new.data(p['attributes']['POSITION']) for p in g]).astype(float)


arm, pack = points('StreetRaider2_ArmDevice_Near'), points('StreetRaider2_Jetpack_Near')
elbow, wrist = where(new, new.rest, 'LowerArm.L'), where(new, new.rest, 'Hand.L')
along = unit(wrist - elbow)
far = arm @ along
tip = arm[far > np.percentile(far, 93)]
outer = tip - elbow - np.outer((tip - elbow) @ along, along)
lens = tip[np.linalg.norm(outer, axis=1) > np.percentile(np.linalg.norm(outer, axis=1), 60)].mean(0)
marks = {'Scanner_Emitter': ('LowerArm.L', lens)}
for side, s in (('Left', 1), ('Right', -1)):
    mine = pack[pack[:, 0] * s > .02]
    marks[f'Jet_Nozzle_{side}'] = ('Chest', mine[mine[:, 1] < mine[:, 1].min() + .015].mean(0))
drop = {i for i, n in enumerate(new.nodes) if n['name'].endswith('_Far')}
index, nodes = {}, []
for i, n in enumerate(new.nodes):
    if i not in drop:
        index[i] = len(nodes)
        nodes.append(n)
for n in nodes:
    if 'children' in n:
        n['children'] = [index[c] for c in n['children'] if c in index]
for name, (bone, at) in marks.items():
    P, Q = new.rest[new.id[bone]]
    nodes.append({'name': name, 'translation': [float(x) for x in spin(inv(Q), at - P)]})
    nodes[index[new.id[bone]]].setdefault('children', []).append(len(nodes) - 1)
    print('Q', name, 'on', bone, np.round(at, 3), 'game units', np.round(at * 60.8 / 1.65, 1))
meshes, mesh_at = [], {}
for n in nodes:
    if 'mesh' in n:
        m = j['meshes'][n['mesh']]
        for p in m['primitives']:
            p['attributes'] = {k: kept(v) for k, v in p['attributes'].items()}
            p['indices'] = kept(p['indices'])
        meshes.append(m)
        n['mesh'] = len(meshes) - 1
for s in j['skins']:
    s['joints'] = [index[x] for x in s['joints']]
    s['inverseBindMatrices'] = kept(s['inverseBindMatrices'])
    if 'skeleton' in s:
        s['skeleton'] = index[s['skeleton']]
for im in j.get('images', []):
    v = j['bufferViews'][im['bufferView']]
    im['bufferView'] = view(new.bin[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])
for sc in j['scenes']:
    sc['nodes'] = [index[x] for x in sc['nodes'] if x in index]

only_shown = {'Rifle': ('Rifle_Form', 'Rifle_Aim', 'Rifle_Fire'), 'Muzzle': (), 'Ball': ('Ball_Form', 'Ball_Aim', 'Ball_Throw')}
times, animations = {}, []
for name, frames in made.items():
    channels, samplers = [], []
    for (node, path) in frames[0]:
        bone = name_of[node]
        if name not in only_shown.get(bone, (name,)) or (path == 'translation' and bone not in ('Hips', 'Rifle', 'Ball')) \
                or (path == 'scale' and bone not in ('Rifle', 'Ball')):
            continue
        v = np.array([f[node, path] for f in frames])
        if path == 'rotation':
            for a in range(1, len(v)):
                if v[a] @ v[a - 1] < 0:
                    v[a] = -v[a]
        keys = tuple(thin(v, .0012 if path == 'rotation' else .0006))
        if keys not in times:
            times[keys] = accessor(np.array(keys)[:, None] / FPS, 'SCALAR', True)
        samplers.append({'input': times[keys], 'interpolation': 'LINEAR', 'output': accessor(v[list(keys)], 'VEC4' if path == 'rotation' else 'VEC3')})
        channels.append({'sampler': len(samplers) - 1, 'target': {'node': index[node], 'path': path}})
    animations.append({'name': name, 'channels': channels, 'samplers': samplers})
top = points('StreetRaider2_Near')
print('Q his height', top[:, 1].max() - top[:, 1].min(), 'lowest', top[:, 1].min())
j.update(nodes=nodes, meshes=meshes, accessors=accessors, bufferViews=views, animations=animations)
body = b''.join(chunks)
body += b'\0' * (-len(body) % 4)
j['buffers'] = [{'byteLength': len(body)}]
text = json.dumps(j, separators=(',', ':')).encode()
text += b' ' * (-len(text) % 4)
open(OUT, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(body)) + struct.pack('<I4s', len(text), b'JSON') + text
                      + struct.pack('<I4s', len(body), b'BIN\0') + body)
print('Q', OUT, (28 + len(text) + len(body)) // 1024, 'KB', len(animations), 'clips')
