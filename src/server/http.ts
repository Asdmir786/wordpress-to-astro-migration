import type { APIContext, APIRoute } from 'astro';

export class RequestError extends Error {
  constructor(readonly status: number, message: string, readonly field?: string) {
    super(message);
  }
}

export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: {
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  } });
}

export function respondError(error: unknown) {
  if (error instanceof RequestError) {
    return json({ message: error.message, data: { field: error.field } }, error.status);
  }
  console.error('Venue service failed', error instanceof Error ? error.name : 'unknown error');
  return json({ message: 'The venue service is temporarily unavailable. Please try again.' }, 503);
}

export function route(handler: (context: APIContext) => Promise<Response>): APIRoute {
  return async (context) => {
    try {
      const { request, url } = context;
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        const origin = request.headers.get('origin');
        if ((origin && origin !== url.origin) || request.headers.get('sec-fetch-site') === 'cross-site') {
          throw new RequestError(403, 'Open the form from this website.');
        }
        if (!origin && !request.headers.get('content-type')?.startsWith('application/json')) {
          throw new RequestError(403, 'Submit the form from this website.');
        }
      }
      return await handler(context);
    } catch (error) {
      return respondError(error);
    }
  };
}

export async function fields(request: Request, limit = 8192): Promise<Record<string, unknown>> {
  if (Number(request.headers.get('content-length')) > limit) {
    throw new RequestError(413, 'The request is too large.');
  }
  const mime = request.headers.get('content-type')?.split(';')[0].trim();
  if (mime !== 'application/json' && mime !== 'application/x-www-form-urlencoded') {
    throw new RequestError(415, 'Submit a form or a JSON object.');
  }
  const reader = request.body?.getReader();
  const chunks = [];
  let size = 0;
  if (reader) {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new RequestError(413, 'The request is too large.');
      }
      chunks.push(value);
    }
  }
  const raw = Buffer.concat(chunks).toString();
  if (mime === 'application/x-www-form-urlencoded') return Object.fromEntries(new URLSearchParams(raw));
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
  } catch {
    throw new RequestError(400, 'The request contains invalid JSON.');
  }
  throw new RequestError(400, 'Submit a JSON object.');
}
