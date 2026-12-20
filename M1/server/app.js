import express from 'express';
import { errorHandler, forbidden } from './errors.js';
import { createReservation, confirmReservation, cancelReservation } from './reservations.js';
import { getEntityHistory, reconstructTicketTimeline } from './audit.js';
import { requireAuth, requireRole } from './security.js';

export function createApp() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // --- Rezervări (CON) ---
  app.post('/api/reservations', requireAuth, async (req, res, next) => {
    try {
      const reservation = await createReservation({
        eventId: Number(req.body.eventId),
        userId: req.user.id,
        quantity: req.body.quantity,
      });
      res.status(201).json(reservation);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/reservations/:id/confirm', requireAuth, async (req, res, next) => {
    try {
      const result = await confirmReservation({
        reservationId: Number(req.params.id),
        actorId: req.user.id,
        isOrganizer: req.user.role === 'organizer',
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/reservations/:id/cancel', requireAuth, async (req, res, next) => {
    try {
      const result = await cancelReservation({
        reservationId: Number(req.params.id),
        actorId: req.user.id,
        isOrganizer: req.user.role === 'organizer',
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // --- Audit (AUD) ---
  app.get('/api/audit/tickets/:ticketId', requireAuth, requireRole('organizer'), async (req, res, next) => {
    try {
      const timeline = await reconstructTicketTimeline(Number(req.params.ticketId));
      res.json(timeline);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/audit/:entityType/:entityId', requireAuth, (req, res, next) => {
    if (req.user.role !== 'organizer') {
      return next(forbidden('Doar organizatorii pot accesa jurnalul complet de audit.'));
    }
    const entityType = String(req.params.entityType).toUpperCase();
    getEntityHistory(entityType, Number(req.params.entityId))
      .then((history) => res.json({ entityType, entityId: Number(req.params.entityId), history }))
      .catch(next);
  });

  app.use(errorHandler);
  return app;
}
