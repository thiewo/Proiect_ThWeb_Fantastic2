import test from 'node:test';
import assert from 'node:assert/strict';
import { initDatabase, User, Event } from '../server/database.js';
import { createReservation, confirmReservation } from '../server/reservations.js';
import { reconstructTicketTimeline } from '../server/audit.js';

test('AUD: reconstrucția completă a unui bilet conține toate tranzițiile în ordine', async () => {
  await initDatabase({ force: true });

  const organizer = await User.create({
    email: 'org-aud@test.ro',
    name: 'Org',
    passwordHash: 'hash',
    role: 'organizer',
  });
  const student = await User.create({
    email: 'stud-aud@test.ro',
    name: 'Stud',
    passwordHash: 'hash',
    role: 'student',
  });
  const event = await Event.create({
    title: 'Workshop AUD',
    startsAt: new Date(Date.now() + 86400000),
    capacity: 10,
    status: 'PUBLISHED',
    organizerId: organizer.id,
  });

  const reservation = await createReservation({
    eventId: event.id,
    userId: student.id,
    quantity: 2,
  });
  const { ticket } = await confirmReservation({
    reservationId: reservation.id,
    actorId: student.id,
  });

  const report = await reconstructTicketTimeline(ticket.id);
  const actions = report.timeline.map((e) => e.action);

  assert.equal(report.ticketId, ticket.id);
  assert.equal(report.reservationId, reservation.id);
  assert.deepEqual(actions, ['RESERVATION_CREATED', 'RESERVATION_CONFIRMED', 'TICKET_ISSUED']);
  assert.equal(report.timeline[0].actorId, student.id);
});
