import type { TransactionSql } from 'postgres';
import { isSiteContent, type SiteContent } from '../editor/content';
import type { Draft } from './editor';
import { database } from './database';
import { RequestError } from './http';
import { requireStaff, type Session } from './session';

type Workspace = {
  draft: SiteContent;
  version: number;
  published_version: number;
  status: 'pending' | 'published' | 'failed' | null;
  published: SiteContent;
  previous: SiteContent | null;
};

async function readWorkspace(sql: TransactionSql, owner: string): Promise<Workspace> {
  const [workspace] = await sql<Workspace[]>`
    SELECT w.draft,w.version,w.published_version,r.status,p.content AS published,
      (SELECT content FROM site_revisions WHERE owner=w.owner AND version<w.published_version
        AND status='published' ORDER BY version DESC LIMIT 1) AS previous
    FROM site_workspaces w
    JOIN site_revisions p ON p.owner=w.owner AND p.version=w.published_version
    LEFT JOIN site_revisions r ON r.owner=w.owner AND r.version=w.version
    WHERE w.owner=${owner}
  `;
  if (!workspace) throw new Error('Initialize the migration database first.');
  return workspace;
}

export async function editSite(operation: string, session: Session, input: Record<string, unknown>) {
  const owner = requireStaff(session).role === 'reviewer' ? 'shared' : session.scope;
  const shared = owner === 'shared';
  return database().begin(async (sql) => {
    if (!shared) {
      // Copy the current published page on first use. Drafts remain private to each browser.
      await sql`
        INSERT INTO site_revisions (owner,version,content,status)
        SELECT ${owner},1,content,'published' FROM site_revisions r
        JOIN site_workspaces w ON w.owner=r.owner AND w.published_version=r.version
        WHERE r.owner='shared'
        ON CONFLICT (owner,version) DO NOTHING
      `;
      await sql`
        INSERT INTO site_workspaces (owner,version,draft,published_version)
        SELECT owner,version,content,version FROM site_revisions WHERE owner=${owner} AND version=1
        ON CONFLICT (owner) DO NOTHING
      `;
    }
    if (operation !== '/editor/read') {
      await sql`SELECT owner FROM site_workspaces WHERE owner=${owner} FOR UPDATE`;
      const current = await readWorkspace(sql, owner);
      if (current.version !== input.version) {
        throw new RequestError(409, 'A newer draft is available. Reload before saving.');
      }
      if (current.status === 'pending') throw new RequestError(409, 'A revision is already publishing.');
      if (operation === '/editor/save' || operation === '/editor/restore') {
        const content = operation === '/editor/restore' ? current.previous : input.content;
        if (!isSiteContent(content)) throw new RequestError(422, 'Check the page content and appearance settings.');
        await sql`
          UPDATE site_workspaces SET draft=${JSON.stringify(content)}::text::jsonb,
            version=version+1,updated_at=now() WHERE owner=${owner}
        `;
      } else if (operation === '/editor/publish' && current.version !== current.published_version) {
        // A failed revision remains immutable. A retry gets its own build identifier.
        const version = current.status === 'failed' ? current.version + 1 : current.version;
        await sql`
          INSERT INTO site_revisions (owner,version,content,status)
          SELECT owner,${version},draft,${shared ? 'pending' : 'published'}
          FROM site_workspaces WHERE owner=${owner}
        `;
        await sql`
          UPDATE site_workspaces SET version=${version},
            published_version=${shared ? current.published_version : version},updated_at=now()
          WHERE owner=${owner}
        `;
      }
    }
    const row = await readWorkspace(sql, owner);
    const result: Draft = {
      content: input.published ? row.published : row.draft,
      version: row.version,
      publishedVersion: row.published_version,
      role: shared ? 'reviewer' : 'demo',
      canRestore: row.previous !== null,
      status: row.status === 'pending' ? 'publishing' : row.status ?? 'draft',
    };
    if (result.status === 'failed') result.message = 'Publishing failed. Your draft is saved and the previous site is still live.';
    return result;
  });
}

export async function publication(operation: string, input: Record<string, unknown>) {
  const sql = database();
  if (operation === '/publish/current') {
    const [record] = await sql`
      SELECT r.version AS revision,r.content FROM site_revisions r
      JOIN site_workspaces w ON w.owner=r.owner AND w.published_version=r.version
      WHERE r.owner='shared'
    `;
    if (!record) throw new Error('Initialize the migration database first.');
    return record;
  }
  if (operation === '/publish/pending') {
    const [pending] = await sql`
      SELECT version AS revision,content FROM site_revisions WHERE owner='shared' AND status='pending'
    `;
    return pending ?? { revision: null };
  }
  const revision = input.revision;
  if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 1) {
    throw new RequestError(422, 'Select a saved revision.');
  }
  if (operation === '/publish/revision') {
    const [record] = await sql`
      SELECT version AS revision,content FROM site_revisions WHERE owner='shared' AND version=${revision}
    `;
    if (!record) throw new RequestError(404, 'That revision was not found.');
    return record;
  }
  if (operation !== '/publish/complete' || typeof input.ok !== 'boolean') {
    throw new RequestError(400, 'Supply a publication result.');
  }
  const outcome = input.ok ? 'published' : 'failed';
  return sql.begin(async (tx) => {
    await tx`SELECT owner FROM site_workspaces WHERE owner='shared' FOR UPDATE`;
    const [row] = await tx`
      SELECT status FROM site_revisions WHERE owner='shared' AND version=${revision}
    `;
    if (row?.status === outcome) return { ok: true };
    if (row?.status !== 'pending') throw new RequestError(409, 'There is no matching pending revision.');
    await tx`UPDATE site_revisions SET status=${outcome} WHERE owner='shared' AND version=${revision}`;
    if (outcome === 'published') {
      await tx`UPDATE site_workspaces SET published_version=${revision},updated_at=now() WHERE owner='shared'`;
    }
    return { ok: true };
  });
}
