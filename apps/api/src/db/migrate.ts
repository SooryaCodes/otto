/** Applies pending migrations from apps/api/drizzle. Run with `pnpm db:migrate` after `pnpm build`. */
import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');

const db = drizzle(url);
const migrationsFolder = join(import.meta.dirname, '..', '..', 'drizzle');
await migrate(db, { migrationsFolder });
console.log(`Migrations applied from ${migrationsFolder}`);
await db.$client.end();
