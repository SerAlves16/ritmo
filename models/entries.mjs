import { database } from './database.mjs';

// Inclui intervalos iniciados antes do mês quando ainda abrangem dias visíveis.
export function listEntries(userId, from, to) {
  return database
    .prepare(
      'SELECT id,kind,start,end,minutes,project,note,amount_cents,daily_rate_cents FROM entries WHERE user_id = ? AND start <= ? AND end >= ? ORDER BY start,id',
    )
    .all(userId, to, from);
}

export function createEntry(userId, values) {
  const result = database
    .prepare(
      'INSERT INTO entries(user_id,kind,start,end,minutes,project,note,amount_cents,daily_rate_cents) VALUES (?,?,?,?,?,?,?,?,?)',
    )
    .run(userId, ...values);
  return Number(result.lastInsertRowid);
}

// Todas as alterações incluem o dono do registo na condição.
export function updateEntry(userId, id, values) {
  return database
    .prepare(
      "UPDATE entries SET kind=?,start=?,end=?,minutes=?,project=?,note=?,amount_cents=?,daily_rate_cents=CASE WHEN kind='freelance' AND ?='freelance' AND ? IS NULL AND amount_cents IS NULL AND daily_rate_cents IS NOT NULL THEN daily_rate_cents ELSE ? END WHERE id=? AND user_id=?",
    )
    .run(...values.slice(0, -1), values[0], values.at(-2), values.at(-1), id, userId).changes;
}

export function deleteEntry(userId, id) {
  return database.prepare('DELETE FROM entries WHERE id=? AND user_id=?').run(id, userId).changes;
}
