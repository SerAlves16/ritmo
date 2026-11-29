import { mkdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const directory = process.env.RITMO_DATA || fileURLToPath(new URL('../data/', import.meta.url));
mkdirSync(directory, { recursive: true });
// A mesma base de dados e esquema continuam a servir as contas existentes.
export const database = new DatabaseSync(join(directory, 'ritmo.sqlite'));
database.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, password TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS entries (
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
    kind TEXT NOT NULL, start TEXT NOT NULL, end TEXT NOT NULL, minutes INTEGER NOT NULL,
    project TEXT NOT NULL, note TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS entries_owner_date ON entries(user_id, start, end);
`);

// A migração é atómica e mantém os registos anteriores.
database.exec('BEGIN IMMEDIATE');
try {
  for (const [table, columns] of [
    ['users', ['overtime_rate_cents', 'labor_rate_cents']],
    ['entries', ['amount_cents', 'daily_rate_cents']],
  ]) {
    const existing = new Set(
      database
        .prepare('PRAGMA table_info(' + table + ')')
        .all()
        .map(({ name }) => name),
    );
    for (const column of columns) {
      if (!existing.has(column)) database.exec('ALTER TABLE ' + table + ' ADD COLUMN ' + column + ' INTEGER');
    }
  }
  database.exec('COMMIT');
} catch (cause) {
  database.exec('ROLLBACK');
  throw cause;
}
