// The vehicle he is on other than the jeep (which has seats and a gun of its own, kit/site/jeep.js): the tractor or the cruiser. Each
// is a kit with { node, drive, driving, floating, steer(point), boost(), lift, placeLifted, finishLift, toPad }, so the controls, the
// Force and the taps treat them the same.
export const rides = s => [s.tractor, s.cruiser].filter(Boolean);
export const ridden = s => rides(s).find(kit => kit.driving) ?? null;
export const floatingRide = s => rides(s).find(kit => kit.floating) ?? null;
