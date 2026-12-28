import { getDraft, type Draft } from '../../../server/editor';
import { fields, json, route } from '../../../server/http';
import { invoke } from '../../../server/relay';
import { readSession, requireStaff } from '../../../server/session';

export const prerender = false;

export const GET = route(async ({ cookies, url }) => {
  const session = requireStaff(readSession(cookies));
  return json(await getDraft(session, url.searchParams.get('published') === '1'));
});

export const PUT = route(async ({ cookies, request }) => {
  const session = requireStaff(readSession(cookies));
  const { content, version } = await fields(request, 65536);
  return json(await invoke<Draft>('/editor/save', { session, content, version }));
});
