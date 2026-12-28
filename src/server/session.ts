import type { AstroCookies } from 'astro';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { RequestError } from './http';

export type Session = { role: 'guest' | 'demo' | 'reviewer'; scope: string };
const lifetime = 8 * 60 * 60;
const cookie = 'sablefern_migration';

function stamp(value: string) {
  const key = process.env.SABLEFERN_SESSION_KEY;
  if (!key || key.length < 32) throw new Error('Set SABLEFERN_SESSION_KEY to at least 32 random characters.');
  return createHmac('sha256', key).update(value).digest('base64url');
}

export function requestBucket(address: string, purpose: 'credentials' | 'demo' | 'reservations') {
  const window = Math.floor(Date.now() / 600000);
  return stamp([purpose, address, window].join('|'));
}

function equal(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function readSession(cookies: AstroCookies): Session | null {
  const token = cookies.get(cookie)?.value;
  if (!token || token.length > 200) return null;
  const [role, scope, expires, signature, extra] = token.split('.');
  if (extra !== undefined || !signature || !/^[a-f0-9]{32}$/.test(scope) ||
      (role !== 'guest' && role !== 'demo' && role !== 'reviewer') ||
      !Number.isSafeInteger(Number(expires)) || Number(expires) <= Date.now()) return null;
  if (!equal(stamp([role, scope, expires].join('.')), signature)) return null;
  return { role, scope };
}

export function requireStaff(session: Session | null): Session {
  if (!session || session.role === 'guest') throw new RequestError(401, 'Sign in to the reservations desk.');
  return session;
}

export function setSession(cookies: AstroCookies, session: Session, url: URL) {
  const payload = [session.role, session.scope, Date.now() + lifetime * 1000].join('.');
  cookies.set(cookie, payload + '.' + stamp(payload), {
    path: '/', httpOnly: true, secure: url.protocol === 'https:', sameSite: 'lax', maxAge: lifetime,
  });
}

export function clearSession(cookies: AstroCookies) {
  cookies.delete(cookie, { path: '/' });
}

export function signIn(data: Record<string, unknown>, existing: Session | null): Session | null {
  const { username, password } = data;
  if (data.mode === 'demo' || data.role === 'demo' || (username === 'demo' && password === 'sablefern')) {
    const scope = existing && existing.role !== 'reviewer' ? existing.scope : randomBytes(16).toString('hex');
    return { role: 'demo', scope };
  }
  const { REVIEWER_USERNAME: user, REVIEWER_PASSWORD: pass } = process.env;
  if (!user || !pass || typeof username !== 'string' || typeof password !== 'string') return null;
  const expected = stamp(JSON.stringify([user, pass]));
  if (!equal(expected, stamp(JSON.stringify([username, password])))) return null;
  return { role: 'reviewer', scope: randomBytes(16).toString('hex') };
}

// Before the first response sets a cookie a retried request must arrive in the same workspace.
export function guestSession(key: string): Session {
  const scope = Buffer.from(stamp('guest.' + key), 'base64url').toString('hex').slice(0, 32);
  return { role: 'guest', scope };
}

export function staffDestination(next: unknown): string {
  return typeof next === 'string' && /^\/staff(?:\/editor)?\/?(?:\?[^#\\\r\n]*)?$/.test(next) ? next : '/staff/';
}
