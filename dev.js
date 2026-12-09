import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { createApp } from './app.js';
import { postgres } from './server/db.js';

const url = process.env.DATABASE_URL;
const db = url ? postgres(url) : new PGlite('./.taba-data');
if (!url) {
  const initialized = await db.query("SELECT to_regclass('taba.settings') AS table_name");
  if (!initialized.rows[0].table_name) {
    await db.exec(await readFile(new URL('./server/schema.sql', import.meta.url), 'utf8'));
  }
}
const port = Number(process.env.PORT ?? 3000);
createApp(db, process.env).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}`));
