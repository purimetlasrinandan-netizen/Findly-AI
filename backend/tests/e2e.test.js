import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Use an isolated temporary SQLite DB for the E2E test
const tmpDb = path.join(os.tmpdir(), `findly-e2e-${Date.now()}.db`);
process.env.FINDLY_DB_PATH = tmpDb;

const { createApp } = await import('../src/server.js');
const { db } = await import('../src/db.js');

// Minimal valid 1x1 PNG buffer
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

const app = createApp();
const server = app.listen(0);
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}/api`;

async function postReport(fields, withImage = true) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    form.append(k, String(v));
  }
  if (withImage) {
    form.append('image', new Blob([TINY_PNG], { type: 'image/png' }), 'sample.png');
  }
  const res = await fetch(`${baseUrl}/reports`, { method: 'POST', body: form });
  const data = await res.json();
  assert.equal(res.status, 201, `Expected 201, got ${res.status}: ${JSON.stringify(data)}`);
  return data;
}

try {
  console.log('1. Checking /api/health...');
  const healthRes = await fetch(`${baseUrl}/health`);
  const health = await healthRes.json();
  assert.equal(health.ok, true);

  console.log('2. Submitting LOST demo report (Black wireless earbuds case, Campus Library)...');
  const lostTime = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  const lostRes = await postReport({
    type: 'lost',
    title: 'Black wireless earbuds case',
    category: 'Electronics & Audio',
    description: 'Matte black wireless earbuds charging case lost in the campus library.',
    location_name: 'Campus Library',
    occurred_at: lostTime,
    private_characteristics: 'Small scratch near USB-C port\nBlue dot sticker inside lid',
    reporter_name: 'Demo Owner',
    is_demo: 'true'
  });

  assert.equal(lostRes.report.type, 'lost');
  assert.equal(lostRes.report.is_demo, true);
  assert.ok(lostRes.report.image_path, 'Image path should be stored');
  assert.equal(lostRes.report.private_characteristics_json, undefined, 'Private traits must NOT be exposed in public API');
  assert.equal(lostRes.report.has_private_characteristics, true);

  console.log('3. Submitting unrelated FOUND demo report (Red leather wallet, Sports Complex) to verify no false match...');
  const unrelatedFound = await postReport({
    type: 'found',
    title: 'Red leather wallet',
    category: 'Wallets & Cards',
    description: 'Red leather bifold wallet found near the gym bleachers.',
    location_name: 'Sports Complex',
    occurred_at: new Date().toISOString(),
    additional_observations: 'Contains transit card',
    reporter_name: 'Demo Finder A',
    is_demo: 'true'
  });
  assert.equal(unrelatedFound.matches_found, 0, 'Unrelated wallet must NOT match earbuds case');

  console.log('4. Submitting matching FOUND demo report (Black wireless earbuds case, Library Study Area)...');
  const foundRes = await postReport({
    type: 'found',
    title: 'Black wireless earbuds case',
    category: 'Electronics & Audio',
    description: 'Black wireless earbuds charging case found near the library study area.',
    location_name: 'Library Study Area',
    occurred_at: new Date().toISOString(),
    additional_observations: 'Small scratch near USB-C port, sitting on study table',
    reporter_name: 'Demo Finder B',
    is_demo: 'true'
  });

  assert.ok(foundRes.matches_found >= 1, 'Expected at least 1 candidate match');

  console.log('5. Verifying match scoring, explanations, and security...');
  const matchesRes = await fetch(`${baseUrl}/matches`);
  const { matches } = await matchesRes.json();
  assert.equal(matches.length, 1);
  const match = matches[0];
  assert.ok(match.overall_score >= 60, `Expected strong score, got ${match.overall_score}`);
  assert.ok(match.supporting_reasons.length > 0, 'Expected supporting reasons');
  assert.equal(match.verification_status, 'questions_ready');
  assert.equal(match.recovery_status, 'none');
  assert.ok(match.verification_challenge.questions.length === 2, 'Expected 2 private verification questions');
  assert.equal(match.verification_challenge.answers_key_json, undefined, 'Answer keys must NEVER be exposed');

  console.log('6. Testing notification creation...');
  const notifRes = await fetch(`${baseUrl}/notifications`);
  const { notifications } = await notifRes.json();
  assert.ok(notifications.length >= 2, 'Expected match_found and verification_ready notifications');

  console.log('7. Testing ownership verification (wrong answer rejected, right answer accepted)...');
  const badVerifyRes = await fetch(`${baseUrl}/matches/${match.id}/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ answers: { Q1: 'pink floral sticker', Q2: 'engraved initials' } })
  });
  const badVerify = await badVerifyRes.json();
  assert.equal(badVerify.evaluation.passed, false);
  assert.equal(badVerify.match.verification_status, 'rejected');

  // Ensure handover is blocked while unverified
  const blockedHandover = await fetch(`${baseUrl}/matches/${match.id}/recovery`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'plan_handover', handover_location: 'Desk', handover_time: '2pm' })
  });
  assert.equal(blockedHandover.status, 400, 'Handover must be blocked before verification passes');

  const goodVerifyRes = await fetch(`${baseUrl}/matches/${match.id}/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ answers: { Q1: 'small scratch near usb-c port', Q2: 'blue dot sticker inside lid' } })
  });
  const goodVerify = await goodVerifyRes.json();
  assert.equal(goodVerify.evaluation.passed, true);
  assert.equal(goodVerify.match.verification_status, 'verified');

  console.log('8. Testing Recovery Agent handover & dual-party confirmation...');
  const handoverRes = await fetch(`${baseUrl}/matches/${match.id}/recovery`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'plan_handover',
      handover_location: 'Campus Library Security Desk',
      handover_time: 'Today 4:00 PM'
    })
  });
  const handoverData = await handoverRes.json();
  assert.equal(handoverData.match.recovery_status, 'handover_planned');

  const ownerConfirmRes = await fetch(`${baseUrl}/matches/${match.id}/recovery`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'confirm_recovery', party: 'owner' })
  });
  const ownerConfirm = await ownerConfirmRes.json();
  assert.equal(ownerConfirm.result.fully_recovered, false, 'Single party confirmation must not close recovery');

  const finderConfirmRes = await fetch(`${baseUrl}/matches/${match.id}/recovery`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'confirm_recovery', party: 'finder' })
  });
  const finderConfirm = await finderConfirmRes.json();
  assert.equal(finderConfirm.result.fully_recovered, true);
  assert.equal(finderConfirm.match.recovery_status, 'recovered');

  console.log('9. Verifying investigation logs...');
  const invRes = await fetch(`${baseUrl}/investigations`);
  const { investigations } = await invRes.json();
  assert.equal(investigations.length, 3);
  assert.equal(investigations[0].agent_runs.length, 5);

  console.log('\nALL END-TO-END TESTS PASSED!');
} finally {
  server.close();
  db.close();
  if (fs.existsSync(tmpDb)) fs.unlinkSync(tmpDb);
}
