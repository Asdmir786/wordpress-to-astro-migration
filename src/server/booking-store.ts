import { randomBytes } from 'node:crypto';
import { database } from './database';
import { RequestError } from './http';
import { deliver } from './mail';
import type { Reservation } from './reservations';
import { requireStaff, type Session } from './session';

const events = { retreat: 'Team retreat', celebration: 'Private celebration', workshop: 'Workshop' };

function validationError(field: string, message: string): never {
  throw new RequestError(422, message, field);
}

function validate(input: Record<string, unknown>) {
  const { date, event } = input;
  const count = typeof input.guestCount === 'string' ? Number(input.guestCount) : input.guestCount;
  const guestName = typeof input.guestName === 'string' ? input.guestName.trim() : '';
  const guestEmail = typeof input.guestEmail === 'string' ? input.guestEmail.trim().toLowerCase() : '';
  const guestPhone = typeof input.guestPhone === 'string' ? input.guestPhone.trim() : '';
  if (typeof event !== 'string' || !Object.hasOwn(events, event)) validationError('event', 'Choose a gathering.');
  if (typeof count !== 'number' || ![12, 24, 48].includes(count)) validationError('guestCount', 'Choose a group size.');
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date ||
      date <= new Date().toISOString().slice(0, 10)) {
    validationError('date', 'Choose a valid date from tomorrow onward (UTC).');
  }
  if (!/^[^\p{Cc}<>]{2,90}$/u.test(guestName) || !/\p{L}/u.test(guestName)) {
    validationError('guestName', 'Enter a name for the reservation.');
  }
  if (guestEmail.length > 120 || !/^[a-z0-9._%+-]+@(?:[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:test|example)|example\.(?:com|org|net))$/.test(guestEmail)) {
    validationError('guestEmail', 'Enter an email address ending in .test.');
  }
  if (!/^\+?[0-9(][0-9(). -]{6,23}$/.test(guestPhone) || !/^\d{7,15}$/.test(guestPhone.replace(/\D/g, ''))) {
    validationError('guestPhone', 'Enter a phone number with 7 to 15 digits.');
  }
  return { date, event, count, guestName, guestEmail, guestPhone };
}

function ownerOf(session: Session) {
  return session.role === 'reviewer' ? 'shared' : session.scope;
}

export async function readReservations(session: Session, reference?: string): Promise<Reservation[]> {
  const owner = ownerOf(requireStaff(session));
  const sql = database();
  const records = await sql<Reservation[]>`
    SELECT r.reference,r.state,m.status AS notification,r.saved_at AS "savedAt",m.captured_at AS "capturedAt",
           r.event,r.visit_date::text AS date,r.guest_count AS "guestCount",r.guest_name AS "guestName",
           r.guest_email AS "guestEmail",r.guest_phone AS "guestPhone",m.error,'' AS "transportError",
           m.subject,m.message_id AS "messageId"
    FROM reservations r JOIN reservation_mail m USING (reference)
    WHERE (r.owner=${owner} OR (r.owner='import' AND (${owner === 'shared'} OR r.featured)))
    ${reference === undefined ? sql`` : sql`AND r.reference=${reference}`}
    ORDER BY r.saved_at DESC,r.reference
    LIMIT 200
  `;
  return records.map(row => ({
    ...row,
    savedAt: new Date(row.savedAt).toISOString(),
    capturedAt: row.capturedAt && new Date(row.capturedAt).toISOString(),
    event: events[row.event as keyof typeof events],
  }));
}

export async function saveReservation(session: Session, input: Record<string, unknown>, key: string) {
  const owner = ownerOf(session);
  const data = validate(input);
  const sql = database();
  const reference = await sql.begin(async (tx) => {
    // Serialize retries and the per-workspace cap even when two tabs submit concurrently.
    await tx`SELECT pg_advisory_xact_lock(hashtext(${owner}))`;
    const [existing] = await tx`
      SELECT reference, (event=${data.event} AND guest_count=${data.count}
        AND visit_date=${data.date} AND guest_name=${data.guestName}
        AND guest_phone=${data.guestPhone} AND guest_email=${data.guestEmail}) AS matches
      FROM reservations WHERE owner=${owner} AND request_key=${key}
    `;
    if (existing) {
      if (!existing.matches) throw new RequestError(409, 'Use a fresh request key after changing the reservation.');
      return existing.reference as string;
    }
    if (owner !== 'shared') {
      const [totals] = await tx`SELECT count(*)::int AS total FROM reservations WHERE owner=${owner}`;
      if (totals.total >= 12) throw new RequestError(429, 'This session already contains 12 requests.');
    }
    const id = 'SF-' + randomBytes(6).toString('hex').toUpperCase();
    await tx`
      INSERT INTO reservations (reference,owner,request_key,state,event,visit_date,
        guest_count,guest_name,guest_email,guest_phone)
      VALUES (${id},${owner},${key},'after',${data.event},${data.date},
        ${data.count},${data.guestName},${data.guestEmail},${data.guestPhone})
    `;
    await tx`INSERT INTO reservation_mail (reference,status) VALUES (${id},'queued')`;
    return id;
  });
  await deliver(reference);
  const [mail] = await sql`
    SELECT status AS notification,captured_at AS "capturedAt",message_id AS "messageId",subject
    FROM reservation_mail WHERE reference=${reference}
  `;
  return { saved: true, reference, ...mail };
}
