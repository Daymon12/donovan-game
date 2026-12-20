# Packs meshes for the game's src/kit/packed.js: what export-orbit.py and export-capsule.py write their files with.
#
# File (little-endian): 'PAK1', int32 header length, the header (JSON, padded with spaces to 4 bytes), then the parts' arrays, each at a
# multiple of 4: places int16 x4 (x, y, z, 0; times the part's scale, plus its middle), normals int8 x4 (only where the header says
# so), colours uint8 x4 (sRGB and alpha; one a place, or one a triangle where the header says faces), corners uint16 x3 a triangle.
# A part: { name, kind (lit, glow, glass or add), middle, scale, verts, corners, normals, faces, at }.
import json, os, struct
from array import array

LIMIT = 65000  # (the most places in a part)
METAL = 0.35  # (how much darker bare metal is drawn: the game has no reflections)


def srgb(c):
    c = max(0.0, min(1.0, c))
    return round(255 * (12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055))


def game(v):
    return (v[0], v[2], v[1])


class Part:
    def __init__(self, name, kind, normals, faces):
        self.name, self.kind, self.normals, self.faces = name, kind, normals, faces
        self.seen, self.rows, self.corners, self.paint = {}, [], [], []

    def corner(self, at, normal, colour):
        key = (round(at[0], 3), round(at[1], 3), round(at[2], 3), normal, None if self.faces else colour)
        if key not in self.seen:
            self.seen[key] = len(self.rows)
            self.rows.append((at, normal, colour))
        if self.faces and len(self.corners) % 3 == 0:
            self.paint.append(colour)
        self.corners.append(self.seen[key])


class Pack:
    def __init__(self):
        self.parts, self.extra = {}, {}

    def part(self, name, kind, normals=False, faces=False):
        n = 0
        while True:
            p = self.parts.setdefault((name, kind, n), Part(name, kind, normals, faces))
            if len(p.rows) < LIMIT:
                return p
            n += 1

    def write(self, file):
        head, body = [], b''
        for p in self.parts.values():
            if not p.corners:
                continue
            lo = [min(r[0][k] for r in p.rows) for k in range(3)]
            hi = [max(r[0][k] for r in p.rows) for k in range(3)]
            mid, scale = [(a + b) / 2 for a, b in zip(lo, hi)], max(b - a for a, b in zip(lo, hi)) / 2 / 32767
            head.append({'name': p.name, 'kind': p.kind, 'middle': [round(m, 5) for m in mid], 'scale': scale, 'verts': len(p.rows),
                         'corners': len(p.corners), 'normals': p.normals, 'faces': p.faces, 'at': len(body)})
            body += array('h', [q for at, _, _ in p.rows for q in (*(max(-32767, min(32767, round((at[k] - mid[k]) / scale)))
                                                                     for k in range(3)), 0)]).tobytes()
            if p.normals:
                body += array('b', [q for _, n, _ in p.rows for q in (*n, 0)]).tobytes()
            body += bytes(q for c in (p.paint if p.faces else [r[2] for r in p.rows]) for q in c)
            corners = array('H', p.corners).tobytes()
            body += corners + b'\0' * (-len(corners) % 4)
        text = json.dumps({**self.extra, 'parts': head}, separators=(',', ':')).encode()
        text += b' ' * (-len(text) % 4)
        open(file, 'wb').write(b'PAK1' + struct.pack('<i', len(text)) + text + body)
        print(os.path.basename(file), len(text) + len(body) + 8, 'bytes,', sum(h['corners'] for h in head) // 3, 'triangles,', len(head), 'parts')


# What a material is in the game: its kind, its colour, and the name of the colours painted on the mesh when it uses those.
def look(m):
    node = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if m and m.node_tree else None
    if not node:
        c = m.diffuse_color if m else (0.5, 0.5, 0.5, 1)
        return 'lit', tuple(srgb(c[k]) for k in range(3)) + (255,), None
    get = lambda name: node.inputs[name].default_value
    base, shine, power, alpha = get('Base Color'), get('Emission'), get('Emission Strength'), get('Alpha')
    glows = power > 0.5 and max(shine[:3]) > 0.001
    if glows:
        rgb = [shine[k] * power + base[k] * 0.2 for k in range(3)]
    else:
        rgb = [base[k] * (1 - METAL * get('Metallic')) for k in range(3)]
    painted = next((n.layer_name for n in m.node_tree.nodes if n.type == 'VERTEX_COLOR'), None) if node.inputs['Base Color'].is_linked else None
    kind = 'glass' if alpha < 0.99 else 'glow' if glows else 'lit'
    return kind, tuple(srgb(c) for c in rgb) + (round(alpha * 255),), painted


def add_mesh(pack, obj, name_of, to, deps):
    shown = obj.evaluated_get(deps)
    mesh = shown.to_mesh()
    mesh.calc_normals_split()
    mesh.calc_loop_triangles()
    turn, looks = to.to_3x3().inverted().transposed(), [look(m) for m in mesh.materials] or [look(None)]
    flip = to.to_3x3().determinant() < 0
    for t in mesh.loop_triangles:
        kind, flat, painted = looks[min(t.material_index, len(looks) - 1)]
        layer = mesh.color_attributes.get(painted) if painted else None
        part = pack.part(name_of, kind, True)
        for loop in (reversed(t.loops) if flip else t.loops):
            at = to @ mesh.vertices[mesh.loops[loop].vertex_index].co
            n = (turn @ mesh.loops[loop].normal).normalized()
            c = flat
            if layer:
                c = tuple(srgb(q) for q in layer.data[loop if layer.domain == 'CORNER' else mesh.loops[loop].vertex_index].color[:3]) + (255,)
            part.corner(game(at), tuple(round(127 * q) for q in game(n)), c)
    shown.to_mesh_clear()
