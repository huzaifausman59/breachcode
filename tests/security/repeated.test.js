'use strict';
/**
 * Repeated submission tests — T-final c.
 * Verifies that duplicate tracking events (double-click, double-submit,
 * double-report) are recorded only once due to the UNIQUE constraint
 * on (campaign_recipient_id, event_type) in the events table.
 * Satisfies T4 (event accuracy) and T-final c.
 */

const { test, before, after } = require('node:test');
const assert  = require('node:assert/strict');
const request = require('supertest');
const crypto  = require('crypto');
const { setupTestDb, teardownTestDb } = require('../helpers/setup');

let app, seed, db;

before(async () => {
  setupTestDb('repeated');
  app  = require('../../src/app').createApp();
  seed = require('../../src/repo/seed');
  await seed.seed();
  db   = require('../../src/repo/db').getDb();
});

after(() => teardownTestDb());

/**
 * Create a real recipient in the DB so we have a valid token to track.
 */
function createTestRecipient() {
  const { upsertParticipant }                      = require('../../src/repo/participantRepo');
  const { createTemplate }                         = require('../../src/repo/templateRepo');
  const { createCampaign, createRecipient }        = require('../../src/repo/campaignRepo');

  const p = upsertParticipant({
    email:          `repeat-${Date.now()}@northwind-university.local`,
    consent_at:     '2026-01-01T00:00:00Z',
    consent_source: 'csv_import',
  });

  const t = createTemplate({
    name: 'Repeat Test', subject: 'Test', sender_name: 'NWU',
    sender_email: 'x@northwind-university.local',
    html_body: '<p>Test</p>', created_by: null,
  });

  const c = createCampaign({
    name: 'Repeat Campaign', template_id: t.id, phase: 'pre', created_by: null,
  });

  const token = crypto.randomBytes(16).toString('hex');
  createRecipient({ campaign_id: c.id, participant_id: p.id, token });
  return token;
}

function countEvents(token, eventType) {
  return db.prepare(`
    SELECT COUNT(*) as n FROM events e
    JOIN campaign_recipients cr ON cr.id = e.campaign_recipient_id
    WHERE cr.token = ? AND e.event_type = ?
  `).get(token, eventType).n;
}

// ── T-final c: Repeated submission idempotency ────────────────────────────────

test('T-final c: Double-click records only one clicked event', async () => {
  const token = createTestRecipient();

  // First click.
  await request(app).get(`/api/v1/t/c/${token}`);
  // Second click.
  await request(app).get(`/api/v1/t/c/${token}`);

  const count = countEvents(token, 'clicked');
  assert.equal(count, 1,
    'Clicking the link twice must record exactly 1 clicked event (idempotent)');
});

test('T-final c: Double-submit records only one submitted event', async () => {
  const token = createTestRecipient();

  // First submit.
  await request(app)
    .post(`/api/v1/t/s/${token}`)
    .send({ username: 'victim', password: 'secret123' });

  // Second submit.
  await request(app)
    .post(`/api/v1/t/s/${token}`)
    .send({ username: 'victim', password: 'secret123' });

  const count = countEvents(token, 'submitted');
  assert.equal(count, 1,
    'Submitting the form twice must record exactly 1 submitted event (idempotent)');
});

test('T-final c: Double-report records only one reported event', async () => {
  const token = createTestRecipient();

  await request(app).get(`/api/v1/t/r/${token}`);
  await request(app).get(`/api/v1/t/r/${token}`);

  const count = countEvents(token, 'reported');
  assert.equal(count, 1,
    'Reporting phishing twice must record exactly 1 reported event (idempotent)');
});

test('T-final c: Double open records only one opened event', async () => {
  const token = createTestRecipient();

  // Open pixel — always returns 200 regardless.
  await request(app).get(`/api/v1/t/o/${token}`);
  await request(app).get(`/api/v1/t/o/${token}`);

  const count = countEvents(token, 'opened');
  assert.equal(count, 1,
    'Opening the email twice must record exactly 1 opened event (idempotent)');
});

test('T-final c: Multiple different event types are each recorded once', async () => {
  const token = createTestRecipient();

  await request(app).get(`/api/v1/t/o/${token}`);   // opened
  await request(app).get(`/api/v1/t/c/${token}`);   // clicked
  await request(app).post(`/api/v1/t/s/${token}`);  // submitted
  await request(app).get(`/api/v1/t/r/${token}`);   // reported

  // Repeat all.
  await request(app).get(`/api/v1/t/o/${token}`);
  await request(app).get(`/api/v1/t/c/${token}`);
  await request(app).post(`/api/v1/t/s/${token}`);
  await request(app).get(`/api/v1/t/r/${token}`);

  assert.equal(countEvents(token, 'opened'),    1, 'opened: exactly 1');
  assert.equal(countEvents(token, 'clicked'),   1, 'clicked: exactly 1');
  assert.equal(countEvents(token, 'submitted'), 1, 'submitted: exactly 1');
  assert.equal(countEvents(token, 'reported'),  1, 'reported: exactly 1');
});

test('T-final c: Double opt-out is handled safely', async () => {
  const token = createTestRecipient();

  await request(app).get(`/api/v1/t/x/${token}`);
  await request(app).get(`/api/v1/t/x/${token}`);

  const count = countEvents(token, 'opted_out');
  assert.equal(count, 1,
    'Opting out twice must record exactly 1 opted_out event (idempotent)');
});
