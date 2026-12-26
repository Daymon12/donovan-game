# Gives the player his eyelids, so he can blink: python tools/blender/kid_eyelids.py <kid.glb> <out.glb> (after kid-into-game.py; plain
# Python with numpy and PIL). His eyes are painted balls set into his face. Each lid is a sheet of his own skin colour with a dark lash
# line at its edge, tucked away under the upper rim; the shapes Blink_1 to Blink_4 draw it down over the ball a quarter at a time, so it
# keeps to the ball's curve (kit/blink.js moves them). They ride his head bone.
import io
import json
import struct
import sys
import numpy as np
from PIL import Image

SRC, OUT = sys.argv[1:3]
FACE, BOX, FINE = 'StreetRaider2_Near', (-.155, .155, 1.27, 1.40), 4000  # (BOX: where his eyes are, metres; FINE: samples a metre)
COLUMNS, ROWS, STEPS, LASH, OVER, TUCK = 18, 7, 4, .0032, .0012, .004  # (LASH: how thick the lash line is; OVER: how far the
# lid floats over the ball; TUCK: how far it runs on behind the rim at each corner)
KINDS, SIZES = {5121: 'u1', 5123: 'u2', 5125: 'u4', 5126: 'f4'}, {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
raw = open(SRC, 'rb').read()
n = struct.unpack('<I', raw[12:16])[0]
j, body = json.loads(raw[20:20 + n]), bytearray(raw[28 + n:])
if any(x['name'] == 'StreetRaider2_Eyelids' for x in j['nodes']):
    sys.exit('he has his eyelids already')


def data(i):
    a = j['accessors'][i]
    v = j['bufferViews'][a['bufferView']]
    at = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    return np.frombuffer(bytes(body), KINDS[a['componentType']], a['count'] * SIZES[a['type']], at).reshape(a['count'], -1)


node = next(x for x in j['nodes'] if x['name'] == FACE)
skin = j['meshes'][node['mesh']]['primitives'][0]
P, UV = [data(skin['attributes'][k]).astype(float) for k in ('POSITION', 'TEXCOORD_0')]
T = data(skin['indices']).reshape(-1, 3).astype(int)
paint = j['images'][j['textures'][j['materials'][skin['material']]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]
v = j['bufferViews'][paint['bufferView']]
tex = np.asarray(Image.open(io.BytesIO(bytes(body[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]))).convert('RGB')).astype(int)


# His face straight from the front: how far forward each point is, and its colour.
def look():
    x0, x1, y0, y1 = BOX
    w, h = int((x1 - x0) * FINE), int((y1 - y0) * FINE)
    Z, U = np.full((h, w), -9.), np.zeros((h, w, 2))
    X, Y = np.meshgrid(x0 + (np.arange(w) + .5) / FINE, y0 + (np.arange(h) + .5) / FINE)
    for t in T:
        a, b, c = P[t]
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        lo, hi = P[t].min(0), P[t].max(0)
        if d <= 1e-12 or hi[2] < 0 or hi[0] < x0 or lo[0] > x1 or hi[1] < y0 or lo[1] > y1:
            continue
        s = np.s_[max(0, int((lo[1] - y0) * FINE)):int((hi[1] - y0) * FINE) + 2, max(0, int((lo[0] - x0) * FINE)):int((hi[0] - x0) * FINE) + 2]
        u = ((X[s] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y[s] - a[1])) / d
        k = ((b[0] - a[0]) * (Y[s] - a[1]) - (X[s] - a[0]) * (b[1] - a[1])) / d
        z = a[2] + u * (b[2] - a[2]) + k * (c[2] - a[2])
        ok = (u >= -1e-6) & (k >= -1e-6) & (u + k <= 1 + 1e-6) & (z > Z[s])
        Z[s][ok] = z[ok]
        U[s][ok] = (UV[t[0]] + u[..., None] * (UV[t[1]] - UV[t[0]]) + k[..., None] * (UV[t[2]] - UV[t[0]]))[ok]
    size = np.array(tex.shape[1::-1])
    at = np.clip((U * size).astype(int), 0, size - 1)
    return X, Y, Z, tex[at[..., 1], at[..., 0]]


# Everything of `inside` joined to the middle of his eye.
def joined(inside, start):
    seen = np.zeros_like(inside)
    seen[start] = True
    while True:
        more = seen.copy()
        more[1:] |= seen[:-1]
        more[:-1] |= seen[1:]
        more[:, 1:] |= seen[:, :-1]
        more[:, :-1] |= seen[:, 1:]
        more &= inside
        if (more == seen).all():
            return seen
        seen = more


X, Y, Z, C = look()
eyelike = (C[..., 0] - C[..., 2] < 26) & (Z > 0)
points, shapes, normals, lids, lashes, colours = [], [[] for _ in range(STEPS)], [], [], [], []
for side in (-1, 1):
    middle = (int((1.334 - BOX[2]) * FINE), int((side * .07 - BOX[0]) * FINE))
    eye = joined(eyelike, middle)
    across = np.where(eye.any(0))[0]
    top, bottom = [np.array([f(np.where(eye[:, c])[0]) for c in across]) / FINE + BOX[2] for f in (np.max, np.min)]
    xs = across / FINE + BOX[0]
    # The ball, evened out: z as a curve of x and y, lifted clear of its facets.
    form = lambda x, y: np.stack([x * 0 + 1, x, y, x * x, x * y, y * y, x ** 3, x * x * y, x * y * y, y ** 3], -1)
    mx, my = xs.mean(), (top.max() + bottom.min()) / 2
    fit = np.linalg.lstsq(form((X[eye] - mx) * 10, (Y[eye] - my) * 10), Z[eye], rcond=None)[0]
    lift = OVER + max(0, np.percentile(Z[eye] - form((X[eye] - mx) * 10, (Y[eye] - my) * 10) @ fit, 99))
    depth = np.where(eye, Z, -9.)

    # How far forward the lid lies at x, y: clear of the evened ball, and of every facet within 5 mm.
    def ball(x, y):
        c, r, near = int((x - BOX[0]) * FINE), int((y - BOX[2]) * FINE), int(.005 * FINE)
        facets = depth[max(0, r - near):r + near, max(0, c - near):c + near]
        return max(form(np.float64((x - mx) * 10), np.float64((y - my) * 10)) @ fit + lift, facets.max() + .0005 if facets.size else -9.)
    k = (1 - np.cos(np.linspace(0, np.pi, COLUMNS))) / 2
    smooth = lambda line: np.interp(gx, xs, np.convolve(np.pad(line, 12, 'edge'), np.ones(25) / 25, 'valid'))
    gx = xs[0] - TUCK + (xs[-1] - xs[0] + 2 * TUCK) * k
    # (at the corners the lid is as tall as the opening is a little further in: the opening ends blunt, not in a point)
    wide = lambda line, f: np.array([f(line[max(0, i - 28):i + 29]) for i in range(len(line))])
    hi, lo = smooth(wide(top, np.max)) + .0015, smooth(wide(bottom, np.min)) + .0022 - .004 * np.abs(2 * k - 1) ** 3
    first = len(points)
    down = np.r_[np.linspace(0, 1, ROWS), 1.]
    for r, part in enumerate(down):
        for c in range(COLUMNS):
            x = gx[c]
            edge = r == len(down) - 1  # (the last row: the lash line's lower side)

            def at(shut):
                y = hi[c] + (lo[c] - hi[c]) * shut * part - (LASH * min(1, 3 * shut) * np.sin(np.pi * np.clip(k[c], .04, .96)) if edge else 0)
                return np.array([x, y, ball(x, y) + (.0006 if edge else 0)])
            rest = np.array([x, hi[c] + .001, ball(x, hi[c]) - .003])  # (tucked away behind the upper rim)
            full = at(1.)
            e = 1e-4
            slope = np.array([ball(x - e, full[1]) - ball(x + e, full[1]), ball(x, full[1] - e) - ball(x, full[1] + e), 2 * e])
            points.append(rest)
            for i, shape in enumerate(shapes):
                shape.append(at((i + 1) / STEPS) - rest)
            normals.append(slope / np.linalg.norm(slope))
    for r in range(len(down) - 1):
        for c in range(COLUMNS - 1):
            a, b = first + r * COLUMNS + c, first + (r + 1) * COLUMNS + c
            (lashes if r == len(down) - 2 else lids).extend([a, b, b + 1, a, b + 1, a + 1])
    above = (Y > np.interp(X, xs, top) + .006) & (Y < np.interp(X, xs, top) + .014) & (np.abs(X - mx) < .025)
    colours.append(np.median(C[above], 0))
    print('Q eye', side, 'x', np.round([xs[0], xs[-1]], 3), 'y', np.round([bottom.min(), top.max()], 3), 'lifted mm', round(lift * 1000, 1), 'skin', colours[-1])


def add(values, kind, form, target=None, bounds=False):
    body.extend(b'\0' * (-len(body) % 4))
    values = np.asarray(values, form)
    j['bufferViews'].append({'buffer': 0, 'byteOffset': len(body), 'byteLength': values.nbytes, **({'target': target} if target else {})})
    body.extend(values.tobytes())
    a = {'bufferView': len(j['bufferViews']) - 1, 'componentType': {'f4': 5126, 'u2': 5123, 'u1': 5121}[form], 'count': len(values), 'type': kind}
    if bounds:
        a.update(min=[float(x) for x in values.min(0)], max=[float(x) for x in values.max(0)])
    j['accessors'].append(a)
    return len(j['accessors']) - 1


count = len(points)
bone = next(i for i, x in enumerate(j['skins'][node['skin']]['joints']) if j['nodes'][x]['name'] == 'Head')
fields = {'POSITION': add(points, 'VEC3', 'f4', 34962, True), 'NORMAL': add(normals, 'VEC3', 'f4', 34962),
          'JOINTS_0': add([[bone, 0, 0, 0]] * count, 'VEC4', 'u1', 34962), 'WEIGHTS_0': add([[1, 0, 0, 0]] * count, 'VEC4', 'f4', 34962)}
moves = [{'POSITION': add(s, 'VEC3', 'f4', None, True)} for s in shapes]
tint = lambda rgb: [*[float(x) for x in (np.asarray(rgb) / 255) ** 2.2], 1.]
parts = []
for name, rgb, faces in (('StreetRaider2_Eyelid', np.mean(colours, 0) * [.97, .93, .92], lids), ('StreetRaider2_Lash', (52, 30, 24), lashes)):
    j['materials'].append({'name': name, 'doubleSided': True,
                           'pbrMetallicRoughness': {'baseColorFactor': tint(rgb), 'metallicFactor': 0, 'roughnessFactor': .78}})
    parts.append({'attributes': fields, 'indices': add(np.array(faces)[:, None], 'SCALAR', 'u2', 34963), 'material': len(j['materials']) - 1, 'targets': moves})
j['meshes'].append({'name': 'StreetRaider2_Eyelids', 'primitives': parts, 'weights': [0] * STEPS,
                    'extras': {'targetNames': [f'Blink_{i + 1}' for i in range(STEPS)]}})
j['nodes'].append({'name': 'StreetRaider2_Eyelids', 'mesh': len(j['meshes']) - 1, 'skin': node['skin']})
next(x for x in j['nodes'] if x['name'] == 'StreetRaider2_Rig')['children'].append(len(j['nodes']) - 1)
body.extend(b'\0' * (-len(body) % 4))
j['buffers'] = [{'byteLength': len(body)}]
text = json.dumps(j, separators=(',', ':')).encode()
text += b' ' * (-len(text) % 4)
open(OUT, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(body)) + struct.pack('<I4s', len(text), b'JSON') + text
                      + struct.pack('<I4s', len(body), b'BIN\0') + bytes(body))
print('Q', OUT, (28 + len(text) + len(body)) // 1024, 'KB', (len(lids) + len(lashes)) // 3, 'triangles')
