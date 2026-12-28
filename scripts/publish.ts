import { mkdir, open, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout } from 'node:timers/promises';

const runtime = resolve('.runtime');
const lock = resolve(runtime, 'publish.lock');

function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name} before publishing.`);
  return value;
}

function secureOrigin(value: string) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.origin !== value) {
    throw new Error('A plain HTTPS origin is required.');
  }
  return url.origin;
}

async function relay<T>(path: string, body: object = {}) {
  const url = new URL(path, secureOrigin(required('RELAY_URL')));
  const response = await fetch(url, {
    method: 'POST',
    headers: { authorization: `Bearer ${required('RELAY_TOKEN')}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Relay ${path} returned ${response.status}.`);
  return await response.json() as T;
}

async function vercel(args: string[]) {
  const token = required('SABLEFERN_VERCEL_TOKEN');
  const child = Bun.spawn(['node', required('VERCEL_CLI_ENTRY'), '--token', token, ...args], {
    env: process.env,
    stdout: 'pipe',
    stderr: 'pipe',
  });
  const [out, error, exit] = await Promise.all([
    new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited,
  ]);
  if (exit !== 0) throw new Error(`Vercel ${args[0]} failed. ${error.replaceAll(token, '[redacted]').trim()}`);
  return out.trim();
}

async function publicRevision(origin: string) {
  try {
    const headers = new Headers({ 'cache-control': 'no-cache' });
    if (process.env.VERCEL_AUTOMATION_BYPASS) {
      headers.set('x-vercel-protection-bypass', process.env.VERCEL_AUTOMATION_BYPASS);
    }
    const response = await fetch(`${origin}/site-revision.json`, {
      headers, redirect: 'error', signal: AbortSignal.timeout(8_000),
    });
    if (response.ok) return (await response.json() as { revision: number }).revision;
  } catch {
    return undefined;
  }
}

async function assertRevision(origin: string, revision: number) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    if (await publicRevision(origin) === revision) return;
    await setTimeout(1_500);
  }
  throw new Error(`Revision ${revision} could not be confirmed at ${origin}.`);
}

async function verifyCandidate(origin: string, revision: number) {
  const command = ['curl', `${origin}/site-revision.json`];
  if (process.env.VERCEL_AUTOMATION_BYPASS) command.push('--protection-bypass', process.env.VERCEL_AUTOMATION_BYPASS);
  const data = JSON.parse(await vercel(command)) as { revision: number };
  if (data.revision !== revision) throw new Error('Candidate deployment returned a different content revision.');
}

async function publishPending() {
  const origin = secureOrigin(required('PUBLIC_SITE_ORIGIN'));
  const { revision } = await relay<{ revision: number | null }>('/publish/pending');
  if (revision === null) {
    console.log('No shared revision is queued.');
    return;
  }
  if (!Number.isSafeInteger(revision) || revision < 1) throw new Error('Unexpected pending revision.');

  let promotionStarted = (await publicRevision(origin)) === revision;
  try {
    if (!promotionStarted) {
      const candidate = await relay<{ revision: number; content: unknown }>('/publish/revision', { revision });
      if (candidate.revision !== revision || !candidate.content) throw new Error('Requested revision differs from the returned revision.');
      const deploymentResult = JSON.parse(await vercel([
        'deploy', '--prod', '--skip-domain', '--yes', '--json',
        '--build-env', `SABLEFERN_REVISION=${revision}`, '--build-env', `SITE_REVISION_ID=${revision}`,
        '--verify-path', '/', '--verify-path', '/reservations/', '--verify-path', '/login/',
      ])) as { deployment?: { url?: string } };
      const deployment = secureOrigin(deploymentResult.deployment?.url ?? '');
      if (!new URL(deployment).hostname.endsWith('.vercel.app')) throw new Error('Unexpected Vercel deployment hostname.');
      await verifyCandidate(deployment, revision);
      promotionStarted = true;
      await vercel(['promote', deployment, '--yes']);
    }

    await assertRevision(origin, revision);
    await relay('/publish/complete', { revision, ok: true });
    console.log(`Published revision ${revision} to ${origin}.`);
  } catch (error) {
    if (!promotionStarted) {
      await relay('/publish/complete', { revision, ok: false, reason: 'The candidate deployment did not pass verification.' });
    }
    throw error;
  }
}

await mkdir(runtime, { recursive: true });
const ownership = await open(lock, 'wx');
try {
  await publishPending();
} finally {
  await ownership.close();
  await unlink(lock);
}
