import { createServer } from 'node:http';
import { authController } from './controllers/auth.mjs';
import { entriesController } from './controllers/entries.mjs';
import { error } from './http/request.mjs';
import { renderWeb } from './views/web.mjs';
import { database } from './models/database.mjs';

const server = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  );
  const json = (status, value) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(value));
  };

  try {
    const url = new URL(req.url, 'http://localhost');
    const route = url.pathname;
    const method = req.method;
    if (renderWeb(route, method, res)) return;
    if (!route.startsWith('/api/')) throw error(404, 'Página indisponível.');
    if (method !== 'GET' && req.headers['sec-fetch-site'] === 'cross-site')
      throw error(403, 'Pedido recusado.');

    const context = { req, res, url, route, method, json };
    const user = await authController(context);
    if (user) await entriesController(context, user);
  } catch (cause) {
    if (!cause.status) console.error(cause);
    if (!res.headersSent)
      json(cause.status || 500, cause.status ? cause.message : 'Ocorreu um erro. Tenta novamente.');
  }
});
const host = process.env.RITMO_HOST || '127.0.0.1';
const port = Number(process.env.PORT || 3000);
try {
  const { rows: [schema] } = await database.query(
    "SELECT to_regclass('ritmo.users') AS users, to_regclass('ritmo.entries') AS entries, to_regclass('ritmo.sessions') AS sessions",
  );
  if (!schema.users || !schema.entries || !schema.sessions) {
    throw new Error('Executa npm run db:migrate para preparar a base de dados.');
  }
} catch (error) {
  await database.end();
  console.error('Falha ao iniciar o servidor PostgreSQL.', error.code ?? error.message);
  process.exit(1);
}
server.listen(port, host, () => console.log(`Ritmo em http://${host}:${server.address().port}`));
