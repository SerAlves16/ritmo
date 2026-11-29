import pg from 'pg';

export function createPool({ direct = false } = {}) {
  const variable = direct && process.env.DATABASE_URL_UNPOOLED?.trim()
    ? 'DATABASE_URL_UNPOOLED' : 'DATABASE_URL';
  const rawUrl = process.env[variable]?.trim();
  if (!rawUrl) throw new Error('Define ' + variable + ' no ficheiro .env.');

  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error(variable + ' inválida. Cola a URL de ligação PostgreSQL completa.');
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname) {
    throw new Error(variable + ' tem de ser uma URL PostgreSQL.');
  }

  // Para Neon, verifica também o nome do servidor no certificado TLS.
  if (url.hostname.endsWith('.neon.tech')) url.searchParams.set('sslmode', 'verify-full');

  const pool = new pg.Pool({
    connectionString: url.href,
    enableChannelBinding: true,
    max: direct ? 1 : 5,
    connectionTimeoutMillis: 15000,
  });
  pool.on('error', (error) => console.error('Ligação PostgreSQL interrompida.', error.code ?? ''));
  return pool;
}

// Todas as operações de uma transação usam a mesma ligação do pool.
export async function transaction(database, work) {
  const client = await database.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
