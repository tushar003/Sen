import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { fromPGlite, type Sql } from '../db/sql';

const MIGRATIONS = join(__dirname, '../../netlify/database/migrations');

/** Every migration's SQL, in order, exactly as Netlify applies them. */
export function migrationSql(): string[] {
  return readdirSync(MIGRATIONS)
    .sort()
    .map((dir) => readFileSync(join(MIGRATIONS, dir, 'migration.sql'), 'utf8'));
}

/** A fresh, empty in-process Postgres with Sen's schema. */
export async function createTestDb(): Promise<{ sql: Sql; reset: () => Promise<void>; close: () => Promise<void> }> {
  const db = new PGlite();
  for (const m of migrationSql()) await db.exec(m);
  return {
    sql: fromPGlite(db),
    /** Empty every table, so each test starts clean without booting a new database. */
    reset: () => db.exec('TRUNCATE households, join_attempts RESTART IDENTITY CASCADE').then(() => undefined),
    close: () => db.close(),
  };
}
