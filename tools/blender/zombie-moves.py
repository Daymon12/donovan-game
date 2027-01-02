# Gives the zombies of assets/zombies their movements, taken from people (the owner's Mixamo "Not So Scary Zombie Pack") and fitted to each
# body. Plain python with numpy, no Blender: python tools/blender/zombie-moves.py <models> <numbers> <out> [kind ...].
# The numbers come from tools/blender/read-mixamo.py (models: assets/zombies; numbers: blender/mixamo/zombie-pack/numbers). Each foot goes where the person's went, as much smaller as the legs are shorter, and as
# far apart as his boots want; the knees bend to reach it, no sole goes under the ground, and lying down the body rests on it. The arms point
# as the person's do, held off a wide body (arms); the back keeps some of his own hunch (hunch: 0 none, 1 all
# of it) and takes some of the person's stoop (lean).
# Prints how fast each walk really goes (metres a second): src/kit/zombie.js LOOKS has the same numbers.
import json, os, struct, sys
import numpy as np

KINDS = {
    'normal': dict(hunch=.6, lean=.45, arms=6, moves=dict(Walk='walking', Run='zombie-running', Idle='zombie-idle', Look='zombie-idle-2',
                                                         GetUp='zombie-stand-up', Shove='zombie-attack')),
    'fast': dict(hunch=.4, lean=.4, arms=4, moves=dict(Walk='person-walking', Run='zombie-running', Idle='zombie-idle-2', Look='zombie-scratch-idle',
                                                       GetUp='zombie-stand-up', Roar='mutant-roaring', Shove='Zombie-Punching')),
    'farmer': dict(hunch=.6, lean=.45, arms=6, moves=dict(Walk='walking', Run='zombie-running', Idle='zombie-idle-2', Look='zombie-scratch-idle',
                                                         GetUp='zombie-stand-up-2', Shove='zombie-attack')),
    'medium': dict(hunch=.8, lean=.25, arms=10, moves=dict(Walk='mutant-walking', Run='zombie-running', Idle='mutant-breathing-idle', Look='mutant-flexing-muscles',
                                                           GetUp='zombie-stand-up-3', Roar='mutant-roaring', Shove='mutant-punch', Stomp='zombie-kicking')),
    'boss': dict(hunch=.9, lean=.15, arms=16, moves=dict(Walk='mutant-walking', Run='zombie-running', Idle='mutant-breathing-idle', Look='mutant-flexing-muscles',
                                                         GetUp='zombie-stand-up-2', Roar='mutant-roaring', Shove='mutant-swiping', Stomp='zombie-kicking')),
}
FPS = 30
PART = {'GetUp': (0, 126), 'Roar': (14, 92), 'Sniff': (0, 120), 'Stomp': (0, 42), 'Shove': (0, 48)} # (the poses kept of these)
TO = {'Hips': 'Hips', 'Spine': 'Spine', 'Chest': 'Spine2', 'Neck': 'Neck', 'Head': 'Head'}
for s, side in (('L', 'Left'), ('R', 'Right')):
    TO.update({f'Shoulder.{s}': side + 'Shoulder', f'UpperArm.{s}': side + 'Arm', f'LowerArm.{s}': side + 'ForeArm', f'Hand.{s}': side + 'Hand',
               f'UpperLeg.{s}': side + 'UpLeg', f'LowerLeg.{s}': side + 'Leg', f'Foot.{s}': side + 'Foot'})
TYPES = {5126: '<f4', 5123: '<u2', 5121: 'u1', 5125: '<u4'}
WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
X, Y, Z = np.eye(3)
unit = lambda v: v / (np.linalg.norm(v) or 1)

def of_quat(q):
    x, y, z, w = unit(np.asarray(q, float))
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])

def to_quat(m):
    k = np.array([[m[0, 0] - m[1, 1] - m[2, 2], 0, 0, 0], [m[0, 1] + m[1, 0], m[1, 1] - m[0, 0] - m[2, 2], 0, 0],
                  [m[0, 2] + m[2, 0], m[1, 2] + m[2, 1], m[2, 2] - m[0, 0] - m[1, 1], 0],
                  [m[2, 1] - m[1, 2], m[0, 2] - m[2, 0], m[1, 0] - m[0, 1], m[0, 0] + m[1, 1] + m[2, 2]]]) / 3
    values, vectors = np.linalg.eigh(k)
    return vectors[:, np.argmax(values)]

def about(axis, a):
    return of_quat([*(unit(axis) * np.sin(a / 2)), np.cos(a / 2)])

