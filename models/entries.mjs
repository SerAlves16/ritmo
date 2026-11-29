import { database } from './database.mjs';

// A API devolve datas de calendário sem a conversão de fuso horário do cliente PostgreSQL.
export async function listEntries(userId, from, to) {
  const { rows } = await database.query(
    `SELECT id, kind, to_char(start_date, 'YYYY-MM-DD') AS start, to_char(end_date, 'YYYY-MM-DD') AS "end",
            minutes, project, note, amount_cents, daily_rate_cents
     FROM ritmo.entries WHERE user_id = $1 AND start_date <= $3 AND end_date >= $2 ORDER BY start_date, id`,
    [userId, from, to],
  );
  return rows;
}

export async function createEntry(userId, values) {
  const { rows } = await database.query(
    `INSERT INTO ritmo.entries(user_id, kind, start_date, end_date, minutes, project, note, amount_cents, daily_rate_cents)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
    [userId, ...values],
  );
  return rows[0].id;
}

// Mantém a diária histórica ao editar um trabalho freelance que já a tinha aplicada.
export async function updateEntry(userId, id, values) {
  const { rowCount } = await database.query(
    `UPDATE ritmo.entries
     SET kind = $1, start_date = $2, end_date = $3, minutes = $4, project = $5, note = $6, amount_cents = $7::integer,
         daily_rate_cents = CASE
           WHEN kind = 'freelance' AND $1 = 'freelance' AND $7::integer IS NULL AND amount_cents IS NULL
           THEN COALESCE(daily_rate_cents, $8) ELSE $8
         END
     WHERE id = $9 AND user_id = $10`,
    [...values, id, userId],
  );
  return rowCount;
}

export async function deleteEntry(userId, id) {
  const { rowCount } = await database.query('DELETE FROM ritmo.entries WHERE id = $1 AND user_id = $2', [
    id, userId,
  ]);
  return rowCount;
}
