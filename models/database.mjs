import { createPool, transaction as runTransaction } from './postgres.mjs';

let pool;
const unavailable = (cause) => Object.assign(new Error('A base de dados está temporariamente indisponível. Tenta novamente em instantes.', { cause }), { status: 503 });

function getPool() {
  try {
    // A página e os ficheiros estáticos não dependem da configuração do Neon.
    return pool ??= createPool();
  } catch (cause) {
    throw unavailable(cause);
  }
}

const unavailableCodes = new Set([
  'ECONNREFUSED', 'ECONNRESET', 'EPIPE', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN',
  '57P01', '57P02', '57P03', '53300', '3D000', '3F000', '42P01', '42501',
]);

async function withDatabase(work) {
  const database = getPool();
  try {
    return await work(database);
  } catch (cause) {
    const code = cause.code ?? '';
    if (unavailableCodes.has(code) || /^(08|28|ERR_TLS_|CERT_|UNABLE_TO_VERIFY_)/.test(code) ||
        /connection terminated|timeout exceeded when trying to connect/i.test(cause.message)) {
      throw unavailable(cause);
    }
    throw cause;
  }
}

export const query = (sql, values) => withDatabase((database) => database.query(sql, values));
export const transaction = (work) => withDatabase((database) => runTransaction(database, work));
