import { readFile } from 'node:fs/promises';
import { createPool, transaction } from '../models/postgres.mjs';

const database = createPool({ direct: true });

try {
  const schemas = await Promise.all(['001-initial.sql', '002-google.sql'].map(
    (name) => readFile(new URL('../migrations/' + name, import.meta.url), 'utf8'),
  ));
  await transaction(database, async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(739804001)');
    for (const schema of schemas) await client.query(schema);
  });
  console.log('Esquema PostgreSQL do Ritmo pronto.');
} catch (error) {
  console.error('Falha ao preparar o esquema PostgreSQL.', error.code ?? '');
  process.exitCode = 1;
} finally {
  await database.end();
}
