import express from 'express';
import { createDatabase } from './database.js';
import { errorHandler } from './errors.js';

export async function createApplication() {
  const databaseContext = await createDatabase();
  const app = express();

  app.locals.databaseContext = databaseContext;
  app.use(express.json({ limit: '16kb' }));
  app.get('/api/health', (req, res) => {
    res.json({ ok: true });
  });
  app.use(errorHandler);

  return app;
}