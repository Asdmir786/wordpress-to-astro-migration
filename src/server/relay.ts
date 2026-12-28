import { RequestError } from './http';

export async function invoke<T>(operation: string, payload: Record<string, unknown> = {}): Promise<T> {
  const url = process.env.RELAY_URL;
  if (!url) {
    const { dispatch } = await import('./operations');
    return await dispatch(operation, payload) as T;
  }

  const token = process.env.RELAY_TOKEN;
  if (!token || token.length < 32) throw new Error('Missing data relay credentials.');
  const origin = new URL(url);
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname);
  if ((origin.protocol !== 'https:' && !(local && origin.protocol === 'http:')) ||
      origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) {
    throw new Error('Configure a trusted HTTPS relay origin.');
  }
  const result = await fetch(origin.origin + operation, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    redirect: 'error',
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
    cache: 'no-store',
  });
  if (result.ok) return await result.json() as T;
  if (result.status >= 500) throw new Error('The data relay is unavailable.');
  const error = await result.json();
  throw new RequestError(result.status, error.message, error.data?.field);
}
