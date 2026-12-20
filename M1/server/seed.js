import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createDatabase } from './database.js';
import { seedData } from './seed-data.js';

/*const envPath = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(envPath)) process.loadEnvFile(envPath);*/

const context = await createDatabase();
try {
  await seedData(context);
  console.log('Datele cu caracter demonstrativ au fost introduse. Parola: DemoParola123!');
} finally {
  await context.db.close();
}