import type { APIRoute } from 'astro';
import { invoke } from '../server/relay';

export const GET: APIRoute = async () => {
  const selected = process.env.SITE_REVISION_ID ?? process.env.SABLEFERN_REVISION;
  const hasStore = process.env.RELAY_URL || process.env.DATABASE_URL;
  const revision = selected === undefined && hasStore
    ? (await invoke<{ revision: number }>('/publish/current')).revision
    : Number(selected ?? 1);
  if (!Number.isSafeInteger(revision) || revision < 1) {
    throw new Error('SITE_REVISION_ID must be a positive integer.');
  }
  return Response.json({ revision });
};
