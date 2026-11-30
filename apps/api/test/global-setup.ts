import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';

/** Migrates the test database once before the e2e suite. */
export default async function setup() {
  const url = process.env.TEST_DATABASE_URL ?? 'postgres://otto:otto@localhost:5432/otto_test';
  const db = drizzle(url);
  await migrate(db, { migrationsFolder: join(import.meta.dirname, '..', 'drizzle') });
  await db.$client.end();
}
