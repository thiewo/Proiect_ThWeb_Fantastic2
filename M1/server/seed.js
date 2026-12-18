import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createDatabase } from './database.js';
import { seedData } from './seed-data.js';

const envPath = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envPath)) process.loadEnvFile(envPath);

const context = await createDatabase();
try {
  await seedData(context);
  console.log('Evenimentul sintetic este pregătit.');
} finally {
  await context.db.close();
}