import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import vm from 'node:vm';

test('callback Google móvel abre a app com CSP ativa e conserva o link de recurso', async (t) => {
  const server = spawn(process.execPath, ['server.mjs'], {
    cwd: new URL('../', import.meta.url),
    env: {
      ...process.env, PORT: '0', RITMO_HOST: '127.0.0.1', RITMO_SECURE: '0', VERCEL: '0',
      JWT_SECRET: randomBytes(32).toString('hex'),
      GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'test-secret',
      GOOGLE_REDIRECT_URI: 'http://127.0.0.1:3000/api/auth/google/callback',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  t.after(async () => { server.kill(); await once(server, 'exit'); });
  const [output] = await once(server.stdout, 'data');
  const origin = output.toString().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  assert.ok(origin);
  const start = await fetch(origin + '/api/auth/google?mobile_challenge=' + 'a'.repeat(64), { redirect: 'manual' });
  assert.equal(start.status, 303);
  const state = new URL(start.headers.get('location')).searchParams.get('state');
  const cookie = start.headers.get('set-cookie').split(';')[0];
  // Uma autorização cancelada também tem de regressar à app em vez de ficar no navegador.
  const callback = await fetch(origin + '/api/auth/google/callback?state=' + state, { redirect: 'manual', headers: { Cookie: cookie } });
  assert.equal(callback.status, 303);
  assert.match(callback.headers.get('content-security-policy'), /default-src 'self'/);
  const html = await callback.text();
  const target = html.match(/id="mobile-return" href="([^"]+)"/)?.[1];
  assert.equal(target, 'gestao.ritmora.app://google?error=failed');
  assert.equal(callback.headers.get('location'), target);
  const scriptPath = html.match(/<script src="([^"]+)" defer>/)?.[1];
  assert.ok(scriptPath);
  const script = await fetch(origin + scriptPath);
  assert.equal(script.status, 200);
  assert.match(script.headers.get('content-type'), /text\/javascript/);
  let destination;
  vm.runInNewContext(await script.text(), {
    document: { getElementById: () => ({ href: target }) },
    window: { location: { replace: url => { destination = url; } } },
  });
  assert.equal(destination, target);

  const webStart = await fetch(origin + '/api/auth/google', { redirect: 'manual' });
  const webState = new URL(webStart.headers.get('location')).searchParams.get('state');
  const webCallback = await fetch(origin + '/api/auth/google/callback?state=' + webState, {
    redirect: 'manual', headers: { Cookie: webStart.headers.get('set-cookie').split(';')[0] },
  });
  assert.equal(webCallback.status, 303);
  assert.equal(webCallback.headers.get('location'), '/?google=failed');
});
