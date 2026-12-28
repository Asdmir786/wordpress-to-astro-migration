import { readFile } from 'node:fs/promises';
import { defaultContent, isSiteContent } from '../src/editor/content';
import { database } from '../src/server/database';
import fixture from './migrate-fixture.json';

if (fixture.version !== 1 || !isSiteContent(defaultContent)) {
  throw new Error('Check the content model and export version before importing.');
}

const db = database();
const schema = await readFile(new URL('./migrate-schema.sql', import.meta.url), 'utf8');
try {
  const result = await db.begin(async (sql) => {
    await sql`SELECT pg_advisory_xact_lock(hashtext('sablefern migration'))`;
    await sql.unsafe(schema);
    await sql`
      CREATE TEMPORARY TABLE wp_import ON COMMIT DROP AS
        SELECT * FROM jsonb_to_recordset(${sql.json(fixture.reservations)}) AS b(
          id integer, reference text, state text, "savedAt" timestamptz, event text,
          date date, "guestCount" smallint, "guestName" text, "guestEmail" text,
          "guestPhone" text, notification text, receipt jsonb
        )
    `;
    await sql`
      INSERT INTO reservations
        (reference, owner, request_key, source_id, featured, state, saved_at, event, visit_date,
         guest_count, guest_name, guest_email, guest_phone)
      SELECT reference, 'import', 'wp-' || id, id,
             row_number() OVER (PARTITION BY state ORDER BY "savedAt" DESC, id DESC) = 1,
             state, "savedAt", event, date, "guestCount", "guestName", "guestEmail", "guestPhone"
      FROM wp_import ON CONFLICT (reference) DO NOTHING
    `;
    await sql`
      INSERT INTO reservation_mail (reference, status, error, captured_at, subject, message_id)
      SELECT reference, notification,
             CASE WHEN notification = 'failed' THEN 'The original mail server could not be reached.' ELSE '' END,
             (receipt->>'capturedAt')::timestamptz, receipt->>'subject', receipt->>'messageId'
      FROM wp_import ON CONFLICT (reference) DO NOTHING
    `;
    const [totals] = await sql`
      SELECT count(*)::int AS reservations,
             count(*) FILTER (WHERE status = 'captured')::int AS captured,
             count(*) FILTER (WHERE status = 'failed')::int AS failed
      FROM wp_import w JOIN reservations r USING (reference) JOIN reservation_mail m USING (reference)
      WHERE (r.source_id,r.owner,r.state,r.saved_at,r.event,r.visit_date,r.guest_count,r.guest_name,
             r.guest_email,r.guest_phone,m.status,m.captured_at,m.subject,m.message_id) IS NOT DISTINCT FROM
            (w.id,'import',w.state,w."savedAt",w.event,w.date,w."guestCount",w."guestName",
             w."guestEmail",w."guestPhone",w.notification,(w.receipt->>'capturedAt')::timestamptz,
             w.receipt->>'subject',w.receipt->>'messageId')
    `;
    if (totals.reservations !== fixture.reservations.length) {
      throw new Error('Reservation or receipt data differs from the versioned export. Import rolled back.');
    }
    await sql`
      INSERT INTO site_revisions (owner, version, content, status)
      VALUES ('shared', 1, ${JSON.stringify(defaultContent)}::text::jsonb, 'published')
      ON CONFLICT (owner, version) DO NOTHING
    `;
    await sql`
      INSERT INTO site_workspaces (owner, version, draft, published_version)
      SELECT owner, version, content, version FROM site_revisions WHERE owner='shared' AND version=1
      ON CONFLICT (owner) DO NOTHING
    `;
    return { sourceSha256: fixture.sourceSha256, pagesInSource: fixture.pageSlugs.length, ...totals };
  });
  console.log(JSON.stringify(result));
} finally {
  await db.end();
}
