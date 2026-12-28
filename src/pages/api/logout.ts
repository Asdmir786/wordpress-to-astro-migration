import { json, route } from '../../server/http';
import { clearSession } from '../../server/session';

export const prerender = false;
export const POST = route(async ({ cookies, redirect, request }) => {
  clearSession(cookies);
  return request.headers.get('content-type')?.includes('application/json')
    ? json({ ok: true }) : redirect('/login/', 303);
});
export const DELETE = POST;
