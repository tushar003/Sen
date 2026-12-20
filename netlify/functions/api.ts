// Sen's API on Netlify: wires the router to Netlify Database (Postgres).
// The connection string comes from NETLIFY_DB_URL, which Netlify sets.
import { getDatabase } from '@netlify/database';
import { handle } from '../../server/api';
import { fromPool } from '../../server/db/sql';

export default async (req: Request) => handle(req, { sql: fromPool(getDatabase().pool) });

export const config = { path: '/api/*' };
