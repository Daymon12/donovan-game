// Who sits where in the jeep (S164, S167), the same rules on every planet. Three places: the wheel ('driver'), the gun on the open
// deck ('gunner') and the passenger seat ('passenger'). The first person in drives; the second takes the gun (and shoots: point and
// hold); a person can switch only to a place that is free, so with two people in it nobody switches. A chicken riding along takes the
// passenger seat and never the gun (the UTV's turret has no chicken gunner, S602). A person who gets out frees their place, and
// someone else can get into whatever is free. When the last person gets out, the chickens get out too and follow on foot. The gun
// shoots with a person on it while someone else drives: one person alone cannot (shoots()). A chicken of DRIVE_RANK or more in the
// passenger seat swaps with the person at the wheel (S183): it drives where he points and he takes the gun; switching again swaps them
// back. createSeats() keeps the riders: { who, kind: 'person' | 'chicken', trained?, rank? } by place.

export const SEATS = Object.freeze(['driver', 'gunner', 'passenger']);
import { LEADER_RANK } from '../core/chickens.js';

export const DRIVE_RANK = LEADER_RANK; // (a chicken this rank or higher can take the wheel, S183)
const canDrive = rider => rider?.kind === 'chicken' && (rider.rank ?? 0) >= DRIVE_RANK;

export function createSeats({ overflow = () => false } = {}) {
  const at = { driver: null, gunner: null, passenger: null };
  const seatOf = who => SEATS.find(seat => at[seat]?.who === who) ?? null;
  const people = () => SEATS.filter(seat => at[seat]?.kind === 'person').length;
  const api = {
    seatOf,
    rider: seat => at[seat],
    get people() {
      return people();
    },
    // A person gets in: the wheel if it is free (a chicken at it moves over to the passenger seat), else the gun, else nothing. A
    // chicken gets in: the passenger seat if it is free, else nothing. Returns the place, or null.
    board(who, { kind = 'person', trained = false, rank = 0 } = {}) {
      if (seatOf(who)) return seatOf(who);
      const rider = { who, kind, trained, rank };
      if (kind === 'chicken') {
        if (at.passenger) return null;
        at.passenger = rider;
        return 'passenger';
      }
      if (!at.driver) at.driver = rider;
      else if (at.driver.kind === 'chicken') { // (a chicken at the wheel gives it up to a person, S183)
        if (!at.passenger) at.passenger = at.driver;
        else if (!overflow(at.driver)) return null;
        at.driver = rider;
      } else if (!at.gunner) at.gunner = rider;
      else return null;
      return seatOf(who);
    },
    // A person moves between the wheel and the gun, only to a place that is free. With a chicken that can drive beside him, it takes
    // the wheel and he the gun, and back. Returns the new place, or null when they cannot switch (two people in the jeep).
    switchSeat(who) {
      const seat = seatOf(who), me = at[seat];
      if (seat === 'driver' && !at.gunner && canDrive(at.passenger)) { // (a chicken that can drive takes the wheel, S183)
        [at.driver, at.gunner, at.passenger] = [at.passenger, me, null];
        return 'gunner';
      }
      if (seat === 'gunner' && at.driver?.kind === 'chicken' && !at.passenger) { // (and back)
        [at.driver, at.gunner, at.passenger] = [me, null, at.driver];
        return 'driver';
      }
      const other = seat === 'driver' ? 'gunner' : seat === 'gunner' ? 'driver' : null;
      if (!other || at[other]) return null;
      [at[other], at[seat]] = [me, null];
      return other;
    },
    // A person gets out. When nobody is left, the chickens get out too: returns the chickens that now follow on foot.
    leave(who) {
      const seat = seatOf(who);
      if (!seat) return [];
      at[seat] = null;
      if (people()) return [];
      const out = SEATS.map(s => at[s]).filter(Boolean).map(r => r.who);
      SEATS.forEach(s => { at[s] = null; });
      return out;
    },
    // The gun shoots with a person on it while someone else drives, a person or a chicken (one person alone cannot).
    shoots: () => at.gunner?.kind === 'person' && !!at.driver,
  };
  return api;
}
