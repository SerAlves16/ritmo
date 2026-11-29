import { randomBytes, scrypt, createHash, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { database } from './database.mjs';

const key = promisify(scrypt);
const digest = (token) => createHash('sha256').update(token).digest('hex');

export async function createAccount(name, email, password) {
  const salt = randomBytes(16).toString('hex');
  const hash = (await key(password, salt, 64)).toString('hex');
  const result = database
    .prepare('INSERT INTO users(name,email,salt,password) VALUES(?,?,?,?) ON CONFLICT(email) DO NOTHING')
    .run(name, email, salt, hash);
  return result.changes ? { id: Number(result.lastInsertRowid), name, email } : null;
}

export async function authenticate(email, password) {
  const row = database.prepare('SELECT * FROM users WHERE email = ?').get(email);
  // Executa a derivação mesmo quando o email não existe.
  const hash = await key(password, row?.salt || 'invalid-account', 64);
  if (!row || !timingSafeEqual(hash, Buffer.from(row.password, 'hex'))) return null;
  const { id, name, overtime_rate_cents, labor_rate_cents } = row;
  return { id, name, email: row.email, overtime_rate_cents, labor_rate_cents };
}

export function findSession(token) {
  if (!token) return null;
  return (
    database
      .prepare(
        'SELECT u.id, u.name, u.email, u.overtime_rate_cents, u.labor_rate_cents FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires > ?',
      )
      .get(digest(token), Date.now()) || null
  );
}

export function createSession(userId, previousToken, maxAge) {
  const token = randomBytes(32).toString('hex');
  const now = Date.now();
  database.exec('BEGIN');
  try {
    database
      .prepare('DELETE FROM sessions WHERE expires <= ? OR token = ?')
      .run(now, previousToken ? digest(previousToken) : '');
    database.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(digest(token), userId, now + maxAge * 1000);
    database.exec('COMMIT');
  } catch (cause) {
    database.exec('ROLLBACK');
    throw cause;
  }
  return token;
}

export function removeSession(token) {
  database.prepare('DELETE FROM sessions WHERE token = ?').run(digest(token));
}

export function updateRates(userId, overtime, labor) {
  database
    .prepare('UPDATE users SET overtime_rate_cents = ?, labor_rate_cents = ? WHERE id = ?')
    .run(overtime, labor, userId);
}
