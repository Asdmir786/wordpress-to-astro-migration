import { readReservations, saveReservation } from './booking-store';
import { database } from './database';
import { RequestError } from './http';
import { editSite, publication } from './revisions';
import type { Session } from './session';

async function limit(bucket: unknown, maximum: number) {
  if (typeof bucket !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(bucket)) {
    throw new RequestError(400, 'Missing request context.');
  }
  const sql = database();
  const [allowed] = await sql`
    INSERT INTO venue_request_limits (bucket,hits,expires_at) VALUES (${bucket},1,now()+interval '10 minutes')
    ON CONFLICT (bucket) DO UPDATE SET hits=venue_request_limits.hits+1
    WHERE venue_request_limits.hits<${maximum}
    RETURNING hits
  `;
  if (!allowed) throw new RequestError(429, 'Too many requests. Please try again in a few minutes.');
}

export async function dispatch(operation: string, data: Record<string, unknown>) {
  if (operation.startsWith('/publish/')) return publication(operation, data);
  if (operation === '/session/limit') {
    await limit(data.bucket, data.demo === true ? 60 : 12);
    return { ok: true };
  }
  const session = data.session as Session | undefined;
  if (!session || !['reviewer', 'demo', 'guest'].includes(session.role) ||
      !/^[a-f0-9]{32}$/.test(session.scope)) throw new RequestError(401, 'A session is required.');
  switch (operation) {
    case '/reservations/create':
      if (session.role !== 'reviewer') await limit(data.bucket, 60);
      if (!data.input || typeof data.input !== 'object' || typeof data.key !== 'string') {
        throw new RequestError(400, 'Supply the reservation details.');
      }
      return saveReservation(session, data.input as Record<string, unknown>, data.key);
    case '/reservations/read':
      if (typeof data.reference !== 'string' || !/^(SF|AH)-[A-F0-9]{12}$/.test(data.reference)) return null;
      return (await readReservations(session, data.reference))[0] ?? null;
    case '/reservations/list':
      return readReservations(session);
    case '/editor/read':
    case '/editor/save':
    case '/editor/restore':
    case '/editor/publish':
      return editSite(operation, session, data);
    default:
      throw new RequestError(404, 'Unknown venue operation.');
  }
}
