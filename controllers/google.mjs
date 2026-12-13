import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { SignJWT, createRemoteJWKSet, jwtVerify } from 'jose';
import { consumeMobileHandoff, createSession, getGoogleAccount } from '../models/accounts.mjs';
import { authCookie, cookieValue, secureCookie, sessionCookieName } from '../http/auth-cookie.mjs';
import { error, readJSON } from '../http/request.mjs';
import { sessionAge, sessionKey, signSession } from '../http/session-jwt.mjs';

const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const flowCookie = secureCookie ? '__Host-ritmora-google' : 'ritmora-google';
const issuer = 'ritmora';
const audience = 'ritmora-google-flow';
const mobileAudience = 'ritmora-mobile-handoff';
const mobileReturn = 'gestao.ritmora.app://google';
const hexToken = /^[0-9a-f]{64}$/;
const randomToken = () => randomBytes(32).toString('base64url');

function googleConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  try {
    const redirect = new URL(process.env.GOOGLE_REDIRECT_URI);
    const local = redirect.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(redirect.hostname);
    if ((redirect.protocol !== 'https:' && !local) || redirect.pathname !== '/api/auth/google/callback' ||
        redirect.search || redirect.hash || redirect.username || redirect.password) return null;
    return clientId && clientSecret ? { clientId, clientSecret, redirectUri: redirect.href } : null;
  } catch {
    return null;
  }
}

function redirect(res, location, cookies = []) {
  res.writeHead(303, { Location: location, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
    ...(cookies.length ? { 'Set-Cookie': cookies } : {}) });
  res.end();
}

function equalState(expected, received) {
  if (typeof expected !== 'string' || typeof received !== 'string') return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function googleController({ req, res, route, url, json }) {
  const config = googleConfig();
  if (route === '/api/auth/options') return json(200, { google: Boolean(config), googleMobile: Boolean(config) });
  if (route === '/api/auth/google/mobile/exchange') return exchangeMobileSession(req, res, json);
  if (!config) return redirect(res, '/?google=unavailable');
  const key = sessionKey();
  if (route === '/api/auth/google') {
    const mobileChallenge = url.searchParams.get('mobile_challenge');
    if (mobileChallenge !== null && !hexToken.test(mobileChallenge)) throw error(400, 'Pedido Google inválido.');
    const state = randomToken();
    const nonce = randomToken();
    const verifier = randomToken();
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const flow = await new SignJWT({ state, nonce, verifier, mobileChallenge })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setIssuer(issuer).setAudience(audience).setIssuedAt().setExpirationTime('10 min').sign(key);
    const authorize = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authorize.search = new URLSearchParams({
      client_id: config.clientId, redirect_uri: config.redirectUri, response_type: 'code',
      scope: 'openid email profile', state, nonce, code_challenge: challenge, code_challenge_method: 'S256',
    });
    return redirect(res, authorize.href, [authCookie(flowCookie, flow, 600)]);
  }

  const clear = authCookie(flowCookie, '', 0);
  const code = url.searchParams.get('code');
  const signedFlow = cookieValue(req, flowCookie);
  if (!signedFlow || signedFlow.length > 2048) {
    return redirect(res, '/?google=failed', [clear]);
  }
  let identity;
  let mobileChallenge;
  const failed = (reason) => mobileChallenge ? renderMobileReturn(res, '?error=' + reason, clear) : redirect(res, '/?google=' + reason, [clear]);
  try {
    const { payload: flow } = await jwtVerify(signedFlow, key, {
      algorithms: ['HS256'], issuer, audience, typ: 'JWT', maxTokenAge: '10 min', requiredClaims: ['exp'],
    });
    if (!equalState(flow.state, url.searchParams.get('state'))) return failed('failed');
    mobileChallenge = flow.mobileChallenge;
    if (!code || code.length > 2048) return failed('failed');
    const exchange = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      body: new URLSearchParams({
        code, grant_type: 'authorization_code', client_id: config.clientId, client_secret: config.clientSecret,
        redirect_uri: config.redirectUri, code_verifier: flow.verifier,
      }),
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
    });
    if (!exchange.ok) throw new Error('Código OAuth recusado.');
    const { id_token: idToken } = await exchange.json();
    const { payload } = await jwtVerify(idToken, googleKeys, {
      algorithms: ['RS256'], issuer: ['https://accounts.google.com', 'accounts.google.com'],
      audience: config.clientId, requiredClaims: ['sub', 'exp', 'iat'],
    });
    if (!equalState(flow.nonce, payload.nonce) || payload.email_verified !== true ||
        typeof payload.email !== 'string' || !/^\S+@\S+\.\S+$/.test(payload.email) ||
        payload.email.length > 254 || typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 255 ||
        (payload.azp !== undefined && payload.azp !== config.clientId)) throw new Error('Identidade Google inválida.');
    identity = payload;
  } catch {
    return failed('failed');
  }

  try {
    const email = identity.email.toLowerCase();
    const name = typeof identity.name === 'string' ? identity.name.trim().slice(0, 80) : '';
    const account = await getGoogleAccount(identity.sub, email, name || email.split('@')[0].slice(0, 80));
    if (!account) return failed('existing');
    if (mobileChallenge) {
      // O link contém um código de uso único, utilizável só com o verificador guardado na app.
      const handoff = await new SignJWT({ challenge: mobileChallenge })
        .setProtectedHeader({ alg: 'HS256', typ: 'JWT' }).setIssuer(issuer).setAudience(mobileAudience)
        .setSubject(String(account.id)).setIssuedAt().setExpirationTime('2 min').sign(key);
      await createSession(account.id, handoff, null, 120);
      return renderMobileReturn(res, '?code=' + encodeURIComponent(handoff), clear);
    }

    const session = await signSession(account.id, key);
    await createSession(account.id, session, null, sessionAge);
    return redirect(res, '/', [clear, authCookie(sessionCookieName, session, sessionAge)]);
  } catch (error) {
    console.warn('Falha ao iniciar sessão com Google.', error.cause?.code ?? error.code ?? '');
    return failed('unavailable');
  }
}

