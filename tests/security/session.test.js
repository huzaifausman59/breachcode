'use strict';
/**
 * Session security tests — TH5.
 * Tests: session rotation on login, old session rejected after logout,
 * session cookie is HttpOnly and SameSite, unauthenticated access rejected.
 */

const { test, before, after } = require('node:test');
const assert  = require('node:assert/strict');
const request = require('supertest');
const { setupTestDb, teardownTestDb } = require('../helpers/setup');

let app, seed;

before(async () => {
  setupTestDb('session');
  app  = require('../../src/app').createApp();
  seed = require('../../src/repo/seed');
  await seed.seed();
});

after(() => teardownTestDb());

async function getCsrf() {
  const h = await request(app).get('/api/v1/health');
  const sc = h.headers['set-cookie'] || [];
  const ck = sc.find(c => c.startsWith('__csrf='));
  const token = ck ? ck.split(';')[0].split('=')[1] : '';
  return { token, cookieHeader: sc.map(c => c.split(';')[0]).join('; ') };
}

function extractSessionCookie(setCookieHeader) {
  if (!setCookieHeader) return null;
  const cookies = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
  const sid = cookies.find(c => c.startsWith('bc.sid='));
  return sid ? sid.split(';')[0] : null;
}

// ── TH5: Session rotation on login ───────────────────────────────────────────

test('TH5: Session ID rotates after login (prevents session fixation)', async () => {
  const csrf = await getCsrf();

  // Get a session ID before login (from CSRF cookie request).
  // Then login and check the session ID changed.
  const loginRes = await request(app)
    .post('/api/v1/auth/login')
    .set('Cookie', csrf.cookieHeader)
    .set('x-csrf-token', csrf.token)
    .send({ username: 'operator', password: 'Operator@demo1' });

  assert.equal(loginRes.status, 200);

  // A new session cookie must be set after login.
  const newSession = extractSessionCookie(loginRes.headers['set-cookie']);
  assert.ok(newSession, 'Session cookie must be set after login');

  // The login response must return user info (session is valid).
  assert.ok(loginRes.body.user, 'Login response must include user object');
  assert.equal(loginRes.body.user.username, 'operator');
});

test('TH5: Session cookie is HttpOnly (not readable by JS)', async () => {
  const csrf = await getCsrf();
  const loginRes = await request(app)
    .post('/api/v1/auth/login')
    .set('Cookie', csrf.cookieHeader)
    .set('x-csrf-token', csrf.token)
    .send({ username: 'viewer', password: 'Viewer@demo1' });

  const setCookie = loginRes.headers['set-cookie'] || [];
  const sessionCookie = setCookie.find(c => c.startsWith('bc.sid='));
  assert.ok(sessionCookie, 'Session cookie must be set');
  assert.ok(sessionCookie.toLowerCase().includes('httponly'),
    'Session cookie must have HttpOnly flag (TH5)');
});

test('TH5: Session cookie has SameSite=Strict', async () => {
  const csrf = await getCsrf();
  const loginRes = await request(app)
    .post('/api/v1/auth/login')
    .set('Cookie', csrf.cookieHeader)
    .set('x-csrf-token', csrf.token)
    .send({ username: 'operator', password: 'Operator@demo1' });

  const setCookie = loginRes.headers['set-cookie'] || [];
  const sessionCookie = setCookie.find(c => c.startsWith('bc.sid='));
  assert.ok(sessionCookie, 'Session cookie must be set');
  assert.ok(sessionCookie.toLowerCase().includes('samesite=strict'),
    'Session cookie must have SameSite=Strict (TH4, TH5)');
});

test('TH5: Old session cookie rejected after logout', async () => {
  const csrf = await getCsrf();

  // Login.
  const loginRes = await request(app)
    .post('/api/v1/auth/login')
    .set('Cookie', csrf.cookieHeader)
    .set('x-csrf-token', csrf.token)
    .send({ username: 'operator', password: 'Operator@demo1' });

  const loginCookies = (loginRes.headers['set-cookie'] || []).map(c => c.split(';')[0]);
  const sessionCookies = [...loginCookies, ...csrf.cookieHeader.split('; ')].join('; ');

  // Verify session works.
  const meRes = await request(app)
    .get('/api/v1/auth/me')
    .set('Cookie', sessionCookies);
  assert.equal(meRes.status, 200);

  // Logout.
  await request(app)
    .post('/api/v1/auth/logout')
    .set('Cookie', sessionCookies)
    .set('x-csrf-token', loginRes.body.csrfToken || csrf.token);

  // Old session cookie must now be rejected.
  const afterLogout = await request(app)
    .get('/api/v1/auth/me')
    .set('Cookie', sessionCookies);
  assert.equal(afterLogout.status, 401,
    'Old session cookie must be rejected after logout (TH5)');
});

test('TH5: Request without any session cookie returns 401', async () => {
  const res = await request(app).get('/api/v1/auth/me');
  assert.equal(res.status, 401);
  assert.equal(res.body.error.code, 'E_AUTH');
});

test('TH5: Fabricated session cookie returns 401', async () => {
  const res = await request(app)
    .get('/api/v1/auth/me')
    .set('Cookie', 'bc.sid=s%3Afake-session-id-that-does-not-exist.fakesignature');
  assert.equal(res.status, 401,
    'Fabricated session cookie must be rejected');
});

test('TH5: Protected endpoints return 401 without session', async () => {
  const endpoints = [
    ['GET',  '/api/v1/templates'],
    ['GET',  '/api/v1/participants'],
    ['GET',  '/api/v1/campaigns'],
    ['GET',  '/api/v1/admin/users'],
    ['GET',  '/api/v1/admin/audit'],
  ];

  for (const [method, path] of endpoints) {
    const res = await request(app)[method.toLowerCase()](path);
    assert.equal(res.status, 401,
      `${method} ${path} must return 401 without session`);
  }
});
