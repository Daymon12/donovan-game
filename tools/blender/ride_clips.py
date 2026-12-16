# Lays the cruiser's rider (ride.json, from export-cruiser.py) on the game's kid, whose bones are others: used by export-kid.py.
# His hips, chest and head turn as the rider's do; his hands and feet go where the rider's are, the elbows and knees bending the same
# way; on the handlebars his hands wrap round the grips. Makes Kid_Ride_On (getting on, from the bike's left), Kid_Ride (sitting),
# Kid_Ride_Left and Kid_Ride_Right (his head turned into the lean; the bike itself leans him).
import bpy
import json
from mathutils import Matrix, Quaternion, Vector

P = 'mixamorig:'
UP, SIDE = Vector((0, 0, 1)), Vector((1, 0, 0))


def mat(rows):
    return Matrix(rows)


def turn(m):
    return m.to_quaternion()


# The turn from one pair of directions to another: the first matched exactly, the second as near as it can be.
def frame(main, other):
    x = main.normalized()
    z = x.cross(other).normalized()
    return Matrix((x, z.cross(x), z)).transposed()


def between(a, b, c, d):
    return (frame(c, d) @ frame(a, b).transposed()).to_quaternion()


# Where the middle joint goes: both halves their own length, bent toward the rider's own.
def middle(top, end, upper, lower, toward):
    way = end - top
    far = min(way.length, (upper + lower) * 0.999)
    way.normalize()
    end = top + way * far
    along = (upper ** 2 - lower ** 2 + far ** 2) / (2 * far)
    out = toward - top
    out = (out - way * out.dot(way)).normalized()
    return top + way * along + out * max(0, upper ** 2 - along ** 2) ** 0.5, end


class Rider:
    def __init__(self, rig, ride):
        self.rig, self.ride = rig, ride
        self.size = ride['size']
        self.rest = {b.name[len(P):]: b.matrix_local.copy() for b in rig.data.bones}
        self.floor = rig.location.z
        self.src = {n: mat(m) for n, m in ride['rest'].items()}

    # One frame: { bone: where it is, in the rig's own space }.
    def solve(self, pose, ground):
        rest, out = self.rest, {}
        src = {n: mat(m) for n, m in pose['bones'].items()}
        drop = Vector((0, 0, self.floor))
        at = {n: m.translation - drop for n, m in src.items()}
        spun = {n: turn(m) @ turn(self.src[n]).inverted() for n, m in src.items()}

        # The kid's joint for the rider's: the same place, with what differs between the two standing still.
        def joint(theirs, mine):
            apart = rest[mine].translation - (self.src[theirs].translation * self.size - drop)
            return at[theirs] + spun[theirs] @ apart

        def put(name, spin, place=None):
            parent = self.rig.data.bones[P + name].parent
            if place is None:
                up = parent.name[len(P):]
                place = out[up] @ (rest[up].inverted() @ rest[name].translation)
            out[name] = Matrix.Translation(place) @ (spin @ turn(rest[name])).to_matrix().to_4x4()

        hips, chest, head = spun['pelvis'], spun['chest'], spun['head']
        put('Hips', hips, joint('pelvis', 'Hips'))
        for name, k in (('Spine', 0.34), ('Spine1', 0.67), ('Spine2', 1)):
            put(name, hips.slerp(chest, k))
        put('Neck', chest.slerp(head, 0.5))
        put('Head', head)
        for side, s in (('Left', 'L'), ('Right', 'R')):
            self.leg(side, s, at, spun, joint, put, out)
            self.arm(side, s, pose, at, src, spun, put, out)
        return out

    def leg(self, side, s, at, spun, joint, put, out):
        hip, knee, ankle = (self.rest[side + n].translation for n in ('UpLeg', 'Leg', 'Foot'))
        put(side + 'UpLeg', Quaternion())  # (only for its place)
        top = out[side + 'UpLeg'].translation.copy()
        mid, end = middle(top, joint('foot.' + s, side + 'Foot'), (knee - hip).length, (ankle - knee).length, at['shin.' + s])
        bend = (mid - top).cross(end - mid).normalized()
        put(side + 'UpLeg', between(knee - hip, SIDE, mid - top, bend))
        put(side + 'Leg', between(ankle - knee, SIDE, end - mid, bend))
        put(side + 'Foot', spun['foot.' + s])
        put(side + 'ToeBase', spun['foot.' + s])

    def arm(self, side, s, pose, at, src, spun, put, out):
        sign = 1 if s == 'L' else -1
        rest, grip = self.rest, pose['curl'][s]
        shoulder, elbow, wrist = (rest[side + n].translation for n in ('Arm', 'ForeArm', 'Hand'))
        fingers = (rest[side + 'HandMiddle1'].translation - wrist).normalized()
        put(side + 'Shoulder', spun['chest'])
        put(side + 'Arm', Quaternion())
        top = out[side + 'Arm'].translation.copy()
        # Free, his hand hangs as the rider's does (the thumb forward when the arm hangs); on the bar, the fingers go over the grip.
        hang = between(fingers, Vector((0, -1, 0)), turn(self.src['hand.' + s]) @ Vector((0, 1, 0)), Vector((0, -1, 0)))
        free = spun['hand.' + s] @ hang
        inner, outer = (Vector(p) - Vector((0, 0, self.floor)) for p in self.ride['grips'][s])
        axis = (inner - outer).normalized()
        point = turn(src['hand.' + s]) @ Vector((0, 1, 0))
        over = (point - axis * point.dot(axis)).normalized()
        wrapped = between(fingers, Vector((0, -1, 0)), over, axis)
        hand = free.slerp(wrapped, grip)
        palm = (inner + outer) / 2 - over * HOLD['back'] + over.cross(axis) * -sign * HOLD['up']
        mid, end = middle(top, at['hand.' + s].lerp(palm, grip), (elbow - shoulder).length, (wrist - elbow).length, at['forearm.' + s])
        bend = (mid - top).cross(end - mid).normalized()
        put(side + 'Arm', between(elbow - shoulder, -UP * sign, mid - top, bend))
        put(side + 'ForeArm', between(wrist - elbow, -UP * sign, end - mid, bend))
        put(side + 'Hand', hand)
        across = hand @ Vector((0, -1, 0))
        put(side + 'HandMiddle1', Quaternion(across, -sign * HOLD['curl'] * grip) @ hand)
        along = hand @ fingers
        put(side + 'HandThumb1', Quaternion(along, sign * HOLD['thumb'] * grip) @ hand)


