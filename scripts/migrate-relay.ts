import { timingSafeEqual } from 'node:crypto';
import { database } from '../src/server/database';
import { fields, json, respondError } from '../src/server/http';
import { drainQueue } from '../src/server/mail';
import { dispatch } from '../src/server/operations';

if (!process.env.RELAY_TOKEN || process.env.RELAY_TOKEN.length < 32) {
  throw new Error('Provide a random RELAY_TOKEN of at least 32 characters.');
}
const expected = Buffer.from('Bearer ' + process.env.RELAY_TOKEN);
const sql = database();
const server = Bun.serve({
  hostname: process.env.RELAY_HOST ?? '0.0.0.0',
  port: Number(process.env.PORT ?? 8080),
  maxRequestBodySize: 131072,
  async fetch(request) {
    const path = new URL(request.url).pathname;
    try {
      if (path === '/health' && request.method === 'GET') {
        const [row] = await sql`SELECT version FROM site_workspaces WHERE owner='shared'`;
        return json({ ok: Boolean(row) }, row ? 200 : 503);
      }
      const provided = Buffer.from(request.headers.get('authorization') ?? '');
      if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
        return json({ message: 'Access denied.' }, 401);
      }
      if (request.method !== 'POST') return json({ message: 'Use POST.' }, 405);
      return json(await dispatch(path, await fields(request, 131072)));
    } catch (error) {
      return respondError(error);
    }
  },
});

const tick = setInterval(() => {
  drainQueue().catch(() => console.error('Could not read the notification queue.'));
}, 5000);
const cleanup = setInterval(() => {
  sql`DELETE FROM venue_request_limits WHERE expires_at<now()`
    .catch(() => console.error('Could not expire request counters.'));
}, 600000);

async function stop() {
  clearInterval(tick);
  clearInterval(cleanup);
  await server.stop();
  await sql.end();
}
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
