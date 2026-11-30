'use strict';
/**
 * SQL injection and XSS tests — TH3.
 * Parameterized queries mean SQL strings in input are treated as data,
 * not executed. Zod schemas block many payloads before they even reach the DB.
 * XSS strings stored in templates must not execute when retrieved.
 */

const { test, before, after } = require('node:test');
const assert  = require('node:assert/strict');
const request = require('supertest');
const { setupTestDb, teardownTestDb } = require('../helpers/setup');

let app, seed;

before(async () => {
  setupTestDb('sqli');
  app  = require('../../src/app').createApp();
  seed = require('../../src/repo/seed');
  await seed.seed();
});

after(() => teardownTestDb());

async function getSession(username, password) {
  const h = await request(app).get('/api/v1/health');
  const sc = h.headers['set-cookie'] || [];
  const ck = sc.find(c => c.startsWith('__csrf='));
  const token = ck ? ck.split(';')[0].split('=')[1] : '';
  const cookieHeader = sc.map(c => c.split(';')[0]).join('; ');
  const res = await request(app)
    .post('/api/v1/auth/login')
    .set('Cookie', cookieHeader)
    .set('x-csrf-token', token)
    .send({ username, password });
  const cookies = (res.headers['set-cookie'] || []).map(c => c.split(';')[0]);
  return {
    cookies:   [...cookies, ...cookieHeader.split('; ')].join('; '),
    csrfToken: res.body.csrfToken || token,
  };
}

// ── TH3: SQL injection ────────────────────────────────────────────────────────

test('TH3: SQL injection in login username returns E_AUTH not DB error', async () => {
  const h = await request(app).get('/api/v1/health');
  const sc = h.headers['set-cookie'] || [];
  const ck = sc.find(c => c.startsWith('__csrf='));
  const token = ck ? ck.split(';')[0].split('=')[1] : '';
  const cookieHeader = sc.map(c => c.split(';')[0]).join('; ');

  // Classic SQL injection attempt — Zod blocks this because username
  // must match /^[a-zA-Z0-9_-]+$/ so the special chars fail validation.
  const res = await request(app)
    .post('/api/v1/auth/login')
    .set('Cookie', cookieHeader)
    .set('x-csrf-token', token)
    .send({ username: "' OR 1=1--", password: 'anything' });

  // Must return 400 (Zod blocks) or 401 (treated as unknown user) — never 500.
  assert.ok([400, 401].includes(res.status),
    `SQLi in username must return 400 or 401, got ${res.status}`);
  assert.ok(res.body.error, 'Must return error object');
  // Response must never contain SQL error detail.
  const body = JSON.stringify(res.body);
  assert.ok(!body.toLowerCase().includes('sqlite'),  'Must not expose SQLite error');
  assert.ok(!body.toLowerCase().includes('syntax'),  'Must not expose SQL syntax error');
  assert.ok(!body.includes('stack'),                 'Must not expose stack trace');
});

test('TH3: SQL injection in campaign ID path returns 400 or 404', async () => {
  const { cookies } = await getSession('operator', 'Operator@demo1');
  // UUID validation means non-UUID paths are caught by the route.
  const res = await request(app)
    .get("/api/v1/campaigns/' OR '1'='1")
    .set('Cookie', cookies);
  assert.ok([400, 404].includes(res.status),
    `SQLi in path must return 400 or 404, got ${res.status}`);
  assert.ok(!JSON.stringify(res.body).toLowerCase().includes('sqlite'));
});

test('TH3: Path traversal in campaign ID returns 404', async () => {
  const { cookies } = await getSession('operator', 'Operator@demo1');
  const res = await request(app)
    .get('/api/v1/campaigns/../../etc/passwd')
    .set('Cookie', cookies);
  assert.ok([400, 404].includes(res.status),
    `Path traversal must return 400 or 404, got ${res.status}`);
});

test('TH3: XSS string in template name is stored safely and not executed', async () => {
  const { cookies, csrfToken } = await getSession('operator', 'Operator@demo1');

  const xssName = '<script>alert("xss")</script>';
  const res = await request(app)
    .post('/api/v1/templates')
    .set('Cookie', cookies)
    .set('x-csrf-token', csrfToken)
    .send({
      name:         xssName,
      subject:      'Test Subject',
      sender_name:  'Test Sender',
      sender_email: 'test@northwind-university.local',
      html_body:    '<p>Hello world test content here.</p>',
    });

  // Template creation must succeed — the string is data, not code.
  assert.equal(res.status, 201, 'Template with XSS name must be accepted as data');
  assert.equal(res.body.template.name, xssName,
    'Name stored as-is (escaping happens at render time in the browser)');

  // Retrieving it must return the raw string — never execute it.
  const getRes = await request(app)
    .get(`/api/v1/templates/${res.body.template.id}`)
    .set('Cookie', cookies);
  assert.equal(getRes.status, 200);
  assert.equal(getRes.body.template.name, xssName,
    'XSS string returned as data, not executed server-side');
});

test('TH3: Parameterized query — no string concatenation in template fetch', async () => {
  const { cookies } = await getSession('operator', 'Operator@demo1');
  // A UUID with SQL fragments — parameterized query treats this as a literal string.
  const maliciousId = "00000000-0000-0000-0000'; DROP TABLE templates;--";
  const res = await request(app)
    .get(`/api/v1/templates/${encodeURIComponent(maliciousId)}`)
    .set('Cookie', cookies);

  // Must return 404 (not found as a UUID) — not a 500 from SQL error.
  assert.equal(res.status, 404,
    'Malicious ID treated as data — returns 404, not SQL error');
  assert.ok(!JSON.stringify(res.body).toLowerCase().includes('sqlite'));

  // Verify templates table still exists.
  const listRes = await request(app)
    .get('/api/v1/templates')
    .set('Cookie', cookies);
  assert.equal(listRes.status, 200,
    'Templates table must still exist after injection attempt');
});

test('TH3: No stack trace in any error response', async () => {
  const h = await request(app).get('/api/v1/health');
  const sc = h.headers['set-cookie'] || [];
  const ck = sc.find(c => c.startsWith('__csrf='));
  const token = ck ? ck.split(';')[0].split('=')[1] : '';
  const cookieHeader = sc.map(c => c.split(';')[0]).join('; ');

  const payloads = [
    { username: "'; DROP TABLE users;--", password: 'x' },
    { username: 'x'.repeat(200), password: 'x' },
    { username: '\x00\x01\x02', password: 'x' },
  ];

  for (const payload of payloads) {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .set('Cookie', cookieHeader)
      .set('x-csrf-token', token)
      .send(payload);

    const body = JSON.stringify(res.body);
    assert.ok(!body.includes('at Object.'),  'No stack trace in response');
    assert.ok(!body.includes('node_modules'), 'No internal paths in response');
    assert.ok(res.status < 500 || res.body.error?.code === 'E_INTERNAL',
      'Server errors must use E_INTERNAL code only');
  }
});