def onto(a, b, share=1):  # the least turn that lays a along b
    a, b = unit(a), unit(b)
    axis = np.cross(a, b)
    return about(axis, np.arctan2(np.linalg.norm(axis), a @ b) * share) if np.linalg.norm(axis) > 1e-6 else np.eye(3)

def part(m, share):  # some of a turn
    q = to_quat(m)
    q = -q if q[3] < 0 else q
    a = np.arccos(np.clip(q[3], -1, 1)) * share
    return of_quat([*(unit(q[:3]) * np.sin(a)), np.cos(a)])

def middle_of(turns):
    u, _, v = np.linalg.svd(turns.mean(0))
    return u @ np.diag([1, 1, np.linalg.det(u @ v)]) @ v

def frame(along, front):  # a limb's: down it, and its front
    front = unit(front - along * (front @ along))
    return np.column_stack([np.cross(-along, front), -along, front])

class Glb:
    def __init__(self, path):
        raw = open(path, 'rb').read()
        n = struct.unpack('<I', raw[12:16])[0]
        self.j, self.bin = json.loads(raw[20:20 + n]), raw[28 + n:]
        self.nodes = self.j['nodes']
        self.parent = {c: i for i, node in enumerate(self.nodes) for c in node.get('children', [])}
        self.at = {node.get('name'): i for i, node in enumerate(self.nodes)}
        skin = self.j['skins'][0]
        self.bones = [self.nodes[i]['name'] for i in skin['joints']]
        self.bind = {b: np.linalg.inv(m.reshape(4, 4).T) for b, m in zip(self.bones, self.read(skin['inverseBindMatrices']))}
        self.above = {b: self.nodes[self.parent[self.at[b]]]['name'] for b in self.bones if b != 'Hips'}
        order = []
        while len(order) < len(self.bones):
            order += [b for b in self.bones if b not in order and self.above.get(b) in (None, *order)]
        self.order = order

    def read(self, accessor):
        a = self.j['accessors'][accessor]
        view, wide, kind = self.j['bufferViews'][a['bufferView']], WIDE[a['type']], np.dtype(TYPES[a['componentType']])
        start, stride = view.get('byteOffset', 0) + a.get('byteOffset', 0), view.get('byteStride', kind.itemsize * wide)
        rows = [np.frombuffer(self.bin, kind, wide, start + i * stride) for i in range(a['count'])]
        return np.array(rows)

    def shape(self, end):  # a mesh's corners, and the bones that hold each
        mesh = next(m for m in self.j['meshes'] if self.nodes[self.at_mesh(m)]['name'].endswith(end))
        at = mesh['primitives'][0]['attributes']
        w = self.read(at['WEIGHTS_0']).astype(float)
        return self.read(at['POSITION']).astype(float), self.read(at['JOINTS_0']).astype(int), w / w.sum(1, keepdims=True)

    def at_mesh(self, mesh):
        return next(i for i, n in enumerate(self.nodes) if n.get('mesh') == self.j['meshes'].index(mesh))

    def replace_clips(self, clips, extras):  # clips: { name: ({ bone: quaternions }, places of the hips) }
        used = set()
        keep = [a for m in self.j['meshes'] for p in m['primitives'] for a in [*p['attributes'].values(), p['indices']]] + [self.j['skins'][0]['inverseBindMatrices']]
        accessors, views, body, moved = [], [], bytearray(), {}
        def put(data, **more):
            body.extend(b'\0' * (-len(body) % 4))
            views.append(dict(buffer=0, byteOffset=len(body), byteLength=len(data), **more))
            body.extend(data)
            return len(views) - 1
        def view_of(i):
            v = self.j['bufferViews'][i]
            start = v.get('byteOffset', 0)
            return put(self.bin[start:start + v['byteLength']], **{k: v[k] for k in ('byteStride', 'target') if k in v})
        for i in dict.fromkeys(keep):
            a = dict(self.j['accessors'][i])
            a['bufferView'] = view_of(a['bufferView'])
            moved[i] = len(accessors)
            accessors.append(a)
        for m in self.j['meshes']:
            for p in m['primitives']:
                p['attributes'] = {k: moved[v] for k, v in p['attributes'].items()}
                p['indices'] = moved[p['indices']]
        self.j['skins'][0]['inverseBindMatrices'] = moved[self.j['skins'][0]['inverseBindMatrices']]
        for image in self.j['images']:
            image['bufferView'] = view_of(image['bufferView'])
        def add(values, kind, **more):
            values = np.asarray(values, '<f4')
            accessors.append(dict(bufferView=put(values.tobytes()), componentType=5126, count=len(values), type=kind, **more))
            return len(accessors) - 1
        self.j['animations'] = []
        for name, (turns, places) in clips.items():
            times = np.arange(len(places)) / FPS
            clock = add(times, 'SCALAR', min=[0], max=[float(np.float32(times[-1]))])
            samplers, channels = [], []
            for bone, path, values, kind in [(b, 'rotation', q, 'VEC4') for b, q in turns.items()] + [('Hips', 'translation', places, 'VEC3')]:
                channels.append(dict(sampler=len(samplers), target=dict(node=self.at[bone], path=path)))
                samplers.append(dict(input=clock, output=add(values, kind), interpolation='LINEAR'))
            self.j['animations'].append(dict(name=name, samplers=samplers, channels=channels))
        rig = self.nodes[self.parent[self.at['Hips']]]
        rig['extras'] = extras
        self.j['accessors'], self.j['bufferViews'], self.bin = accessors, views, bytes(body)
        self.j['buffers'] = [dict(byteLength=len(body))]

    def save(self, path):
        text = json.dumps(self.j, separators=(',', ':')).encode()
        text += b' ' * (-len(text) % 4)
        body = self.bin + b'\0' * (-len(self.bin) % 4)
        with open(path, 'wb') as file:
            file.write(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(body)) + struct.pack('<I4s', len(text), b'JSON') + text
                       + struct.pack('<I4s', len(body), b'BIN\0') + body)