// Regressa automaticamente à app; o link fica disponível se o navegador bloquear a abertura.
function renderMobileReturn(res, suffix, clear) {
  res.writeHead(303, {
    Location: mobileReturn + suffix,
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer', 'Set-Cookie': clear,
  });
  res.end(`<!doctype html><html lang="pt-PT"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
    <title>Voltar ao Ritmora</title><h1>Ritmora</h1><p>A voltar ao Ritmora…</p>
    <p><a id="mobile-return" href="${mobileReturn}${suffix}">Voltar ao Ritmora</a></p>
    <script src="/google-return.js" defer></script></html>`);
}

async function exchangeMobileSession(req, res, json) {
  const { code, verifier } = await readJSON(req);
  if (typeof code !== 'string' || code.length > 1024 || typeof verifier !== 'string' || !hexToken.test(verifier)) {
    throw error(400, 'Pedido Google inválido.');
  }
  const key = sessionKey();
  let payload;
  try {
    ({ payload } = await jwtVerify(code, key, {
      algorithms: ['HS256'], issuer, audience: mobileAudience, typ: 'JWT',
      maxTokenAge: '2 min', requiredClaims: ['exp', 'sub'],
    }));
  } catch {
    throw error(401, 'O pedido de login expirou. Tenta novamente.');
  }
  const userId = Number(payload.sub);
  const challenge = createHash('sha256').update(verifier).digest('hex');
  if (!Number.isSafeInteger(userId) || userId < 1 || !equalState(payload.challenge, challenge) ||
      !await consumeMobileHandoff(code, userId)) throw error(401, 'O pedido de login é inválido ou já foi usado.');
  const session = await signSession(userId, key);
  await createSession(userId, session, null, sessionAge);
  res.setHeader('Set-Cookie', authCookie(sessionCookieName, session, sessionAge));
  json(200, {});
}
