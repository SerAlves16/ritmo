import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { SignJWT } from 'jose';
import { sessionAge, sessionKey, signSession, verifySession } from '../http/session-jwt.mjs';

const secret = randomBytes(32).toString('hex');
process.env.JWT_SECRET = secret;

test('aceita um JWT válido e rejeita alterações, chaves diferentes e tokens antigos', async () => {
  const token = await signSession(41, sessionKey());
  assert.equal(await verifySession(token), '41');
  const [header, body, signature] = token.split('.');
  const modified = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url')), sub: '42' })).toString('base64url');
  assert.equal(await verifySession([header, modified, signature].join('.')), null);
  assert.equal(await verifySession(await signSession(41, randomBytes(32))), null);
  assert.equal(await verifySession('a'.repeat(64)), null);
});

test('rejeita JWT expirado ou emitido para outra finalidade', async () => {
  const now = Math.floor(Date.now() / 1000);
  const issue = (aud, expires) => new SignJWT({})
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuedAt(now - 10).setExpirationTime(expires).setIssuer('ritmora')
    .setAudience(aud).setSubject('41').setJti('session-id').sign(sessionKey());
  assert.equal(await verifySession(await issue('ritmora-web', now - 1)), null);
  assert.equal(await verifySession(await issue('ritmora-google-flow', now + sessionAge)), null);
});

test('sem JWT_SECRET, o servidor recusa autenticar sem assumir uma chave padrão', () => {
  delete process.env.JWT_SECRET;
  try {
    assert.throws(sessionKey, { status: 503 });
  } finally {
    process.env.JWT_SECRET = secret;
  }
});
