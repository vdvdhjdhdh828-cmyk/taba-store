import { readFile } from 'node:fs/promises';
import pg from 'pg';

export async function migrate(connectionString) {
  const client = new pg.Client({ connectionString, connectionTimeoutMillis: 10000 });
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('taba-schema'))");
    await client.query('CREATE SCHEMA IF NOT EXISTS taba');
    await client.query('REVOKE ALL ON SCHEMA taba FROM PUBLIC');
    await client.query('CREATE TABLE IF NOT EXISTS taba.migrations (version integer PRIMARY KEY)');
    await client.query('ALTER TABLE taba.migrations ENABLE ROW LEVEL SECURITY');
    const { rows } = await client.query('SELECT version FROM taba.migrations WHERE version=1');
    if (!rows.length) {
      await client.query(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'));
      await client.query('INSERT INTO taba.migrations VALUES (1)');
      console.log('Taba schema initialized.');
    } else {
      console.log('Taba schema is current.');
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    await client.end();
  }
}
const isBuild = process.argv.includes('--build');
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (isBuild && process.env.TABA_MIGRATE_AT_BUILD !== '1') {
  console.log('Vercel build ready.');
} else if (!url) {
  console.error('Configure the PostgreSQL connection first.');
  process.exitCode = 1;
} else {
  try { await migrate(url); }
  catch (error) {
    console.error('Taba migration failed', error.code ?? error.name);
    process.exitCode = 1;
  }
}
