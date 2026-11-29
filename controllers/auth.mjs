import { authCookie, cookieValue, sessionCookieName } from '../http/auth-cookie.mjs';
import { sessionAge, sessionKey, signSession, verifySession } from '../http/session-jwt.mjs';
import { optionalCents } from '../http/money.mjs';
import {
  authenticate,
  createAccount,
  createSession,
  deleteAccount,
  findSession,
  removeSession,
  updateRates,
} from '../models/accounts.mjs';
import { clean, error, readJSON } from '../http/request.mjs';

export async function authController({ req, res, route, method, json }) {
  const token = cookieValue(req, sessionCookieName);
  const jwt = token?.length <= 1024 && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(token) ? token : null;
  const subject = await verifySession(jwt);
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
    const key = sessionKey();
    const account = register
      ? await createAccount(name, email, password)
      : await authenticate(email, password);
    if (!account) {
      if (register) throw error(409, 'Já existe uma conta com esse email.');
      throw error(401, 'Email ou palavra-passe incorretos.');
    }
    const signed = await signSession(account.id, key);
    await createSession(account.id, signed, subject ? jwt : null, sessionAge);
    res.setHeader('Set-Cookie', authCookie(sessionCookieName, signed, sessionAge));
    json(register ? 201 : 200, account);
    return null;
  }

  const session = subject ? await findSession(jwt) : null;
  const user = String(session?.id) === subject ? session : null;
  if (method === 'GET' && route === '/api/session') {
    json(200, user);
    return null;
  }
  if (!user) throw error(401, 'Entra na tua conta para continuar.');
  if (method === 'DELETE' && route === '/api/profile') {
    const { confirmation, accountId } = await readJSON(req);
    if (confirmation !== 'ELIMINAR') throw error(400, 'Escreve ELIMINAR para confirmar.');
    if (accountId !== user.id) throw error(409, 'A conta em sessão mudou. Volta a abrir a confirmação.');
    await deleteAccount(user.id);
    res.setHeader('Set-Cookie', authCookie(sessionCookieName, '', 0));
    json(200, {});
    return null;
  }
  if (method === 'PUT' && route === '/api/profile') {
    const data = await readJSON(req);
    const overtime_rate_cents = optionalCents(data.overtime_rate_cents);
    const labor_rate_cents = optionalCents(data.labor_rate_cents);
    await updateRates(user.id, overtime_rate_cents, labor_rate_cents);
    json(200, { ...user, overtime_rate_cents, labor_rate_cents });
    return null;
  }
  if (method === 'POST' && route === '/api/logout') {
    await removeSession(jwt);
    res.setHeader('Set-Cookie', authCookie(sessionCookieName, '', 0));
    json(200, {});
    return null;
  }
  return user;
}