low_foot = lambda y, rest: y < rest + .04

class Body:
    def __init__(self, glb, hunch, lean, arms):
        self.glb, self.hunch, self.lean, self.arms = glb, hunch, lean, arms
        self.turn = {b: m[:3, :3] / np.linalg.norm(m[:3, :3], axis=0) for b, m in glb.bind.items()}
        self.place = {b: m[:3, 3] for b, m in glb.bind.items()}
        self.spots, self.held, self.weight = glb.shape('_Far')
        self.soles = {s: self.spots[(self.weight * (self.held == glb.bones.index(f'Foot.{s}'))).sum(1) > .5] - self.place[f'Foot.{s}'] for s in 'LR'}

    def lay(self, src):  # what is fitted once: how each of his bones lies against the person's, standing
        rr, at = src['rr'], {n: i for i, n in enumerate(src['names'])}
        rp, p, self.at = src['rp'], self.place, at
        leg = lambda q, a, b, c: np.linalg.norm(q[b] - q[a]) + np.linalg.norm(q[c] - q[b])
        person = {b: rp[at[TO[b]]] for b in TO}
        self.long = {s: (np.linalg.norm(p[f'LowerLeg.{s}'] - p[f'UpperLeg.{s}']), np.linalg.norm(p[f'Foot.{s}'] - p[f'LowerLeg.{s}'])) for s in 'LR'}
        self.k = sum(leg(p, *(f'{b}.{s}' for b in ('UpperLeg', 'LowerLeg', 'Foot'))) for s in 'LR') / sum(leg(person, *(f'{b}.{s}' for b in ('UpperLeg', 'LowerLeg', 'Foot'))) for s in 'LR')
        self.ankle = {s: (p[f'Foot.{s}'][1], person[f'Foot.{s}'][1]) for s in 'LR'}
        self.apart = {s: p[f'Foot.{s}'][0] - self.k * person[f'Foot.{s}'][0] for s in 'LR'}
        self.straight = {}
        back = onto(p['Neck'] - p['Hips'], person['Neck'] - person['Hips'], 1 - self.hunch)
        for b in ('Hips', 'Spine', 'Chest'):
            self.straight[b] = back if b != 'Hips' else part(back, .5)
        self.straight['Neck'], self.straight['Head'] = part(back, .5), np.eye(3)
        for s in 'LR':
            self.straight[f'Shoulder.{s}'] = back
            for b, end in (('UpperArm', 'LowerArm'), ('LowerArm', 'Hand')):
                self.straight[f'{b}.{s}'] = onto(p[f'{end}.{s}'] - p[f'{b}.{s}'], person[f'{end}.{s}'] - person[f'{b}.{s}'])
            self.straight[f'Hand.{s}'] = self.straight[f'LowerArm.{s}']
        self.fit = {b: self.straight[b] @ self.turn[b] for b in self.straight}

    def pose(self, R, P, mid, level, up, nose=None):  # one moment: each bone's turn in the world, and where the hips are (up: 1 standing, 0 lying; nose: how far
        # through a sniff)
        at, glb = self.at, self.glb
        S = {b: R[at[TO[b]]] @ self.rest_inv[at[TO[b]]] for b in TO}
        S.update({b: S[b] @ part(self.usual[b].T, up * (1 - self.lean)) for b in self.usual})
        out = {b: S[b] @ self.fit[b] for b in ('Hips', 'Spine', 'Chest', 'Neck')}
        out['Head'] = part(S['Head'], 1 - .4 * up) @ self.fit['Head']
        if nose is not None:  # (lifted, swung slowly from side to side, with quick little sniffs)
            swing, sniffs = np.sin(nose * 2 * np.pi), max(0, np.sin(nose * 2 * np.pi * 10)) * abs(np.sin(nose * 4 * np.pi))
            out['Neck'] = about(Y, .3 * swing) @ about(X, -.16) @ out['Neck']
            out['Head'] = about(Y, .6 * swing) @ about(X, -.38 - .12 * sniffs) @ out['Head']
        for s, way in (('L', 1), ('R', -1)):
            out[f'Shoulder.{s}'] = S['Chest'] @ part(S['Chest'].T @ S[f'Shoulder.{s}'], .5) @ self.fit[f'Shoulder.{s}']
            off = about(S['Chest'] @ Z, np.radians(self.arms) * way)
            for b in ('UpperArm', 'LowerArm', 'Hand'):
                out[f'{b}.{s}'] = off @ S[f'{b}.{s}'] @ self.fit[f'{b}.{s}']
        joints = [out['Hips'] @ self.turn['Hips'].T @ (self.place[f'UpperLeg.{s}'] - self.place['Hips']) for s in 'LR']
        hips = mid - (joints[0] + joints[1]) / 2 - Y * self.sink
        person_mid = (P[at['LeftUpLeg']] + P[at['RightUpLeg']]) / 2
        for (s, side), joint in zip((('L', 'Left'), ('R', 'Right')), joints):
            hip, (one, two) = hips + joint, self.long[s]
            foot = S[f'Foot.{s}'] @ self.turn[f'Foot.{s}']
            ankle = mid + (P[at[side + 'Foot']] - person_mid) * self.k + S['Hips'] @ X * self.apart[s] * self.boots
            if level:  # (a sole never goes under the ground)
                low = (self.soles[s] @ (foot @ self.turn[f'Foot.{s}'].T).T)[:, 1].min() + ankle[1]
                ankle = ankle + Y * max(0, -low)
            reach = ankle - hip
            if low_foot(ankle[1], self.ankle[s][0]):  # (how much lower the hips must be for the foot he stands on to reach)
                flat = reach[0] ** 2 + reach[2] ** 2
                self.short.append(max(0, -reach[1] - np.sqrt(max(0, ((one + two) * .99) ** 2 - flat))))
            far = np.clip(np.linalg.norm(reach), abs(one - two) + .01, (one + two) * .998)
            along = unit(reach)
            front = S[f'UpperLeg.{s}'] @ Z + S['Hips'] @ X * self.apart[s] * 1.2
            front = unit(front - along * (front @ along))
            bend = np.arccos(np.clip((one ** 2 + far ** 2 - two ** 2) / (2 * one * far), -1, 1))
            thigh = along * np.cos(bend) + front * np.sin(bend)
            shin = unit(along * far - thigh * one)
            for b, way, end in ((f'UpperLeg.{s}', thigh, f'LowerLeg.{s}'), (f'LowerLeg.{s}', shin, f'Foot.{s}')):
                own = frame(unit(self.place[end] - self.place[b]), Z)
                out[b] = frame(way, front) @ own.T @ self.turn[b]
            out[f'Foot.{s}'] = foot
        return out, hips

    def lowest(self, out, hips):
        glb, place = self.glb, {'Hips': hips}
        for b in glb.order[1:]:
            up = glb.above[b]
            place[b] = place[up] + out[up] @ self.turn[up].T @ (self.place[b] - self.place[up])
        turns = np.array([out[b] @ self.turn[b].T for b in glb.bones])
        moves = np.array([place[b] - t @ self.place[b] for b, t in zip(glb.bones, turns)])
        y = np.einsum('vkj,vj->vk', turns[self.held][:, :, 1], self.spots) + moves[self.held][:, :, 1]
        return (y * self.weight).sum(1).min()

    boots, sink = .75, 0

    def clip(self, src, name, sink=0, full_lean=False):
        self.lay(src)
        self.rest_inv = [r.T for r in src['rr']]
        R, P, at = src['R'], src['P'].copy(), self.at
        n, level, round_ = len(R), name != 'GetUp', name in ('Walk', 'Run')
        travel = P[-1, 0] - P[0, 0] if round_ else np.zeros(3)
        travel[1] = 0
        turn = about(Y, -np.arctan2(travel[0], travel[2])) if round_ and np.linalg.norm(travel) > .1 else np.eye(3)
        P = P - np.arange(n)[:, None, None] / (n - 1) * travel
        middle = P[:, 0].mean(0) if level else P[-1, 0]
        P = (P - middle * [1, 0, 1]) @ turn.T
        R = turn @ R
        # (how the person usually holds the back and head in it: a zombie of the pack is bent double, and his face would never be seen)
        steady = {b: np.array([r @ self.rest_inv[at[TO[b]]] for r in R[:, at[TO[b]]]]) for b in ('Hips', 'Spine', 'Chest', 'Neck', 'Head')}
        self.usual = {b: middle_of(m if level else m[-20:]) for b, m in steady.items()}
        poses, hover = [], self.hover(R, src['P']) if level else 0
        self.sink, self.short = sink, []
        for i in range(n):
            mid = (P[i, at['LeftUpLeg']] + P[i, at['RightUpLeg']]) / 2
            mid = np.array([mid[0] * self.k, self.ankle['L'][0] + (mid[1] - self.ankle['L'][1]) * self.k - hover, mid[2] * self.k])
            high = np.clip((mid[1] / self.k - .3) / .4, 0, 1)
            poses.append(self.pose(R[i], P[i], mid, level, 0 if full_lean else (1 if level else high * high * (3 - 2 * high)),
                                   i / PART['Sniff'][1] if name == 'Sniff' else None))
        if level and not sink and max(self.short, default=0) > .002:
            return self.clip(src, name, max(self.short), full_lean=full_lean)
        if not level or full_lean:  # (lying or all-fours crawl: neither hands nor feet ever sink below the ground)
            low = np.array([self.lowest(*p) for p in poses])
            if not level:
                pad = np.pad(low, 4, mode='edge')
                low = np.convolve(pad, np.hanning(11)[1:-1] / np.hanning(11).sum(), 'valid')
            else:
                low = np.minimum(low, 0)
            poses = [(out, hips - Y * l) for (out, hips), l in zip(poses, low)]
        return poses, np.linalg.norm(travel) * self.k / ((n - 1) / FPS)

    def hover(self, R, P):  # how high the foot he stands on would be held over the ground
        low, goes = [], []
        for s, side in (('L', 'Left'), ('R', 'Right')):
            i = self.at[side + 'Foot']
            up = self.ankle['L'][0] + (P[:, i, 1] - self.ankle['L'][1]) * self.k
            goes.append(np.linalg.norm(np.gradient(P[:, i], axis=0), axis=1))
            low.append([(self.soles[s] @ (r @ self.rest_inv[i]).T)[:, 1].min() + y for r, y in zip(R[:, i], up)])
        return np.median(np.where(goes[0] < goes[1], *low))  # (the one that keeps still)

    def tracks(self, poses):
        glb, rig = self.glb, self.glb.nodes[self.glb.parent[self.glb.at['Hips']]]
        assert 'rotation' not in rig and 'translation' not in rig, rig
        turns = {b: [] for b in glb.bones}
        for out, _ in poses:
            for b in glb.bones:
                q = to_quat((out[glb.above[b]].T if b in glb.above else np.eye(3)) @ out[b])
                turns[b].append(-q if turns[b] and q @ turns[b][-1] < 0 else q)
        return turns, [hips for _, hips in poses]

def make(kind, old, pack, new):
    look, glb = KINDS[kind], Glb(f'{old}/zombie-{kind}.glb')
    body, clips, extras = Body(glb, look['hunch'], look['lean'], look['arms']), {}, {}
    for name, file in [*look['moves'].items(), ('Sniff', look['moves']['Idle'])]:  # (nobody sniffs in the pack: he stands, nose up)
        poses, pace = body.clip(np.load(f'{pack}/{file}.npz'), name)
        clips[name] = body.tracks(poses)
        if name in PART:
            i, k = PART[name]
            clips[name] = tuple([*rows][i:k] if isinstance(rows, list) else {b: q[i:k] for b, q in rows.items()} for rows in clips[name])
        if pace > .05:
            extras[f'{name.lower()}_speed_m_per_s'] = round(float(pace), 3)
    glb.replace_clips(clips, extras)
    glb.save(f'{new}/zombie-{kind}.glb')
    print(kind, extras, {name: round((len(c[1]) - 1) / FPS, 2) for name, c in clips.items()}, os.path.getsize(f'{new}/zombie-{kind}.glb'))

if __name__ == '__main__':
    for one in sys.argv[4:] or KINDS:
        make(one, *sys.argv[1:4])
