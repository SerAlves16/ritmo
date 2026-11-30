import { randomBytes, scrypt, createHash, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { query, transaction } from './database.mjs';

const key = promisify(scrypt);
const digest = (token) => createHash('sha256').update(token).digest('hex');
const accountColumns = 'id, name, email, overtime_rate_cents, labor_rate_cents';

export async function createAccount(name, email, password) {
  const salt = randomBytes(16).toString('hex');
  const hash = (await key(password, salt, 64)).toString('hex');
  const { rows } = await query(
    `INSERT INTO ritmo.users(name, email, salt, password) VALUES ($1, $2, $3, $4)
     ON CONFLICT(email) DO NOTHING RETURNING ${accountColumns}`,
    [name, email, salt, hash],
  );
  return rows[0] ?? null;
}

export async function authenticate(email, password) {
  const { rows: [row] } = await query(
    `SELECT ${accountColumns}, password, salt FROM ritmo.users WHERE email = $1`,
    [email],
  );
  // Executa a derivação mesmo quando o email não existe.
  const hash = await key(password, row?.salt || 'invalid-account', 64);
  if (!row?.password || !timingSafeEqual(hash, Buffer.from(row.password, 'hex'))) return null;
  const { id, name, overtime_rate_cents, labor_rate_cents } = row;
  return { id, name, email: row.email, overtime_rate_cents, labor_rate_cents };
}

export async function findSession(token) {
  if (!token) return null;
  const { rows } = await query(
    `SELECT u.id, u.name, u.email, u.overtime_rate_cents, u.labor_rate_cents
     FROM ritmo.sessions s JOIN ritmo.users u ON u.id = s.user_id
     WHERE s.token = $1 AND s.expires > $2`,
    [digest(token), Date.now()],
  );
  return rows[0] ?? null;
}

// Guarda apenas o hash do JWT para revogar sessões sem guardar o token utilizável.
export async function createSession(userId, token, previousToken, maxAge) {
  const now = Date.now();
  await transaction(async (client) => {
    await client.query('DELETE FROM ritmo.sessions WHERE expires <= $1 OR token = $2', [
      now, previousToken ? digest(previousToken) : '',
    ]);
    await client.query('INSERT INTO ritmo.sessions(token, user_id, expires) VALUES ($1, $2, $3)', [
      digest(token), userId, now + maxAge * 1000,
    ]);
  });
}

export async function removeSession(token) {
  await query('DELETE FROM ritmo.sessions WHERE token = $1', [digest(token)]);
}

export async function updateRates(userId, overtime, labor) {
  await query('UPDATE ritmo.users SET overtime_rate_cents = $1, labor_rate_cents = $2 WHERE id = $3', [
    overtime, labor, userId,
  ]);
}

// O ID Google é estável. Um email coincidente nunca vincula uma conta criada com palavra-passe.
export async function getGoogleAccount(subject, email, name) {
  const lookup = async () => (await query(
    `SELECT ${accountColumns} FROM ritmo.users WHERE google_subject = $1`,
    [subject],
  )).rows[0] ?? null;
  const known = await lookup();
  if (known) return known;
  const { rows } = await query(
    `INSERT INTO ritmo.users(name, email, salt, password, google_subject) VALUES ($1, $2, '', '', $3)
     ON CONFLICT DO NOTHING RETURNING ${accountColumns}`,
    [name, email, subject],
  );
  return rows[0] ?? await lookup();
}

// A conta, os registos e todas as sessões são eliminados na mesma transação.
export async function deleteAccount(userId) {
  await transaction(async (client) => {
    await client.query('SELECT id FROM ritmo.users WHERE id = $1 FOR UPDATE', [userId]);
    await client.query('DELETE FROM ritmo.entries WHERE user_id = $1', [userId]);
    await client.query('DELETE FROM ritmo.sessions WHERE user_id = $1', [userId]);
    await client.query('DELETE FROM ritmo.users WHERE id = $1', [userId]);
  });
}

export async function consumeMobileHandoff(token, userId) {
  const { rowCount } = await query(
    'DELETE FROM ritmo.sessions WHERE token = $1 AND user_id = $2 AND expires > $3',
    [digest(token), userId, Date.now()],
  );
  return rowCount === 1;
}