# How his hand sits on a grip: back: from the grip's middle to his wrist; up: how far over it; curl, thumb: how far they close (radians).
HOLD = {'back': -0.01, 'up': 0.1, 'curl': 1.9, 'thumb': 0.9}


def add_clips(rig, path, fps):
    ride = json.load(open(path))
    rider = Rider(rig, ride)
    clips = {'Kid_Ride_On': ride['on'], 'Kid_Ride': [ride['on'][-1]] * 2, 'Kid_Ride_Left': [ride['left']] * 2, 'Kid_Ride_Right': [ride['right']] * 2}
    for name, poses in clips.items():
        action = bpy.data.actions.new(name)
        rig.animation_data.action = action
        for i, pose in enumerate(poses):
            solved = rider.solve(pose, 0)
            at = 1 + i * fps / ride['fps']
            for bone in rig.pose.bones:
                own, up = bone.name[len(P):], bone.parent and bone.parent.name[len(P):]
                basis = rider.rest[own].inverted() @ solved[own]
                if up:
                    basis = (rider.rest[up].inverted() @ rider.rest[own]).inverted() @ (solved[up].inverted() @ solved[own])
                place, spin, _ = basis.decompose()
                if i and bone.rotation_quaternion.dot(spin) < 0:
                    spin.negate()
                bone.rotation_mode = 'QUATERNION'
                bone.location, bone.rotation_quaternion, bone.scale = place, spin, (1, 1, 1)
                for path_ in ('location', 'rotation_quaternion', 'scale'):
                    bone.keyframe_insert(path_, frame=at, group=bone.name)
        for curve in action.fcurves:
            for key in curve.keyframe_points:
                key.interpolation = 'LINEAR'
        rig.animation_data.action = None
        track = rig.animation_data.nla_tracks.new()
        track.name = name
        track.strips.new(name, 1, action)
        track.mute = True
