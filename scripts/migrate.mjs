import { readFile } from 'node:fs/promises';
import { createPool, transaction } from '../models/postgres.mjs';

const database = createPool({ direct: true });

try {
  const schema = await readFile(new URL('../migrations/001-initial.sql', import.meta.url), 'utf8');
  await transaction(database, async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(739804001)');
    await client.query(schema);
  });
  console.log('Esquema PostgreSQL do Ritmo pronto.');
} catch (error) {
  console.error('Falha ao preparar o esquema PostgreSQL.', error.code ?? '');
  process.exitCode = 1;
} finally {
  await database.end();
}
