// Who sits where in the jeep (S164, S167), the same rules on every planet. Three seats: the wheel ('driver'), the gun ('gunner') and
// the passenger seat ('passenger'). The first person in drives; the second takes the gun (and shoots: point and hold); a person
// can switch seats only to a seat that is free, so with two people in it nobody switches. A chicken riding along takes the passenger
// seat and stays there, but a trained one goes on the gun when the gun is free. A person who gets out frees their seat, and someone
// else can get into whatever seat is free. When the last person gets out, the chickens get out too and follow on foot. The gun
// shoots with a trained chicken on it, or a person on it while someone else drives: one person alone cannot (shoots()).
// A chicken of DRIVE_RANK or more on the gun swaps with the person at the wheel (S183): it drives where he points and he shoots;
// switching again swaps them back. createSeats() keeps the riders: { who, kind: 'person' | 'chicken', trained?, rank? } by seat.

export const SEATS = Object.freeze(['driver', 'gunner', 'passenger']);
import { LEADER_RANK } from '../core/chickens.js';

export const DRIVE_RANK = LEADER_RANK; // (a chicken this rank or higher can take the wheel, S183)
const canDrive = rider => rider?.kind === 'chicken' && (rider.rank ?? 0) >= DRIVE_RANK;

export function createSeats({ overflow = () => false } = {}) {
  const at = { driver: null, gunner: null, passenger: null };
  const seatOf = who => SEATS.find(seat => at[seat]?.who === who) ?? null;
  const people = () => SEATS.filter(seat => at[seat]?.kind === 'person').length;
  // A trained chicken on the passenger seat moves up to the gun whenever the gun is free.
  const settleChickens = () => {
    const rider = at.passenger;
    if (rider?.kind === 'chicken' && (rider.trained || canDrive(rider)) && !at.gunner) [at.gunner, at.passenger] = [rider, null];
  };
  const api = {
    seatOf,
    rider: seat => at[seat],
    get people() {
      return people();
    },
    // A person gets in: the wheel if it is free, else the gun (a chicken on the gun goes back to the passenger seat), else nothing.
    // A chicken gets in: the gun if it is trained (or gun is asked) and the gun is free, else the passenger seat. Returns the seat, or null.
    board(who, { kind = 'person', trained = false, rank = 0, gun = false } = {}) {
      if (seatOf(who)) return seatOf(who);
      const rider = { who, kind, trained, rank };
      if (kind === 'chicken') {
        const seat = !at.gunner && (gun || trained || canDrive(rider)) ? 'gunner' : !at.passenger ? 'passenger' : null;
        if (!seat) return null;
        at[seat] = rider;
        settleChickens();
        return seatOf(who);
      }
      if (!at.driver) at.driver = rider;
      else if (at.driver.kind === 'chicken') { // (a chicken at the wheel gives it up to a person, S183)
        const free = !at.gunner ? 'gunner' : !at.passenger ? 'passenger' : null;
        if (free) at[free] = at.driver;
        else if (!overflow(at.driver)) return null;
        at.driver = rider;
      } else if (!at.gunner || at.gunner.kind === 'chicken') {
        if (at.gunner) {
          if (!at.passenger) at.passenger = at.gunner;
          else if (!overflow(at.gunner)) return null;
        }
        at.gunner = rider;
      } else return null;
      return seatOf(who);
    },
    // A person moves to the other seat of the two (wheel or gun), only when that seat is free of people. A chicken on the gun gives it
    // up for a person. Returns the new seat, or null when they cannot switch (two people in the jeep).
    switchSeat(who) {
      const seat = seatOf(who), me = at[seat];
      if (seat === 'driver' && canDrive(at.gunner)) { // (a chicken that can drive takes the wheel, and he the gun, S183)
        [at.driver, at.gunner] = [at.gunner, me];
        return 'gunner';
      }
      if (seat === 'gunner' && at.driver?.kind === 'chicken') { // (and back)
        [at.driver, at.gunner] = [me, at.driver];
        return 'driver';
      }
      const other = seat === 'driver' ? 'gunner' : seat === 'gunner' ? 'driver' : null;
      if (!other || at[other]?.kind === 'person') return null;
      const chicken = at[other];
      if (chicken && at.passenger && at.passenger !== chicken) return null;
      at[other] = at[seat];
      at[seat] = null;
      if (chicken) at.passenger = chicken;
      settleChickens();
      return other;
    },
    // A person gets out. When nobody is left, the chickens get out too: returns the chickens that now follow on foot.
    leave(who) {
      const seat = seatOf(who);
      if (!seat) return [];
      at[seat] = null;
      settleChickens();
      if (people()) return [];
      const out = SEATS.map(s => at[s]).filter(Boolean).map(r => r.who);
      SEATS.forEach(s => { at[s] = null; });
      return out;
    },
    // A trained chicken on the gun shoots; a person on it shoots only while someone else drives, a person or a chicken (one person
    // alone cannot).
    shoots: () => (at.gunner?.kind === 'chicken' ? !!at.gunner.trained : !!at.gunner && !!at.driver),
  };
  return api;
}
