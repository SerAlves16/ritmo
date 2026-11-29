import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { createPool, transaction } from '../models/postgres.mjs';

const database = createPool({ direct: true });

const sourcePath = process.argv[2] ?? fileURLToPath(new URL('../data/ritmo.sqlite', import.meta.url));
const migrationName = 'sqlite-import-v1';

function readSnapshot() {
  const source = new DatabaseSync(sourcePath, { readOnly: true });
  try {
    // Uma transação de leitura mantém contas e registos no mesmo ponto do histórico.
    source.exec('BEGIN');
    return {
      users: source.prepare('SELECT * FROM users ORDER BY id').all(),
      entries: source.prepare('SELECT * FROM entries ORDER BY id').all(),
    };
  } finally {
    source.close();
  }
}

try {
  const snapshot = await transaction(database, async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(739804001)');
    const imported = await client.query('SELECT 1 FROM ritmo.migrations WHERE name = $1', [migrationName]);
    if (imported.rowCount) return null;

    // Protege a verificação de destino vazio contra escritas da aplicação durante a importação.
    await client.query('LOCK TABLE ritmo.entries, ritmo.users IN SHARE ROW EXCLUSIVE MODE');
    const { rows: [{ occupied }] } = await client.query(
      'SELECT EXISTS(SELECT 1 FROM ritmo.users UNION ALL SELECT 1 FROM ritmo.entries) AS occupied',
    );
    if (occupied) throw new Error('O destino já contém contas ou registos. Usa uma base ou branch vazia.');

    const { users, entries } = readSnapshot();
    for (const user of users) {
      await client.query(
        `INSERT INTO ritmo.users(id, name, email, salt, password, overtime_rate_cents, labor_rate_cents)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [user.id, user.name, user.email, user.salt, user.password, user.overtime_rate_cents ?? null, user.labor_rate_cents ?? null],
      );
    }
    for (const entry of entries) {
      await client.query(
        `INSERT INTO ritmo.entries(id, user_id, kind, start_date, end_date, minutes, project, note, amount_cents, daily_rate_cents)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [entry.id, entry.user_id, entry.kind, entry.start, entry.end, entry.minutes, entry.project, entry.note,
         entry.amount_cents ?? null, entry.daily_rate_cents ?? null],
      );
    }

    // Mantém IDs antigos e posiciona as sequências para novas contas e registos.
    const nextUser = Math.max(users.at(-1)?.id ?? 0, 0) + 1;
    const nextEntry = Math.max(entries.at(-1)?.id ?? 0, 0) + 1;
    await client.query(`ALTER TABLE ritmo.users ALTER COLUMN id RESTART WITH ${nextUser}`);
    await client.query(`ALTER TABLE ritmo.entries ALTER COLUMN id RESTART WITH ${nextEntry}`);
    if (users.length || entries.length) {
      await client.query('INSERT INTO ritmo.migrations(name) VALUES ($1)', [migrationName]);
    }
    return { users: users.length, entries: entries.length };
  });

  if (snapshot) console.log(`Importação concluída. Contas: ${snapshot.users}. Registos: ${snapshot.entries}.`);
  else console.log('Os dados do SQLite já foram importados para este destino.');
} catch (error) {
  console.error('Falha ao importar o SQLite.', error.code ?? error.message);
  process.exitCode = 1;
} finally {
  await database.end();
}
