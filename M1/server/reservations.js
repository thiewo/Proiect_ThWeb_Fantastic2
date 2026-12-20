import crypto from 'node:crypto';
import { Op } from 'sequelize';
import { ApiError, positiveInteger } from './errors.js';

export function reservationsService({ models, write }, record = async () => {}) {
  const { Event, Reservation, Ticket } = models;
  const defaultHoldSeconds = Number(process.env.HOLD_SECONDS || 120);

  async function expireStale(eventId, now, transaction) {
    const stale = await Reservation.findAll({
      where: { eventId, status: 'PENDING', expiresAt: { [Op.lte]: now } },
      transaction,
    });

    for (const r of stale) {
      const [updated] = await Reservation.update(
        { status: 'EXPIRED' },
        { where: { id: r.id, status: 'PENDING', expiresAt: { [Op.lte]: now } }, transaction }
      );
      if (updated === 1) {
        await Event.decrement('allocated', { by: r.quantity, where: { id: eventId }, transaction });
        await record(transaction, null, 'RESERVATION_EXPIRED', {
          objectType: 'Reservation',
          objectId: r.id,
          details: { eventId, quantity: r.quantity },
        });
      }
    }
  }

  async function create({ eventId, quantity }, actor, holdSeconds = defaultHoldSeconds) {
    const validEventId = positiveInteger(eventId, 'ID eveniment');
    const qty = positiveInteger(quantity, 'Cantitatea');

    return write(async (transaction) => {
      const now = new Date();
      const event = await Event.findByPk(validEventId, { transaction });
      if (!event) {
        throw new ApiError(404, 'NOT_FOUND', 'Evenimentul nu există.');
      }
      if (!event.published) {
        throw new ApiError(409, 'EVENT_NOT_PUBLISHED', 'Evenimentul nu este publicat.');
      }

      await expireStale(validEventId, now, transaction);
      await event.reload({ transaction });

      const available = event.capacity - event.allocated;
      if (qty > available) {
        throw new ApiError(
          409,
          'INSUFFICIENT_CAPACITY',
          `Capacitate insuficientă. Locuri disponibile: ${Math.max(0, available)}.`,
          { available: Math.max(0, available), requested: qty }
        );
      }

      const expiresAt = new Date(now.getTime() + holdSeconds * 1000);
      const reservation = await Reservation.create(
        {
          eventId: validEventId,
          userId: actor.id,
          quantity: qty,
          status: 'PENDING',
          expiresAt,
        },
        { transaction }
      );

      await event.increment('allocated', { by: qty, transaction });

      await record(transaction, actor, 'RESERVATION_CREATED', {
        objectType: 'Reservation',
        objectId: reservation.id,
        details: { eventId: validEventId, quantity: qty, expiresAt: expiresAt.toISOString() },
      });

      return reservation;
    });
  }

  async function confirm(reservationId, actor) {
    const id = positiveInteger(reservationId, 'ID rezervare');

    return write(async (transaction) => {
      const now = new Date();
      const reservation = await Reservation.findByPk(id, { transaction });
      if (!reservation) {
        throw new ApiError(404, 'NOT_FOUND', 'Rezervarea nu există.');
      }
      if (reservation.userId !== actor.id && actor.role !== 'organizer') {
        throw new ApiError(403, 'FORBIDDEN', 'Nu puteți confirma rezervarea altui utilizator.');
      }
      if (reservation.status !== 'PENDING') {
        throw new ApiError(
          409,
          'INVALID_TRANSITION',
          `Rezervarea nu poate fi confirmată din starea ${reservation.status}.`
        );
      }

      if (new Date(reservation.expiresAt).getTime() <= now.getTime()) {
        const [expired] = await Reservation.update(
          { status: 'EXPIRED' },
          { where: { id, status: 'PENDING' }, transaction }
        );
        if (expired === 1) {
          await Event.decrement('allocated', {
            by: reservation.quantity,
            where: { id: reservation.eventId },
            transaction,
          });
          await record(transaction, null, 'RESERVATION_EXPIRED', {
            objectType: 'Reservation',
            objectId: id,
            details: { reason: 'EXPIRED_ON_CONFIRM' },
          });
        }
        throw new ApiError(409, 'RESERVATION_EXPIRED', 'Rezervarea a expirat.');
      }

      const [updated] = await Reservation.update(
        { status: 'CONFIRMED' },
        { where: { id, status: 'PENDING', expiresAt: { [Op.gt]: now } }, transaction }
      );
      if (updated !== 1) {
        throw new ApiError(409, 'CONCURRENT_MODIFICATION', 'Starea rezervării s-a schimbat concurent.');
      }

      const ticket = await Ticket.create(
        {
          code: `TKT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          eventId: reservation.eventId,
          reservationId: reservation.id,
          userId: reservation.userId,
          quantity: reservation.quantity,
          status: 'VALID',
        },
        { transaction }
      );

      await record(transaction, actor, 'RESERVATION_CONFIRMED', {
        objectType: 'Reservation',
        objectId: reservation.id,
        details: { ticketId: ticket.id },
      });

      await record(transaction, actor, 'TICKET_ISSUED', {
        objectType: 'Ticket',
        objectId: ticket.id,
        details: { code: ticket.code, quantity: ticket.quantity },
      });

      return { reservation: { ...reservation.toJSON(), status: 'CONFIRMED' }, ticket };
    });
  }

  async function cancel(reservationId, actor) {
    const id = positiveInteger(reservationId, 'ID rezervare');

    return write(async (transaction) => {
      const reservation = await Reservation.findByPk(id, { transaction });
      if (!reservation) {
        throw new ApiError(404, 'NOT_FOUND', 'Rezervarea nu există.');
      }
      if (reservation.userId !== actor.id && actor.role !== 'organizer') {
        throw new ApiError(403, 'FORBIDDEN', 'Nu puteți anula rezervarea altui utilizator.');
      }
      if (reservation.status !== 'PENDING') {
        throw new ApiError(409, 'INVALID_TRANSITION', 'Doar rezervările PENDING pot fi anulate.');
      }

      const [updated] = await Reservation.update(
        { status: 'CANCELLED' },
        { where: { id, status: 'PENDING' }, transaction }
      );
      if (updated !== 1) {
        throw new ApiError(409, 'CONCURRENT_MODIFICATION', 'Rezervarea a fost deja modificată.');
      }

      await Event.decrement('allocated', {
        by: reservation.quantity,
        where: { id: reservation.eventId },
        transaction,
      });

      await record(transaction, actor, 'RESERVATION_CANCELLED', {
        objectType: 'Reservation',
        objectId: id,
      });

      return { ...reservation.toJSON(), status: 'CANCELLED' };
    });
  }

  return { create, confirm, cancel };
}
