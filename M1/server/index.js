import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApplication } from './app.js';

const envPath = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envPath)) process.loadEnvFile(envPath);

const port = Number(process.env.PORT || 3001);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535.');
}

const app = await createApplication();
const server = app.listen(port, '127.0.0.1', () => {
  console.log(`API: http://127.0.0.1:${port}/api/health`);
});

let isShuttingDown = false;
async function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`${signal} received; closing server and database.`);

  try {
    await new Promise((resolve, reject) => {
      server.close(error => (error ? reject(error) : resolve()));
    });
  } finally {
    await app.locals.databaseContext.db.close();
  }
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    shutdown(signal).catch(error => {
      console.error('Failed to shut down cleanly:', error);
      process.exitCode = 1;
    });
  });
}