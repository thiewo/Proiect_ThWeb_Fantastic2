import test from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from '../server/database.js';


test('SQLite persistă relații și respinge capacitatea invalidă', async () => {
  const context = await createDatabase(':memory:');
  const { Event, User, Reservation, Ticket } = context.models;
  try {
    const event = await Event.create({ title: 'Atelier test', date: '2027-03-10', capacity: 2, published: true });
    const user = await User.create({ email: 'fixture@example.test', passwordHash: 'hash-fictiv', role: 'student' });
    const reservation = await Reservation.create({ userId: user.id, eventId: event.id, status: 'HELD', expiresAt: 1000 });
    await Ticket.create({ reservationId: reservation.id, status: 'VALID' });
    await assert.rejects(() => Ticket.create({ reservationId: reservation.id, status: 'VALID' }));
    await assert.rejects(() => Reservation.create({ userId: user.id, eventId: 9999, status: 'HELD', expiresAt: 1000 }));
    await assert.rejects(() => Event.create({ title: 'Invalid', date: '2027-03-10', capacity: 0 }));
    await assert.rejects(() => context.db.query('UPDATE Event SET allocated = 3 WHERE id = 1'));
    assert.equal((await Event.findByPk(event.id)).allocated, 0);
  } finally { await context.db.close(); }
});
