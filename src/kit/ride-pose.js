// How he rides the cruiser (S494): the owner's animation of getting on (Kid_Ride_On, from the bike's left), sitting (Kid_Ride) and turning
// his head into the lean (Kid_Ride_Left, Kid_Ride_Right), laid on his bones each frame after the clips. He is placed at the bike's own
// middle: the clips bring him from beside it onto the seat. person.riding says what to show: { at: how far on he is (0 beside it, 1
// seated; run backward he gets off), lean: -1 left to 1 right; tip and slide, how the
// bike tips him and where he still is off the first frame, are explorer.js's }.

export const RIDE_CLIPS = Object.freeze({ on: 'Kid_Ride_On', sit: 'Kid_Ride', left: 'Kid_Ride_Left', right: 'Kid_Ride_Right' });
export const RIDE = Object.freeze({ outMs: 200, looks: 0.7 }); // (off the bike, his limbs ease from the clip's first frame into how he stands;
// looks: from how far on he starts to turn his head into a lean, all the way once he sits)

// A clip as a function of how far through it (0 to 1): [[node, property, value]].
export function reader(clip, properties = ['rotationQuaternion', 'position']) {
  const parts = clip.targetedAnimations.filter(t => properties.includes(t.animation.targetProperty));
  return k => parts.map(({ target, animation }) => [target, animation.targetProperty, animation.evaluate(clip.from + (clip.to - clip.from) * k).clone()]);
}

// clips: his animation groups. Returns null when the riding clips are not all there.
export function createRidePose(clips) {
  const found = Object.fromEntries(Object.entries(RIDE_CLIPS).map(([key, name]) => [key, clips.find(c => c.name === name)]));
  if (!Object.values(found).every(Boolean)) return null;
  const on = reader(found.on), [left, right, sit] = ['left', 'right', 'sit'].map(key => reader(found[key])(0));
  // (only what differs between sitting and looking aside: his neck and head)
  const looks = new Set(left.filter(([, property, value], i) => property === 'rotationQuaternion'
    && Math.abs(BABYLON.Quaternion.Dot(value, sit[i][2])) < 0.9999).map(([node]) => node));
  let last = null, out = 0;
  const put = pose => { for (const [node, property, value] of pose) node[property].copyFrom(value); };
  return {
    update(dtMs, riding) {
      if (riding) {
        last = riding.at < 1 ? on(Math.max(0, riding.at)) : sit;
        put(last);
        const seen = Math.max(0, Math.min(1, (riding.at - RIDE.looks) / (1 - RIDE.looks)));
        const k = Math.max(-1, Math.min(1, riding.lean ?? 0)) * seen, side = k < 0 ? left : right;
        if (k) for (const [node, property, value] of side) {
          if (property === 'rotationQuaternion' && looks.has(node)) node[property].copyFrom(BABYLON.Quaternion.Slerp(node[property], value, Math.abs(k)));
        }
        out = RIDE.outMs;
      } else if (out > 0) {
        out = Math.max(0, out - dtMs);
        const k = out / RIDE.outMs; // (only his limbs: where he stands is his own again)
        for (const [node, property, value] of last) {
          if (property === 'rotationQuaternion') node[property].copyFrom(BABYLON.Quaternion.Slerp(node[property], value, k * k * (3 - 2 * k)));
        }
      }
    },
  };
}
