import { strict as assert } from 'node:assert';
import { randomBytes, randomUUID } from 'node:crypto';
import { database } from '../src/server/database';
import { getDraft, getPublished, type Draft } from '../src/server/editor';
import { RequestError } from '../src/server/http';
import { deliver } from '../src/server/mail';
import { invoke } from '../src/server/relay';
import { workspace, findReservation } from '../src/server/reservations';
import { requestBucket, type Session } from '../src/server/session';

const session: Session = { role: 'demo', scope: randomBytes(16).toString('hex') };
const other: Session = { role: 'demo', scope: randomBytes(16).toString('hex') };
const key = randomUUID();
const bucket = requestBucket(session.scope, 'reservations');
const input = {
  date: new Date(Date.now() + 28 * 86400000).toISOString().slice(0,10),
  event: 'retreat', guestCount: 24, guestName: 'Nora Vale',
  guestEmail: 'nora.vale@example.test', guestPhone: '+1 202 555 0134',
};
const create = (payload = input) =>
  invoke<{reference: string; notification: string}>('/reservations/create', { session, input: payload, key, bucket });
const errorStatus = (status: number) => (error: unknown) => error instanceof RequestError && error.status === status;

try {
  const credentials = { bucket: requestBucket(session.scope, 'credentials'), demo: false };
  for (let attempt = 1; attempt <= 12; attempt++) await invoke('/session/limit', credentials);
  await assert.rejects(invoke('/session/limit', credentials), errorStatus(429));
  await assert.rejects(create({ ...input, date: '2026-02-31' }), errorStatus(422));
  await assert.rejects(create({ ...input, guestEmail: 'nora@outlook.com' }), errorStatus(422));
  const [a, b] = await Promise.all([create(), create()]);
  assert.equal(a.reference, b.reference);
  await assert.rejects(create({ ...input, guestCount: 48 }), errorStatus(409));
  const record = await findReservation(session, a.reference);
  assert.ok(record);
  assert.equal(record.notification, 'captured');
  assert.equal(record.messageId, '<' + record.reference + '@sablefern.example>');
  assert.ok(record.subject?.includes(record.reference));
  assert.equal(await findReservation(other, a.reference), null);
  await assert.rejects(workspace({ ...session, role: 'guest' }), errorStatus(401));
  const desk = await workspace(session);
  assert.equal(desk.recent.filter(row => row.reference === a.reference).length, 1);
  assert.equal(desk.counts.saved, 4);

  const original = await getDraft(session);
  const content = structuredClone(original.content);
  content.sections[0].title = 'A quiet morning at the house.';
  const edit = { session, content, version: original.version };
  const saved = await invoke<Draft>('/editor/save', edit);
  assert.equal(saved.status, 'draft');
  await assert.rejects(invoke('/editor/save', edit), errorStatus(409));
  const published = await invoke<Draft>('/editor/publish', { session, version: saved.version });
  assert.equal(published.status, 'published');
  assert.equal(published.canRestore, true);
  assert.deepEqual(await getPublished(session), content);
  assert.deepEqual(await getPublished(other), original.content);
  const restored = await invoke<Draft>('/editor/restore', { session, version: saved.version });
  assert.deepEqual(restored.content, original.content);
  assert.equal(restored.status, 'draft');

  // Simulate a private listener outage only in this test process, then retry the same durable job.
  if (!process.env.RELAY_URL) {
    const sql = database();
    const realInbox = process.env.MAILPIT_URL;
    if (!realInbox) throw new Error('Configure the test inbox before running the recovery test.');
    const request = { session, bucket, input, key: randomUUID() };
    let queued;
    try {
      process.env.MAILPIT_URL = 'http://127.0.0.1:1';
      queued = await invoke<{reference: string; notification: string}>('/reservations/create', request);
    } finally {
      process.env.MAILPIT_URL = realInbox;
    }
    assert.equal(queued.notification, 'queued');
    await sql`UPDATE reservation_mail SET next_attempt=now() WHERE reference=${queued.reference} AND status='queued'`;
    await deliver(queued.reference);
    const recovered = await findReservation(session, queued.reference);
    assert.equal(recovered?.notification, 'captured');
    console.log(JSON.stringify({ recoveredReference: queued.reference, initial: 'queued', recovered: 'captured' }));
  }
  console.log(JSON.stringify({ reference: record.reference, notification: record.notification,
    messageId: record.messageId, capturedAt: record.capturedAt, originalStatus: original.status,
    status: published.status, restored: restored.status, retriedOnce: true, isolated: true }));
} finally {
  if (!process.env.RELAY_URL) await database().end();
}
