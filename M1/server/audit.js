import { AuditLog, Ticket } from './database.js';
import { notFound } from './errors.js';

export async function logAuditEvent({
  entityType,
  entityId,
  action,
  actorId = null,
  previousState = null,
  newState,
  reason = null,
  transaction,
}) {
  if (!transaction) {
    throw new Error('logAuditEvent necesită o tranzacție activă pentru atomicitate (AUD).');
  }

  return AuditLog.create(
    {
      entityType,
      entityId,
      action,
      actorId,
      previousState,
      newState,
      reason,
    },
    { transaction }
  );
}

export async function getEntityHistory(entityType, entityId) {
  return AuditLog.findAll({
    where: { entityType, entityId },
    order: [
      ['createdAt', 'ASC'],
      ['id', 'ASC'],
    ],
  });
}

export async function reconstructTicketTimeline(ticketId) {
  const ticket = await Ticket.findByPk(ticketId);
  if (!ticket) {
    throw notFound(`Biletul #${ticketId} nu există.`);
  }

  const [reservationHistory, ticketHistory] = await Promise.all([
    getEntityHistory('RESERVATION', ticket.reservationId),
    getEntityHistory('TICKET', ticket.id),
  ]);

  const timeline = [...reservationHistory, ...ticketHistory].sort((a, b) => {
    const timeDiff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    return timeDiff !== 0 ? timeDiff : a.id - b.id;
  });

  return {
    ticketId: ticket.id,
    ticketCode: ticket.code,
    reservationId: ticket.reservationId,
    eventId: ticket.eventId,
    currentStatus: ticket.status,
    timeline: timeline.map((entry) => ({
      id: entry.id,
      entityType: entry.entityType,
      entityId: entry.entityId,
      action: entry.action,
      actorId: entry.actorId,
      previousState: entry.previousState,
      newState: entry.newState,
      reason: entry.reason,
      createdAt: entry.createdAt,
    })),
  };
}
