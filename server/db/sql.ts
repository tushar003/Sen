/**
 * The one database interface the server uses. Two adapters: a Postgres pool
 * (Netlify Database in production) and PGlite (an in-process Postgres for tests).
 */
export type Row = Record<string, unknown>;

export interface Sql {
  query<T extends Row = Row>(text: string, params?: unknown[]): Promise<T[]>;
  /** Run `fn` in one transaction: all of it is saved, or none of it. */
  transaction<R>(fn: (tx: Sql) => Promise<R>): Promise<R>;
}

interface Queryable {
  query(text: string, params?: unknown[]): Promise<{ rows: unknown[] }>;
}

interface PoolLike extends Queryable {
  connect(): Promise<Queryable & { release(): void }>;
}

function wrap(q: Queryable): Pick<Sql, 'query'> {
  return {
    async query<T extends Row>(text: string, params: unknown[] = []) {
      const res = await q.query(text, params);
      return res.rows as T[];
    },
  };
}

/** For a `pg` or `@neondatabase/serverless` pool, as `@netlify/database` returns. */
export function fromPool(pool: PoolLike): Sql {
  return {
    ...wrap(pool),
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        // A nested transaction just joins this one.
        const inner: Sql = { ...wrap(client), transaction: (f) => f(inner) };
        const result = await fn(inner);
        await client.query('COMMIT');
        return result;
      } catch (e) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw e;
      } finally {
        client.release();
      }
    },
  };
}

interface PGliteLike extends Queryable {
  transaction<R>(fn: (tx: Queryable) => Promise<R>): Promise<R>;
}

/** For PGlite (tests and local scripts). */
export function fromPGlite(db: PGliteLike): Sql {
  const sql: Sql = {
    ...wrap(db),
    transaction: (fn) =>
      db.transaction((tx) => {
        const inner: Sql = { ...wrap(tx), transaction: (f) => f(inner) };
        return fn(inner);
      }),
  };
  return sql;
}

/** Postgres error code, e.g. '23505' for a unique violation. */
export function pgCode(e: unknown): string | undefined {
  if (typeof e === 'object' && e !== null && 'code' in e) {
    const code = (e as { code: unknown }).code;
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
}
