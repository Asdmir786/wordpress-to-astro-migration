import assert from 'node:assert/strict';
import type { Draft } from '../src/server/editor';

const origin = process.env.PUBLIC_SITE_ORIGIN;
const username = process.env.REVIEWER_USERNAME;
const password = process.env.REVIEWER_PASSWORD;
const mode = process.argv[2];
const title = 'Plan your Sablefern visit';

if (!origin || !username || !password || !['queue', 'restore', 'verify'].includes(mode)) {
  throw new Error('Set the staging origin and reviewer credentials and choose queue, restore, or verify.');
}

const session = await fetch(`${origin}/api/session`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin },
  body: JSON.stringify({ username, password }),
});
assert.equal(session.status, 200, 'Reviewer sign-in failed.');
const cookie = session.headers.getSetCookie()[0]?.split(';')[0];
assert.ok(cookie, 'Reviewer session did not return a cookie.');

async function editor(path: 'draft' | 'publish', method: string, value?: object) {
  const result = await fetch(`${origin}/api/editor/${path}`, {
    method,
    headers: { 'content-type': 'application/json', origin: origin!, cookie: cookie! },
    body: value ? JSON.stringify(value) : undefined,
  });
  assert.equal(result.status, 200, `Editor ${method} ${path} failed.`);
  return await result.json() as Draft;
}

async function publicTitle() {
  const result = await fetch(`${origin}/plan-your-visit/`, { headers: { 'cache-control': 'no-cache' } });
  assert.ok(result.ok, 'Public visit page did not load.');
  const html = await result.text();
  return html.match(/<h1[^>]*>(.*?)<\/h1>/s)?.[1]?.trim();
}

const current = await editor('draft', 'GET');
if (mode === 'verify') {
  assert.equal(current.status, 'published');
  assert.equal(await publicTitle(), current.content.pages['plan-your-visit'].title);
  console.log(JSON.stringify({ publishedRevision: current.publishedVersion, publicTitle: await publicTitle() }));
} else {
  const served = await publicTitle();
  assert.equal(current.status, 'published', 'Start this review from a clean, published staging revision.');
  assert.equal(served, current.content.pages['plan-your-visit'].title);
  let updated: Draft;
  if (mode === 'queue') {
    assert.notEqual(served, title, 'This test title is already live.');
    current.content.pages['plan-your-visit'].title = title;
    updated = await editor('draft', 'PUT', { version: current.version, content: current.content });
  } else {
    assert.equal(served, title, 'Only restore the revision created by this verification.');
    updated = await editor('publish', 'POST', { version: current.version, restore: true });
  }
  const queued = await editor('publish', 'POST', { version: updated.version });
  assert.equal(queued.status, 'publishing');
  assert.equal(await publicTitle(), served, 'A pending edit leaked before promotion.');
  console.log(JSON.stringify({ pendingRevision: queued.version, currentPublicTitle: served }));
}
