import pg from 'pg';
import { attachDatabasePool } from '@vercel/functions';

export function postgres(url) {
  const pool = new pg.Pool({
    connectionString: url,
    max: 4,
    connectionTimeoutMillis: 6000,
    idleTimeoutMillis: 10000,
    statement_timeout: 8000
  });
  pool.on('error', (error) => console.error('PostgreSQL idle connection', error.code ?? error.name));
  if (process.env.VERCEL) attachDatabasePool(pool);
  return {
    query: (sql, params) => pool.query(sql, params),
    async transaction(work) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await work(client);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        try { await client.query('ROLLBACK'); } catch {}
        throw error;
      } finally {
        client.release();
      }
    }
  };
}
