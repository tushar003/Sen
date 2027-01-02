// Sen's API on Netlify: wires the router to Netlify Database (Postgres).
// The connection string comes from NETLIFY_DB_URL, which Netlify Build's
// "Netlify Database setup" step provides (so deploys must not use --no-build).
import { getDatabase } from '@netlify/database';
import { handle } from '../../server/api';
import { fromPool, type Sql } from '../../server/db/sql';
import { aiConfigFromEnv } from '../../server/openai';

let sql: Sql | undefined;

export default async (req: Request) => {
  try {
    sql ??= fromPool(getDatabase().pool);
  } catch (e) {
    // e.g. no database configured for this deploy. Never send internals to the phone.
    console.error('Sen API: no database connection', e);
    return new Response(JSON.stringify({ error: 'Sen’s server had a problem. Try again.' }), {
      status: 503,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
  return handle(req, { sql, ai: aiConfigFromEnv(process.env) });
};

export const config = { path: '/api/*' };
