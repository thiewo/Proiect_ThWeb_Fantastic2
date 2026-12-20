import crypto from 'node:crypto';
import { Op } from 'sequelize';
import { sequelize, Event, Reservation, Ticket } from './database.js';
import { badRequest, conflict, forbidden, notFound } from './errors.js';
import { logAuditEvent } from './audit.js';

const DEFAULT_HOLD_MS = Number(process.env.RESERVATION_HOLD_MS || 5 * 60 * 1000);

async function expireStaleReservations(eventId, now, transaction) {
  const stale = await Reservation.findAll({
    where: {
      eventId,
      status: 'PENDING',
      expiresAt: { [Op.lte]: now },
    },
    transaction,
  });

  for (const r of stale) {
    const [updated] = await Reservation.update(
      { status: 'EXPIRED' },
      { where: { id: r.id, status: 'PENDING', expiresAt: { [Op.lte]: now } }, transaction }
    );
    if (updated === 1) {
      await logAuditEvent({
        entityType: 'RESERVATION',
        entityId: r.id,
        action: 'RESERVATION_EXPIRED',
        actorId: null,
        previousState: { status: 'PENDING' },
        newState: { status: 'EXPIRED' },
        reason: 'Intervalul de rezervare temporară a expirat.',
        transaction,
      });
    }
  }
}

export async function createReservation({ eventId, userId, quantity, holdMs = DEFAULT_HOLD_MS }) {
  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty <= 0) {
    throw badRequest('Cantitatea trebuie să fie un număr întreg pozitiv.');
  }

  return sequelize.transaction(async (transaction) => {
    const now = new Date();
    const event = await Event.findByPk(eventId, { transaction });
    if (!event) {
      throw notFound('Evenimentul nu există.');
    }
    if (event.status !== 'PUBLISHED') {
      throw conflict('Evenimentul nu acceptă rezervări în starea curentă.', 'EVENT_NOT_OPEN');
    }

    await expireStaleReservations(eventId, now, transaction);

    const reservedSum =
      (await Reservation.sum('quantity', {
        where: {
          eventId,
          status: { [Op.in]: ['PENDING', 'CONFIRMED'] },
        },
        transaction,
      })) || 0;

    const available = event.capacity - reservedSum;
    if (qty > available) {
      throw conflict(
        `Capacitate insuficientă. Locuri disponibile: ${Math.max(0, available)}.`,
        'INSUFFICIENT_CAPACITY',
        { available: Math.max(0, available), requested: qty }
      );
    }

    const expiresAt = new Date(now.getTime() + holdMs);
    const reservation = await Reservation.create(
      {
        eventId,
        userId,
        quantity: qty,
        status: 'PENDING',
        expiresAt,
      },
      { transaction }
    );

    await logAuditEvent({
      entityType: 'RESERVATION',
      entityId: reservation.id,
      action: 'RESERVATION_CREATED',
      actorId: userId,
      previousState: null,
      newState: {
        status: reservation.status,
        eventId: reservation.eventId,
        quantity: reservation.quantity,
        expiresAt: reservation.expiresAt.toISOString(),
      },
      transaction,
    });

    return reservation;
  });
}

export async function confirmReservation({ reservationId, actorId, isOrganizer = false }) {
  return sequelize.transaction(async (transaction) => {
    const now = new Date();
    const reservation = await Reservation.findByPk(reservationId, { transaction });
    if (!reservation) {
      throw notFound('Rezervarea nu există.');
    }
    if (reservation.userId !== actorId && !isOrganizer) {
      throw forbidden('Nu puteți confirma rezervarea altui utilizator.');
    }

    if (reservation.status !== 'PENDING') {
      throw conflict(
        `Rezervarea nu poate fi confirmată din starea ${reservation.status}.`,
        'INVALID_TRANSITION'
      );
    }

    if (new Date(reservation.expiresAt).getTime() <= now.getTime()) {
      const [expiredCount] = await Reservation.update(
        { status: 'EXPIRED' },
        { where: { id: reservation.id, status: 'PENDING' }, transaction }
      );
      if (expiredCount === 1) {
        await logAuditEvent({
          entityType: 'RESERVATION',
          entityId: reservation.id,
          action: 'RESERVATION_EXPIRED',
          actorId: null,
          previousState: { status: 'PENDING' },
          newState: { status: 'EXPIRED' },
          reason: 'Expirată la momentul încercării de confirmare.',
          transaction,
        });
      }
      throw conflict('Rezervarea a expirat și nu mai poate fi confirmată.', 'RESERVATION_EXPIRED');
    }

    const [updatedCount] = await Reservation.update(
      { status: 'CONFIRMED' },
      {
        where: {
          id: reservation.id,
          status: 'PENDING',
          expiresAt: { [Op.gt]: now },
        },
        transaction,
      }
    );

    if (updatedCount !== 1) {
      throw conflict('Starea rezervării s-a modificat concurent. Reîncercați.', 'CONCURRENT_MODIFICATION');
    }

    const ticketCode = `TKT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const ticket = await Ticket.create(
      {
        code: ticketCode,
        eventId: reservation.eventId,
        reservationId: reservation.id,
        userId: reservation.userId,
        quantity: reservation.quantity,
        status: 'VALID',
      },
      { transaction }
    );

    await logAuditEvent({
      entityType: 'RESERVATION',
      entityId: reservation.id,
      action: 'RESERVATION_CONFIRMED',
      actorId,
      previousState: { status: 'PENDING' },
      newState: { status: 'CONFIRMED', ticketId: ticket.id },
      transaction,
    });

    await logAuditEvent({
      entityType: 'TICKET',
      entityId: ticket.id,
      action: 'TICKET_ISSUED',
      actorId,
      previousState: null,
      newState: { status: 'VALID', code: ticket.code, quantity: ticket.quantity },
      transaction,
    });

    return { reservation: { ...reservation.toJSON(), status: 'CONFIRMED' }, ticket };
  });
}

export async function cancelReservation({ reservationId, actorId, isOrganizer = false }) {
  return sequelize.transaction(async (transaction) => {
    const reservation = await Reservation.findByPk(reservationId, { transaction });
    if (!reservation) {
      throw notFound('Rezervarea nu există.');
    }
    if (reservation.userId !== actorId && !isOrganizer) {
      throw forbidden('Nu puteți anula rezervarea altui utilizator.');
    }
    if (reservation.status !== 'PENDING') {
      throw conflict(
        `Doar rezervările PENDING pot fi anulate (stare curentă: ${reservation.status}).`,
        'INVALID_TRANSITION'
      );
    }

    const [updatedCount] = await Reservation.update(
      { status: 'CANCELLED' },
      { where: { id: reservation.id, status: 'PENDING' }, transaction }
    );
    if (updatedCount !== 1) {
      throw conflict('Rezervarea a fost deja modificată.', 'CONCURRENT_MODIFICATION');
    }

    await logAuditEvent({
      entityType: 'RESERVATION',
      entityId: reservation.id,
      action: 'RESERVATION_CANCELLED',
      actorId,
      previousState: { status: 'PENDING' },
      newState: { status: 'CANCELLED' },
      transaction,
    });

    return { ...reservation.toJSON(), status: 'CANCELLED' };
  });
}
