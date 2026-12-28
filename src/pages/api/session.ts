import { fields, json, route } from '../../server/http';
import { readSession, requestBucket, setSession, signIn, staffDestination } from '../../server/session';
import { invoke } from '../../server/relay';

export const prerender = false;

export const POST = route(async ({ cookies, request, redirect, url, clientAddress }) => {
  const data = await fields(request);
  const next = staffDestination(data.next);
  const demo = data.mode === 'demo' || data.role === 'demo' || data.username === 'demo';
  const purpose = demo ? 'demo' : 'credentials';
  await invoke('/session/limit', { bucket: requestBucket(clientAddress, purpose), demo });
  const session = signIn(data, readSession(cookies));
  const form = request.headers.get('content-type')?.includes('application/x-www-form-urlencoded');
  if (!session) {
    return form ? redirect('/login/?error=1&next=' + encodeURIComponent(next), 303)
      : json({ message: 'That username or password did not match.' }, 401);
  }
  setSession(cookies, session, url);
  return form ? redirect(next, 303) : json({ role: session.role, next });
});

export const GET = route(async ({ cookies }) => json({ role: readSession(cookies)?.role ?? 'guest' }));
