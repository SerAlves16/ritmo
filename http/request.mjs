export const error = (status, message) => Object.assign(new Error(message), { status });
export const clean = (value, length) => (typeof value === 'string' ? value.trim().slice(0, length) : '');
export const dateValid = (value) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  value >= '1900-01-01' &&
  value <= '9999-12-31' &&
  !Number.isNaN(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value;

export async function readJSON(req) {
  if (!req.headers['content-type']?.startsWith('application/json')) throw error(415, 'Formato inválido.');
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 8192) throw error(413, 'O pedido é demasiado grande.');
    chunks.push(chunk);
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks));
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch {}
  throw error(400, 'Pedido inválido.');
}
