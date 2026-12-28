import { createTransport } from 'nodemailer';
import { database } from './database';

type MailpitMessage = {
  MessageID: string;
  Subject: string;
  Created: string;
  To: { Address: string }[];
};

const desk = 'desk@sablefern.example';
const subject = (reference: string) => 'Sablefern House reservation ' + reference;
const messageId = (reference: string) => reference + '@sablefern.example';

async function receipt(reference: string) {
  const origin = process.env.MAILPIT_URL;
  if (!origin) throw new Error('Configure the test inbox first.');
  const url = new URL('/api/v1/search', origin);
  url.searchParams.set('query', 'subject:' + reference);
  const result = await fetch(url, { signal: AbortSignal.timeout(2500), redirect: 'error' });
  if (!result.ok) throw new Error('Test inbox search failed.');
  const data: { messages: MailpitMessage[] } = await result.json();
  return data.messages.find(item =>
    item.Subject === subject(reference) &&
    item.MessageID?.replace(/[<>]/g, '') === messageId(reference) &&
    item.To.some(recipient => recipient.Address === desk)
  );
}

async function send(reference: string) {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT);
  if (!host || !port) throw new Error('Configure the test SMTP listener first.');
  const transport = createTransport({
    host, port, secure: false, ignoreTLS: true,
    connectionTimeout: 2500, greetingTimeout: 2500, socketTimeout: 3500,
  });
  await transport.sendMail({
    from: 'Sablefern House <reservations@sablefern.example>',
    to: desk,
    subject: subject(reference),
    messageId: '<' + messageId(reference) + '>',
    text: 'Reservation ' + reference + ' is saved. Open the staff desk for the guest details.',
  });
}

export async function deliver(reference: string) {
  const sql = database();
  // Lease only due work. Network calls happen outside the reservation transaction.
  const [job] = await sql`
    UPDATE reservation_mail SET attempts=attempts+1, next_attempt=now()+interval '30 seconds'
    WHERE reference=${reference} AND status='queued' AND next_attempt<=now() RETURNING attempts
  `;
  if (!job) return;
  try {
    // An SMTP response can be lost after capture. Check the deterministic ID before resending.
    let message = await receipt(reference);
    if (!message) {
      await send(reference);
      message = await receipt(reference);
    }
    if (!message) throw new Error('Awaiting capture.');
    await sql`
      UPDATE reservation_mail SET status='captured', error='', captured_at=${message.Created},
        subject=${message.Subject}, message_id=${'<' + messageId(reference) + '>'}
      WHERE reference=${reference} AND status='queued' AND attempts=${job.attempts}
    `;
  } catch {
    await sql`
      UPDATE reservation_mail SET status=CASE WHEN attempts>=3 THEN 'failed' ELSE 'queued' END,
          error='The staff inbox could not confirm delivery.', next_attempt=now()+interval '10 seconds'
      WHERE reference=${reference} AND status='queued' AND attempts=${job.attempts}
    `;
  }
}

export async function drainQueue() {
  const sql = database();
  const jobs = await sql`
    SELECT reference FROM reservation_mail WHERE status='queued' AND next_attempt<=now()
      ORDER BY next_attempt LIMIT 8
  `;
  await Promise.all(jobs.map(job => deliver(job.reference)));
}
