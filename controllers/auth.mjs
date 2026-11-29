import { optionalCents } from '../http/money.mjs';
import {
  authenticate,
  createAccount,
  createSession,
  findSession,
  removeSession,
  updateRates,
} from '../models/accounts.mjs';
import { clean, error, readJSON } from '../http/request.mjs';

const sessionAge = 7 * 86400;
const cookie = (token, age) =>
  `ritmo=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${process.env.RITMO_SECURE === '1' ? '; Secure' : ''}`;

export async function authController({ req, res, route, method, json }) {
  const token = /(?:^|;\s*)ritmo=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
  if (method === 'POST' && ['/api/register', '/api/login'].includes(route)) {
    const data = await readJSON(req);
    const name = clean(data.name, 80);
    const email = clean(data.email, 254).toLowerCase();
    const password = data.password;
    const register = route === '/api/register';
    if (
      !/^\S+@\S+\.\S+$/.test(email) ||
      typeof password !== 'string' ||
      password.length < 8 ||
      password.length > 128 ||
      (register && !name)
    ) {
      throw error(400, 'Confirma o email e usa uma palavra-passe de 8 a 128 caracteres.');
    }
    const account = register
      ? await createAccount(name, email, password)
      : await authenticate(email, password);
    if (!account) {
      if (register) throw error(409, 'Já existe uma conta com esse email.');
      throw error(401, 'Email ou palavra-passe incorretos.');
    }
    res.setHeader('Set-Cookie', cookie(await createSession(account.id, token, sessionAge), sessionAge));
    json(register ? 201 : 200, account);
    return null;
  }

  const user = await findSession(token);
  if (method === 'GET' && route === '/api/session') {
    json(200, user);
    return null;
  }
  if (!user) throw error(401, 'Entra na tua conta para continuar.');
  if (method === 'PUT' && route === '/api/profile') {
    const data = await readJSON(req);
    const overtime_rate_cents = optionalCents(data.overtime_rate_cents);
    const labor_rate_cents = optionalCents(data.labor_rate_cents);
    await updateRates(user.id, overtime_rate_cents, labor_rate_cents);
    json(200, { ...user, overtime_rate_cents, labor_rate_cents });
    return null;
  }
  if (method === 'POST' && route === '/api/logout') {
    await removeSession(token);
    res.setHeader('Set-Cookie', cookie('', 0));
    json(200, {});
    return null;
  }
  return user;
}
