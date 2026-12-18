// Tests who sits where in the jeep (kit/jeep-seats.js, S164, S167): the first person drives, the second takes the gun, nobody
// switches with two people in, a chicken rides as passenger and never goes on the gun (the UTV's turret has no chicken gunner, S602),
// the chickens follow when the last person gets out, and the gun shoots only with a person on it and someone driving. A chicken of
// high enough rank swaps with him: it takes the wheel and he takes the gun, and back (S183).
import fixture from './helpers/fixture.cjs';

const { run, assert } = fixture;
const { createSeats, DRIVE_RANK } = await import('../src/kit/jeep-seats.js');

run({
  'the first person in drives, the second takes the gun, a third has no seat (S167)': () => {
    const seats = createSeats();
    assert.equal(seats.board('ann'), 'driver');
    assert.equal(seats.board('bo'), 'gunner');
    assert.equal(seats.board('cy'), null, 'no seat for a third person');
    assert.equal(seats.people, 2);
  },
  'one person can switch between the wheel and the gun; with two people in, nobody can (S164, S167)': () => {
    const seats = createSeats();
    seats.board('ann');
    assert.equal(seats.switchSeat('ann'), 'gunner');
    assert.equal(seats.switchSeat('ann'), 'driver');
    seats.board('bo');
    assert.equal(seats.switchSeat('ann'), null, 'the gun is taken: no switching');
    assert.equal(seats.switchSeat('bo'), null);
    assert.deepEqual([seats.seatOf('ann'), seats.seatOf('bo')], ['driver', 'gunner']);
  },
  'when one gets out the other can switch, and someone new gets whatever seat is free (S167)': () => {
    const seats = createSeats();
    seats.board('ann');
    seats.board('bo');
    assert.deepEqual(seats.leave('ann'), [], 'someone is still in: nobody follows');
    assert.equal(seats.switchSeat('bo'), 'driver', 'now he can move to the wheel');
    assert.equal(seats.board('cy'), 'gunner', 'and the newcomer gets the free seat');
  },
  'a chicken rides in the passenger seat, trained or not, and never goes on the gun (S167, S602)': () => {
    const seats = createSeats();
    seats.board('ann');
    assert.equal(seats.board('ace', { kind: 'chicken', trained: true, rank: DRIVE_RANK }), 'passenger', 'even a trained veteran');
    assert.equal(seats.rider('gunner'), null, 'the gun stays free');
    assert.equal(seats.shoots(), false, 'and nobody shoots');
    assert.equal(seats.board('hen', { kind: 'chicken', gun: true }), null, 'a second chicken has no seat');
    assert.equal(seats.board('bo'), 'gunner', 'a second person takes the gun');
    seats.leave('bo');
    assert.equal(seats.seatOf('ace'), 'passenger', 'the gun is free again: the chicken stays put');
  },
  'when the last person gets out the chickens get out and follow (S167)': () => {
    const seats = createSeats();
    seats.board('ann');
    seats.board('hen', { kind: 'chicken' });
    assert.deepEqual(seats.leave('ann'), ['hen'], 'the chicken follows on foot');
    assert.equal(seats.seatOf('hen'), null);
  },
  'the gun shoots only with a person on it and someone driving: one person alone cannot (S164)': () => {
    const seats = createSeats();
    seats.board('ann');
    seats.switchSeat('ann');
    assert.equal(seats.rider('gunner').who, 'ann');
    assert.equal(seats.shoots(), false, 'alone on the gun: it does not shoot');
    seats.board('bo');
    assert.equal(seats.seatOf('bo'), 'driver', 'the newcomer takes the free wheel');
    assert.equal(seats.shoots(), true, 'with someone driving, the gun shoots');
  },
  'a chicken of high enough rank in the passenger seat swaps with him: it drives, he shoots; a tap swaps them back (S183)': () => {
    const seats = createSeats();
    seats.board('me');
    seats.board('ace', { kind: 'chicken', trained: true, rank: DRIVE_RANK });
    assert.equal(seats.seatOf('ace'), 'passenger');
    assert.equal(seats.switchSeat('me'), 'gunner', 'he takes the gun');
    assert.equal(seats.seatOf('ace'), 'driver', 'and the chicken takes the wheel');
    assert.equal(seats.shoots(), true, 'with the chicken driving, he can shoot');
    assert.equal(seats.switchSeat('me'), 'driver', 'swapped back');
    assert.equal(seats.seatOf('ace'), 'passenger', 'and it sits beside him again');
  },
  'a lower rank chicken never takes the wheel: he goes on the gun alone and it stays in the passenger seat (S183)': () => {
    assert.equal(DRIVE_RANK, 5);
    const seats = createSeats();
    seats.board('me');
    seats.board('cadet', { kind: 'chicken', trained: true, rank: DRIVE_RANK - 1 });
    assert.equal(seats.switchSeat('me'), 'gunner');
    assert.equal(seats.seatOf('cadet'), 'passenger');
    assert.equal(seats.rider('driver'), null, 'nobody drives');
    assert.equal(seats.shoots(), false, 'and alone on the gun he cannot shoot');
  },
  'with the chicken driving, a second person takes the wheel and the chicken moves over; the last one out takes it along (S183)': () => {
    const seats = createSeats();
    seats.board('me');
    seats.board('ace', { kind: 'chicken', trained: true, rank: DRIVE_RANK });
    seats.switchSeat('me');
    assert.equal(seats.board('bo'), 'driver', 'a person takes the wheel from the chicken');
    assert.equal(seats.seatOf('ace'), 'passenger', 'the gun is taken: the chicken sits beside him');
    seats.leave('bo');
    assert.deepEqual(seats.leave('me'), ['ace'], 'the last person out: the chicken follows');
  },
});
