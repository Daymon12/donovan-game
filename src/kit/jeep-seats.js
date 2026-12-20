// Who sits where in the jeep (S164, S167), the same rules on every planet. Three places: the wheel ('driver'), the gun on the open
// deck ('gunner') and the passenger seat ('passenger'). The first person in drives; the second takes the gun (and shoots: point and
// hold); a person can switch only to a place with no person in it, so with two people in it nobody switches. A chicken riding along
// takes the passenger seat; a military one (trained) goes on the gun whenever it is free, and no other chicken does (S618). A person
// who gets out frees their place, and someone else can get into whatever is free. When the last person gets out, the chickens get out
// too and follow on foot. The gun shoots with a military chicken on it, or a person on it while someone else drives: one person alone
// cannot (shoots()). A chicken of DRIVE_RANK or more swaps with the person at the wheel (S183): it drives where he points and he takes
// the gun; switching again swaps them back. createSeats() keeps the riders: { who, kind: 'person' | 'chicken', trained?, rank? }.

export const SEATS = Object.freeze(['driver', 'gunner', 'passenger']);
import { LEADER_RANK } from '../core/chickens.js';

export const DRIVE_RANK = LEADER_RANK; // (a chicken this rank or higher can take the wheel, S183)
const canDrive = rider => rider?.kind === 'chicken' && (rider.rank ?? 0) >= DRIVE_RANK;

export function createSeats({ overflow = () => false } = {}) {
  const at = { driver: null, gunner: null, passenger: null };
  const seatOf = who => SEATS.find(seat => at[seat]?.who === who) ?? null;
  const people = () => SEATS.filter(seat => at[seat]?.kind === 'person').length;
  // A military chicken in the passenger seat goes on the gun whenever the gun is free (S618).
  const settleChickens = () => {
    if (at.passenger?.kind === 'chicken' && at.passenger.trained && !at.gunner) [at.gunner, at.passenger] = [at.passenger, null];
  };
  const api = {
    seatOf,
    rider: seat => at[seat],
    get people() {
      return people();
    },
    // A person gets in: the wheel if it is free or a chicken's, else the gun if it is, else nothing; the chicken moves over. A chicken
    // gets in: the gun if it is military and the gun is free, else the passenger seat, else nothing. Returns the place, or null.
    board(who, { kind = 'person', trained = false, rank = 0 } = {}) {
      if (seatOf(who)) return seatOf(who);
      const rider = { who, kind, trained, rank };
      if (kind === 'chicken') {
        const seat = trained && !at.gunner ? 'gunner' : !at.passenger ? 'passenger' : null;
        if (seat) at[seat] = rider;
        return seat;
      }
      if (!at.driver) at.driver = rider;
      else if (at.driver.kind === 'chicken') { // (a chicken at the wheel gives it up to a person, S183)
        if (!at.passenger) at.passenger = at.driver;
        else if (!overflow(at.driver)) return null;
        at.driver = rider;
        settleChickens();
      } else if (at.gunner?.kind !== 'person') { // (a chicken on the gun gives it up to a person)
        if (at.gunner && at.passenger && !overflow(at.gunner)) return null;
        if (at.gunner && !at.passenger) at.passenger = at.gunner;
        at.gunner = rider;
      } else return null;
      return seatOf(who);
    },
    // A person moves between the wheel and the gun, only to a place with no person in it. A chicken that can drive takes the wheel he
    // leaves, and gives it back; one on the gun he takes moves to the passenger seat. Returns the new place, or null when he cannot.
    switchSeat(who) {
      const seat = seatOf(who), me = at[seat];
      if (seat === 'driver' && at.gunner?.kind !== 'person') {
        const gunner = at.gunner;
        if (canDrive(gunner)) [at.driver, at.gunner] = [gunner, me]; // (S183)
        else if (canDrive(at.passenger)) [at.driver, at.gunner, at.passenger] = [at.passenger, me, gunner];
        else if (gunner && at.passenger) return null;
        else [at.driver, at.gunner, at.passenger] = [null, me, gunner ?? at.passenger];
        return 'gunner';
      }
      if (seat === 'gunner' && at.driver?.kind !== 'person') {
        const pilot = at.driver;
        if (pilot?.trained) [at.driver, at.gunner] = [me, pilot];
        else [at.driver, at.gunner, at.passenger] = [me, pilot ? at.passenger : null, pilot ?? at.passenger];
        settleChickens();
        return 'driver';
      }
      return null;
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
    // The gun shoots with a military chicken on it, or a person while someone else drives, a person or a chicken (one alone cannot).
    shoots: () => (at.gunner?.kind === 'chicken' ? !!at.gunner.trained : !!at.gunner && !!at.driver),
  };
  return api;
}
