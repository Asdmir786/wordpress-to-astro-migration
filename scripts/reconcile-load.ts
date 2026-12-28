import { setTimeout } from 'node:timers/promises';
import { database } from '../src/server/database';

const [label, expectedText] = process.argv.slice(2);
const expected = Number(expectedText);
if (!/^[a-z\d-]{1,24}$/.test(label ?? '') || !Number.isSafeInteger(expected) || expected < 1) {
  throw new Error('Pass a benchmark run label and the expected number of successful requests.');
}

const sql = database();
try {
  for (let attempt = 0; attempt < 15; attempt += 1) {
    const [result] = await sql<{ saved: number; unique_emails: number; captured: number; queued: number; failed: number }[]>`
      SELECT count(*)::int AS saved, count(DISTINCT r.guest_email)::int AS unique_emails,
        count(*) FILTER (WHERE m.status='captured')::int AS captured,
        count(*) FILTER (WHERE m.status='queued')::int AS queued,
        count(*) FILTER (WHERE m.status='failed')::int AS failed
      FROM reservations r JOIN reservation_mail m USING (reference)
      WHERE r.guest_name = ${`Benchmark ${label}`}
    `;
    if (result.saved === expected && result.unique_emails === expected && result.captured === expected) {
      console.log(JSON.stringify({ label, ...result }));
      break;
    }
    if (attempt === 14 || result.failed > 0 || result.saved > expected) {
      console.error(JSON.stringify({ label, expected, ...result }));
      process.exitCode = 1;
      break;
    }
    await setTimeout(2000);
  }
} finally {
  await sql.end();
}
