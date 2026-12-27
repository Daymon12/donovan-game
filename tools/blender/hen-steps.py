# Gives the chickens of assets/chickens real steps: their first walk and run (blender/characters) only shuffled the feet, so they floated.
# Plain python with numpy, no Blender: python tools/blender/hen-steps.py [file.glb ...]. Rewrites Walk and Run in each file (run again, it
# makes the same again): each toe is set down in front, stays on one spot of the ground while the body goes over it, lifts and swings
# forward; the legs bend to reach it, and the hips drop a little, bob and rock from foot to foot. Prints how fast each goes at its own pace
# (metres a second); src/kit/hen-model.js STEPS has the same numbers, and tests/kit-hen.tests.mjs checks that the feet do not slide.
import json, struct, sys
import numpy as np

# step: how far the ground goes by under a foot, front: how far before the hip the toes come down, down: how much the hips drop (all in
# hip heights); on: the share of the round the foot is on the ground; lift: how high the toes swing; rock, bob: the body's
# (small: the owner found the head bobbled too much; it is held level, and only goes along with the body).
WALK = dict(step=1.15, front=.72, down=.10, on=.55, lift=.30, rock=.07, bob=.03)
RUN = dict(step=1.25, front=.72, down=.10, on=.36, lift=.42, rock=.05, bob=.09)
KINDS = {5126: '<f4', 5123: '<u2', 5121: 'u1', 5122: '<i2', 5120: 'i1'}
WIDE = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}

def rot(axis, a):
    c, s = np.cos(a), np.sin(a)
    return np.array({'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[axis])

def of_quat(q):
    x, y, z, w = np.asarray(q, float) / np.linalg.norm(q)
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])

def to_quat(m):
    k = np.array([[m[0, 0] - m[1, 1] - m[2, 2], 0, 0, 0], [m[0, 1] + m[1, 0], m[1, 1] - m[0, 0] - m[2, 2], 0, 0],
                  [m[0, 2] + m[2, 0], m[1, 2] + m[2, 1], m[2, 2] - m[0, 0] - m[1, 1], 0],
                  [m[2, 1] - m[1, 2], m[0, 2] - m[2, 0], m[1, 0] - m[0, 1], m[0, 0] + m[1, 1] + m[2, 2]]]) / 3
    values, vectors = np.linalg.eigh(k)
    return vectors[:, np.argmax(values)]

def turn_onto(a, b):  # the turn about x that lays a (y, z) along b
    return rot('x', np.arctan2(b[2], b[1]) - np.arctan2(a[2], a[1]))

class Glb:
    def __init__(self, path):
        raw = open(path, 'rb').read()
        n = struct.unpack('<I', raw[12:16])[0]
        self.path, self.j, self.bin = path, json.loads(raw[20:20 + n]), bytearray(raw[28 + n:])
        self.nodes = self.j['nodes']
        self.parent = {c: i for i, node in enumerate(self.nodes) for c in node.get('children', [])}
        self.at = {node.get('name'): i for i, node in enumerate(self.nodes)}

    def rest(self, name):  # its turn and place in the world, standing
        r, p, i = np.eye(3), np.zeros(3), self.at[name]
        while i is not None:
            node = self.nodes[i]
            mine = of_quat(node.get('rotation', [0, 0, 0, 1]))
            r, p = mine @ r, mine @ (p * np.array(node.get('scale', [1, 1, 1]))) + np.array(node.get('translation', [0, 0, 0]))
            i = self.parent.get(i)
        return r, p

    def write(self, accessor, values):  # over the same place: the count stays
        a = self.j['accessors'][accessor]
        view = self.j['bufferViews'][a['bufferView']]
        data = np.asarray(values, float)
        assert a['componentType'] == 5126 and data.shape == (a['count'], WIDE[a['type']]), (a, data.shape)
        start = view.get('byteOffset', 0) + a.get('byteOffset', 0)
        self.bin[start:start + data.size * 4] = data.astype('<f4').tobytes()

    def save(self):
        text = json.dumps(self.j, separators=(',', ':')).encode()
        text += b' ' * (-len(text) % 4)
        body = bytes(self.bin)
        open(self.path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(body)) + struct.pack('<I4s', len(text), b'JSON')
                                    + text + struct.pack('<I4s', len(body), b'BIN\0') + body)

def smooth(t):
    return t * t * (3 - 2 * t)

def toe(t, g, high):  # where the toes are (forward of the hip, over the ground) and how far the heel is up, at t of the round
    back = g['front'] - g['step']
    if t < g['on']:
        k = t / g['on']
        return (g['front'] - g['step'] * k) * high, 0, 1.0 * max(0, (k - .5) * 2) ** 1.5
    k = (t - g['on']) / (1 - g['on'])
    return (back + g['step'] * smooth(k)) * high, g['lift'] * high * np.sin(np.pi * k) ** 1.2, 1.0 * (1 - smooth(min(1, k * 1.6))) - .25 * np.sin(np.pi * k)

