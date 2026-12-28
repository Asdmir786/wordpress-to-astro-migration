import type { Draft } from '../../../server/editor';
import { fields, json, route } from '../../../server/http';
import { invoke } from '../../../server/relay';
import { readSession, requireStaff } from '../../../server/session';

export const prerender = false;
export const POST = route(async ({ cookies, request }) => {
  const session = requireStaff(readSession(cookies));
  const { version, restore } = await fields(request);
  const operation = restore === true ? '/editor/restore' : '/editor/publish';
  return json(await invoke<Draft>(operation, { session, version }));
});
