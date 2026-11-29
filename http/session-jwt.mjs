import { randomUUID } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { error } from './request.mjs';

const issuer = 'ritmora';
const audience = 'ritmora-web';
export const sessionAge = 7 * 86400;

export function sessionKey() {
  // Um segredo aleatório de 32 bytes em hexadecimal evita chaves de baixa entropia.
  const secret = process.env.JWT_SECRET?.trim() ?? '';
  if (!/^[a-f0-9]{64}$/i.test(secret)) {
    throw error(503, 'A autenticação está temporariamente indisponível.');
  }
  return Buffer.from(secret, 'hex');
}

export function signSession(id, key) {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuer(issuer)
    .setAudience(audience)
    .setSubject(String(id))
    .setJti(randomUUID())
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + sessionAge)
    .sign(key);
}

export async function verifySession(token) {
  if (!token) return null;
  const key = sessionKey();
  try {
    const { payload } = await jwtVerify(token, key, {
      algorithms: ['HS256'],
      typ: 'JWT',
      issuer,
      audience,
      requiredClaims: ['sub', 'jti', 'exp', 'iat'],
      maxTokenAge: sessionAge,
    });
    return typeof payload.sub === 'string' && /^\d+$/.test(payload.sub) ? payload.sub : null;
  } catch {
    return null;
  }
}