def steps(glb, clip, g):
    names = ['Hips', 'Spine', 'Neck', 'Head'] + [f'{part}.{side}' for side in 'LR' for part in ('UpperLeg', 'LowerLeg', 'Foot', 'Toes')]
    rest = {name: glb.rest(name) for name in names}
    tracks = {(glb.nodes[c['target']['node']].get('name'), c['target']['path']): clip['samplers'][c['sampler']] for c in clip['channels']}
    times = glb.j['accessors'][tracks['Hips', 'rotation']['input']]
    n, length = times['count'], times['max'][0]
    out = {key: [] for key in tracks if key[0] in names}
    hips, hip_at = rest['Hips']
    high = rest['UpperLeg.L'][1][1]
    parent_turn = glb.rest(glb.nodes[glb.parent[glb.at['Hips']]]['name'])[0]
    for i in range(n):
        t = i / (n - 1) % 1
        two = np.cos(4 * np.pi * (t - g['on'] / 2))  # (highest as a foot passes under him walking; in the air running)
        rise = (g['bob'] * (two if g['on'] > .5 else -two) - g['down']) * high
        rock = rot('z', -g['rock'] * np.cos(2 * np.pi * (t - g['on'] / 2)))  # (over the foot that is down; the left is at +x)
        body, move = rock @ hips, hip_at + np.array([0, rise, 0])
        still = rock @ rest['Spine'][0]
        key = {'Hips': (body, move), 'Spine': (still, None), 'Neck': (rest['Neck'][0], None), 'Head': (rest['Head'][0], None)}
        for side, late in (('L', 0), ('R', .5)):
            z, y, heel = toe((t + late) % 1, g, high)
            (upper, a), (lower, b), (foot, c), (toes, d) = (rest[f'{part}.{side}'] for part in ('UpperLeg', 'LowerLeg', 'Foot', 'Toes'))
            hip = move + rock @ (a - hip_at)
            tip = np.array([d[0], d[1] + y, a[2] + z])
            tilt = rot('x', heel)
            ankle = tip + tilt @ (c - d)
            one, two_, reach = np.linalg.norm(b - a), np.linalg.norm(c - b), ankle - hip
            far = np.linalg.norm(reach[1:])
            hold = min(far, (one + two_) * .995)
            spread = np.arccos(np.clip((one ** 2 + hold ** 2 - two_ ** 2) / (2 * one * hold), -1, 1))
            way = reach / far
            thigh = rot('x', spread) @ np.array([0, way[1], way[2]])  # (the joint behind, as a bird's)
            knee = hip + thigh / np.linalg.norm(thigh) * one
            if knee[2] > (hip + way * hold / 2)[2]:
                thigh = rot('x', -spread) @ np.array([0, way[1], way[2]])
                knee = hip + thigh / np.linalg.norm(thigh) * one
            shin = hip + way * hold - knee
            key[f'UpperLeg.{side}'] = (turn_onto(b - a, thigh) @ upper, None)
            key[f'LowerLeg.{side}'] = (turn_onto(c - b, shin) @ lower, None)
            key[f'Foot.{side}'] = (tilt @ foot, None)
            key[f'Toes.{side}'] = (rot('x', heel * (.15 if y == 0 else .8)) @ toes, None)
        for name, path in out:
            index = glb.at[name]
            up = parent_turn if name == 'Hips' else key[glb.nodes[glb.parent[index]]['name']][0]
            if path == 'rotation':
                out[name, path].append(to_quat(up.T @ key[name][0]))
            elif path == 'translation':
                local = np.array(glb.nodes[index].get('translation', [0, 0, 0]), float)
                out[name, path].append(local + parent_turn.T @ np.array([0, rise, 0]) if name == 'Hips' else local)
    for key, rows in out.items():
        if not rows:
            continue
        rows = np.array(rows)
        if key[1] == 'rotation':
            for i in range(1, n):
                if rows[i] @ rows[i - 1] < 0:
                    rows[i] *= -1
        glb.write(tracks[key]['output'], rows)
    return g['step'] * high / g['on'] / length

for path in sys.argv[1:] or [f'assets/chickens/{name}.glb' for name in ('chicken', 'chicken-farmer', 'chicken-military', 'chick')]:
    glb = Glb(path)
    pace = {clip['name']: steps(glb, clip, WALK if clip['name'] == 'Walk' else RUN) for clip in glb.j['animations'] if clip['name'] in ('Walk', 'Run')}
    for node in glb.nodes:
        if 'walk_speed_m_per_s' in node.get('extras', {}):
            node['extras'].update(walk_speed_m_per_s=round(pace['Walk'], 3), run_speed_m_per_s=round(pace['Run'], 3))
    glb.save()
    print(path, {name: round(float(v), 3) for name, v in pace.items()})
