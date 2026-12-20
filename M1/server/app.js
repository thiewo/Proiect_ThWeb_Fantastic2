import express from 'express';
import { randomBytes } from 'node:crypto';
import { Op } from 'sequelize';
import { createDatabase } from './database.js';
import { ApiError, errorHandler, positiveInteger } from './errors.js';
import { verifyPassword, tokenHash, publicUser } from './security.js';
import { eventsService } from './events.js';
import { auditService } from './audit.js';
import { reservationsService } from './reservations.js';

export async function createApplication(storagePath) {
  const databaseContext = await createDatabase(storagePath);
  const { models } = databaseContext;

  const audit = auditService(databaseContext);
  const events = eventsService(databaseContext, audit.record);
  const reservations = reservationsService(databaseContext, audit.record);

  const app = express();
  app.locals.databaseContext = databaseContext;
  app.use(express.json());

  async function resolveUser(req) {
    const auth = req.headers.authorization || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : null;
    if (!token) return null;

    const session = await models.Session.findOne({
      where: { tokenHash: tokenHash(token), expiresAt: { [Op.gt]: new Date() } },
      include: [models.User],
    });
    return session?.User ?? null;
  }

  async function requireAuth(req, _res, next) {
    try {
      const user = await resolveUser(req);
      if (!user) return next(new ApiError(401, 'UNAUTHORIZED', 'Autentificare necesară.'));
      req.user = user;
      next();
    } catch (err) {
      next(err);
    }
  }

  function requireOrganizer(req, _res, next) {
    if (req.user?.role !== 'organizer') {
      return next(new ApiError(403, 'FORBIDDEN', 'Acces permis doar organizatorilor.'));
    }
    next();
  }

  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

  // --- Auth ---
  app.post('/api/auth/login', async (req, res, next) => {
    try {
      const { email, password } = req.body || {};
      const user = await models.User.findOne({ where: { email: String(email || '').trim() } });
      if (!user || !verifyPassword(String(password || ''), user.passwordHash)) {
        throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email sau parolă incorectă.');
      }

      const rawToken = randomBytes(32).toString('hex');
      await models.Session.create({
        tokenHash: tokenHash(rawToken),
        userId: user.id,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });

      res.json({ token: rawToken, user: publicUser(user) });
    } catch (err) {
      next(err);
    }
  });

  // --- Events ---
  app.get('/api/events', async (req, res, next) => {
    try {
      const user = await resolveUser(req);
      const data = await events.list(req.query, user);
      res.json(data);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/events', requireAuth, requireOrganizer, async (req, res, next) => {
    try {
      const created = await events.create(req.body, req.user);
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/events/:id', requireAuth, requireOrganizer, async (req, res, next) => {
    try {
      const updated = await events.update(req.params.id, req.body, req.user);
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  // --- Reservations (CON) ---
  app.post('/api/reservations', requireAuth, async (req, res, next) => {
    try {
      const reservation = await reservations.create(req.body || {}, req.user);
      res.status(201).json(reservation);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/reservations/:id/confirm', requireAuth, async (req, res, next) => {
    try {
      const result = await reservations.confirm(req.params.id, req.user);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/reservations/:id/cancel', requireAuth, async (req, res, next) => {
    try {
      const result = await reservations.cancel(req.params.id, req.user);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // --- Audit (AUD) ---
  app.get('/api/audit/tickets/:ticketId', requireAuth, requireOrganizer, async (req, res, next) => {
    try {
      const report = await audit.reconstructTicket(positiveInteger(req.params.ticketId, 'ID bilet'));
      res.json(report);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/audit/:objectType/:objectId', requireAuth, requireOrganizer, async (req, res, next) => {
    try {
      const history = await audit.getHistory(
        String(req.params.objectType),
        positiveInteger(req.params.objectId, 'ID obiect')
      );
      res.json({ history });
    } catch (err) {
      next(err);
    }
  });

  app.use(errorHandler);
  return app;
}
