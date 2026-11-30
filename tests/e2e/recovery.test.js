'use strict';
/**
 * E2E recovery tests — T-final d.
 * Tests: DB data persists after simulated restart, migration is idempotent,
 * audit chain remains valid after restart, fail-fast on missing SESSION_SECRET.
 */

const { test, before, after } = require('node:test');
const assert  = require('node:assert/strict');
const path    = require('path');
const fs      = require('fs');
const { setupTestDb, teardownTestDb } = require('../helpers/setup');

const TEST_DB = path.resolve('./data/test_recovery_' + process.pid + '.db');

before(() => {
  process.env.SESSION_SECRET = 'test-secret-minimum-32-chars-padding-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx';
  process.env.DB_PATH        = TEST_DB;
  process.env.NODE_ENV       = 'test';

  // Clear module cache so db.js picks up new DB_PATH.
  for (const key of Object.keys(require.cache)) {
    if (key.includes(path.sep + 'src' + path.sep)) delete require.cache[key];
  }

  const { migrate } = require('../../src/repo/migrate');
  migrate();
});

after(() => {
  for (const suffix of ['', '-shm', '-wal']) {
    try { fs.unlinkSync(TEST_DB + suffix); } catch (_) {}
  }
});

// ── T-final d: Safe failure + recovery ───────────────────────────────────────

test('T-final d: Migration is idempotent — running twice causes no errors', () => {
  // This is the core idempotency test.
  // All tables use CREATE TABLE IF NOT EXISTS and CREATE INDEX IF NOT EXISTS.
  assert.doesNotThrow(() => {
    const { migrate } = require('../../src/repo/migrate');
    migrate();
    migrate(); // Run again — must not throw.
  }, 'Running migration twice must not throw any error');
});

test('T-final d: All 11 tables exist after double migration', () => {
  const { getDb } = require('../../src/repo/db');
  const db = getDb();

  const tables = db
    .prepare(`SELECT name FROM sqlite_master WHERE type='table' ORDER BY name`)
    .all()
    .map(r => r.name);

  const required = [
    'audit_events', 'campaign_recipients', 'campaigns', 'events',
    'lessons', 'participants', 'results', 'rules', 'sessions',
    'templates', 'users',
  ];

  for (const t of required) {
    assert.ok(tables.includes(t), `Table '${t}' must exist after double migration`);
  }
});

test('T-final d: Data written before simulated restart persists after', () => {
  const { getDb }         = require('../../src/repo/db');
  const { appendAudit }   = require('../../src/security/audit/log');
  const db = getDb();

  // Write a known audit event.
  appendAudit({
    action: 'system.start', outcome: 'success',
    detail: { test: 'recovery-persistence' },
  });

  // Count events written.
  const before = db.prepare('SELECT COUNT(*) as n FROM audit_events').get().n;
  assert.ok(before > 0, 'Audit event must be written');

  // Simulate restart: clear module cache and re-require db (same DB file).
  for (const key of Object.keys(require.cache)) {
    if (key.includes(path.join('src','repo','db'))) delete require.cache[key];
  }

  const { getDb: getDb2 } = require('../../src/repo/db');
  const db2 = getDb2();
  const after = db2.prepare('SELECT COUNT(*) as n FROM audit_events').get().n;

  assert.equal(after, before,
    'All audit events must persist across a simulated restart (SQLite WAL)');
});

test('T-final d: Audit chain is valid after simulated restart', () => {
  // Write a few more audit events.
  const { appendAudit } = require('../../src/security/audit/log');
  appendAudit({ action: 'login.success', outcome: 'success', detail: { test: 'chain-after-restart' } });
  appendAudit({ action: 'logout',        outcome: 'success', detail: {} });

  // Clear db cache to simulate restart.
  for (const key of Object.keys(require.cache)) {
    if (key.includes(path.join('src','security','audit'))) delete require.cache[key];
    if (key.includes(path.join('src','repo','db')))        delete require.cache[key];
  }

  const { verifyChain } = require('../../src/security/audit/verify');
  const result = verifyChain();

  assert.equal(result.ok, true,
    `Audit chain must be valid after restart. Errors: ${JSON.stringify(result.errors)}`);
  assert.ok(result.totalRows >= 2, 'Must have at least the events we wrote');
});

test('T-final d: Config loader throws if SESSION_SECRET is missing', () => {
  // Save current value.
  const original = process.env.SESSION_SECRET;
  delete process.env.SESSION_SECRET;

  // Clear config cache.
  for (const key of Object.keys(require.cache)) {
    if (key.includes(path.join('src','config','index'))) delete require.cache[key];
  }

  assert.throws(
    () => require('../../src/config/index'),
    /SESSION_SECRET/,
    'Config loader must throw with SESSION_SECRET in the message when missing',
  );

  // Restore.
  process.env.SESSION_SECRET = original;
  for (const key of Object.keys(require.cache)) {
    if (key.includes(path.join('src','config','index'))) delete require.cache[key];
  }
});

test('T-final d: Config loader throws if SESSION_SECRET is CHANGE_ME placeholder', () => {
  const original = process.env.SESSION_SECRET;
  process.env.SESSION_SECRET = 'CHANGE_ME_BEFORE_RUNNING';

  for (const key of Object.keys(require.cache)) {
    if (key.includes(path.join('src','config','index'))) delete require.cache[key];
  }

  assert.throws(
    () => require('../../src/config/index'),
    /SESSION_SECRET/,
    'Config must reject the CHANGE_ME placeholder',
  );

  process.env.SESSION_SECRET = original;
  for (const key of Object.keys(require.cache)) {
    if (key.includes(path.join('src','config','index'))) delete require.cache[key];
  }
});

test('T-final d: Health endpoint responds after simulated restart', async () => {
  const request = require('supertest');

  for (const key of Object.keys(require.cache)) {
    if (key.includes(path.sep + 'src' + path.sep) && !key.includes('node_modules')) {
      delete require.cache[key];
    }
  }

  process.env.SESSION_SECRET = 'test-secret-minimum-32-chars-padding-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx';
  process.env.DB_PATH        = TEST_DB;

  const { createApp } = require('../../src/app');
  const app = createApp();

  const res = await request(app).get('/api/v1/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'ok');
});
