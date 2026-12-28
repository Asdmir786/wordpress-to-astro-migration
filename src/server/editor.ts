import { readFile } from 'node:fs/promises';
import { defaultContent, isSiteContent, type SiteContent } from '../editor/content';
import { invoke } from './relay';
import { requireStaff, type Session } from './session';

export type Draft = {
  content: SiteContent;
  version: number;
  publishedVersion: number;
  role: 'demo' | 'reviewer';
  status: 'draft' | 'published' | 'publishing' | 'failed';
  canRestore: boolean;
  message?: string;
};

export function getDraft(session: Session, published = false) {
  return invoke<Draft>('/editor/read', { session: requireStaff(session), published });
}

export async function getPublished(session?: Session | null): Promise<SiteContent> {
  if (session?.role === 'demo') return (await getDraft(session, true)).content;
  const file = process.env.SITE_REVISION_FILE;
  if (file) {
    const snapshot = JSON.parse(await readFile(file, 'utf8'));
    const content = snapshot.content ?? snapshot;
    if (!isSiteContent(content)) throw new Error('The site revision file is invalid.');
    return content;
  }
  if (!process.env.RELAY_URL && !process.env.DATABASE_URL) return defaultContent;
  const revision = Number(process.env.SABLEFERN_REVISION);
  const operation = revision ? '/publish/revision' : '/publish/current';
  const data = await invoke<{ content: SiteContent }>(operation, revision ? { revision } : {});
  if (!isSiteContent(data.content)) throw new Error('The published site revision is invalid.');
  return data.content;
}
