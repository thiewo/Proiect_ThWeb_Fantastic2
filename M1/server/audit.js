import { ApiError } from './errors.js';

export function auditService({ models }) {
  const { AuditEvent, Ticket } = models;

  async function record(transaction, actor, action, { objectType, objectId, details = null }) {
    if (!transaction) {
      throw new Error('AuditEvent necesită o tranzacție activă (AUD).');
    }

    return AuditEvent.create(
      {
        actorId: actor?.id ?? null,
        action,
        objectType,
        objectId,
        details,
      },
      { transaction }
    );
  }

  async function getHistory(objectType, objectId) {
    return AuditEvent.findAll({
      where: { objectType, objectId },
      order: [
        ['createdAt', 'ASC'],
        ['id', 'ASC'],
      ],
    });
  }

  async function reconstructTicket(ticketId) {
    const ticket = await Ticket.findByPk(ticketId);
    if (!ticket) {
      throw new ApiError(404, 'NOT_FOUND', `Biletul #${ticketId} nu există.`);
    }

    const [reservationEvents, ticketEvents] = await Promise.all([
      getHistory('Reservation', ticket.reservationId),
      getHistory('Ticket', ticket.id),
    ]);

    const timeline = [...reservationEvents, ...ticketEvents].sort((a, b) => {
      const diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      return diff !== 0 ? diff : a.id - b.id;
    });

    return {
      ticketId: ticket.id,
      code: ticket.code,
      reservationId: ticket.reservationId,
      eventId: ticket.eventId,
      status: ticket.status,
      timeline,
    };
  }

  return { record, getHistory, reconstructTicket };
}
