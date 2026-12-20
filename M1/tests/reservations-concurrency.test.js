import test from 'node:test';
import assert from 'node:assert/strict';
import { initDatabase, User, Event, Reservation, Ticket } from '../server/database.js';
import { createReservation, confirmReservation } from '../server/reservations.js';

test('CON: 20 cereri concurente pe capacitate 5 nu depășesc capacitatea', async () => {
  await initDatabase({ force: true });

  const organizer = await User.create({
    email: 'org@test.ro',
    name: 'Org',
    passwordHash: 'hash',
    role: 'organizer',
  });
  const student = await User.create({
    email: 'stud@test.ro',
    name: 'Stud',
    passwordHash: 'hash',
    role: 'student',
  });
  const event = await Event.create({
    title: 'Workshop CON',
    startsAt: new Date(Date.now() + 86400000),
    capacity: 5,
    status: 'PUBLISHED',
    organizerId: organizer.id,
  });

  const attempts = Array.from({ length: 20 }, () =>
    createReservation({ eventId: event.id, userId: student.id, quantity: 1 })
  );
  const results = await Promise.allSettled(attempts);

  const succeeded = results.filter((r) => r.status === 'fulfilled');
  const failed = results.filter((r) => r.status === 'rejected');

  assert.equal(succeeded.length, 5);
  assert.equal(failed.length, 15);
  for (const f of failed) {
    assert.equal(f.reason.statusCode, 409);
  }

  const totalPending = await Reservation.sum('quantity', {
    where: { eventId: event.id, status: 'PENDING' },
  });
  assert.equal(totalPending, 5);
});

test('CON: confirmarea nu poate crea bilete duplicate și respinge rezervarea expirată', async () => {
  await initDatabase({ force: true });

  const organizer = await User.create({
    email: 'org2@test.ro',
    name: 'Org',
    passwordHash: 'hash',
    role: 'organizer',
  });
  const student = await User.create({
    email: 'stud2@test.ro',
    name: 'Stud',
    passwordHash: 'hash',
    role: 'student',
  });
  const event = await Event.create({
    title: 'Workshop Expirare',
    startsAt: new Date(Date.now() + 86400000),
    capacity: 2,
    status: 'PUBLISHED',
    organizerId: organizer.id,
  });

  const reservation = await createReservation({
    eventId: event.id,
    userId: student.id,
    quantity: 1,
    holdMs: 1000,
  });

  const [c1, c2] = await Promise.allSettled([
    confirmReservation({ reservationId: reservation.id, actorId: student.id }),
    confirmReservation({ reservationId: reservation.id, actorId: student.id }),
  ]);

  const ok = [c1, c2].filter((r) => r.status === 'fulfilled');
  const err = [c1, c2].filter((r) => r.status === 'rejected');
  assert.equal(ok.length, 1);
  assert.equal(err.length, 1);

  const ticketsCount = await Ticket.count({ where: { reservationId: reservation.id } });
  assert.equal(ticketsCount, 1);

  const expiredRes = await createReservation({
    eventId: event.id,
    userId: student.id,
    quantity: 1,
    holdMs: 1,
  });
  await new Promise((r) => setTimeout(r, 15));

  await assert.rejects(
    () => confirmReservation({ reservationId: expiredRes.id, actorId: student.id }),
    (e) => e.statusCode === 409 && e.code === 'RESERVATION_EXPIRED'
  );
});
