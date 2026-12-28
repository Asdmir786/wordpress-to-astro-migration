import { randomUUID } from 'node:crypto';
import { fields, json, RequestError, route } from '../../server/http';
import { invoke } from '../../server/relay';
import { findReservation, workspace } from '../../server/reservations';
import { guestSession, readSession, requestBucket, requireStaff, setSession } from '../../server/session';

export const prerender = false;

export const GET = route(async ({ cookies, url }) => {
  const session = requireStaff(readSession(cookies));
  const reference = url.searchParams.get('reference');
  if (reference === null) return json(await workspace(session));
  const booking = await findReservation(session, reference);
  if (!booking) throw new RequestError(404, 'Reservation not found.');
  return json(booking);
});

export const POST = route(async ({ cookies, request, url, clientAddress }) => {
  const input = await fields(request);
  const key = request.headers.get('idempotency-key') ?? input.idempotencyKey ?? randomUUID();
  if (typeof key !== 'string' || !/^[A-Za-z0-9._-]{8,128}$/.test(key)) {
    throw new RequestError(400, 'Use a valid request key.');
  }
  const existing = readSession(cookies);
  const session = existing ?? guestSession(key);
  const bucket = requestBucket(clientAddress, 'reservations');
  const saved = await invoke('/reservations/create', { session, input, key, bucket });
  if (!existing) setSession(cookies, session, url);
  return json(saved, 201);
});
