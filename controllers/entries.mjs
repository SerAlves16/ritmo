import { optionalCents } from '../http/money.mjs';
import { createEntry, deleteEntry, listEntries, updateEntry } from '../models/entries.mjs';
import { clean, dateValid, error, readJSON } from '../http/request.mjs';

function entryFrom(data, user) {
  const { kind, start, end, minutes } = data;
  if (
    !['extra', 'vacation', 'freelance'].includes(kind) ||
    !dateValid(start) ||
    !dateValid(end) ||
    end < start
  ) {
    throw error(400, 'Confirma o tipo e as datas do registo.');
  }
  if (kind === 'extra' && (start !== end || !Number.isInteger(minutes) || minutes < 1 || minutes > 1440)) {
    throw error(400, 'Introduz entre 1 minuto e 24 horas extra num único dia.');
  }
  const amount = kind === 'freelance' ? optionalCents(data.amount_cents) : null;
  const dailyRate = kind === 'freelance' && amount === null ? (user.labor_rate_cents ?? null) : null;
  return [
    kind,
    start,
    end,
    kind === 'extra' ? minutes : 0,
    kind === 'freelance' ? clean(data.project, 100) : '',
    clean(data.note, 500),
    amount,
    dailyRate,
  ];
}

export async function entriesController({ req, route, method, url, json }, user) {
  if (route === '/api/entries' && method === 'GET') {
    const from = url.searchParams.get('from');
    const to = url.searchParams.get('to');
    if (!dateValid(from) || !dateValid(to) || from > to) throw error(400, 'Intervalo inválido.');
    return json(200, await listEntries(user.id, from, to));
  }
  if (route === '/api/entries' && method === 'POST') {
    return json(201, { id: await createEntry(user.id, entryFrom(await readJSON(req), user)) });
  }
  const id = Number(/^\/api\/entries\/(\d{1,15})$/.exec(route)?.[1]);
  if (Number.isInteger(id) && id > 0 && id <= 2_147_483_647 && ['DELETE', 'PUT'].includes(method)) {
    const changed =
      method === 'PUT'
        ? await updateEntry(user.id, id, entryFrom(await readJSON(req), user))
        : await deleteEntry(user.id, id);
    if (!changed) throw error(404, 'Registo indisponível.');
    return json(200, {});
  }
  throw error(404, 'Pedido indisponível.');
}
