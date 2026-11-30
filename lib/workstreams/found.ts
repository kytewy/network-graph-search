/** Links found for a workstream: remembered once each, shown until added or dismissed. Server only. */
import { db } from '@/lib/db/client';
import { linkId } from '@/lib/sources/save-link';
import type { FoundSource } from '@/lib/exa/find-sources';

export type FoundStatus = 'new' | 'added' | 'dismissed';
export type FoundRow = FoundSource & { question: string | null; foundAt: Date; inLibrary: boolean };
const UUID = /^[0-9a-f-]{36}$/i;

/** Keeps the ones not seen before; returns how many were new */
export async function rememberFound(id: string, question: string, sources: FoundSource[], by = 'agent'): Promise<number> {
	if (!UUID.test(id) || !sources.length) return 0;
	const sql = db();
	const rows = sources.map((s) => ({ workstream_id: id, url: s.url, title: s.title, publisher: s.publisher, published: s.published, why: s.why, question, found_by: by }));
	const fresh = await sql`INSERT INTO found_sources ${sql(rows)} ON CONFLICT (workstream_id, url) DO NOTHING RETURNING url`;
	return fresh.length;
}

/** The inbox: new links, newest first, each marked when the library already has it */
export async function foundSources(id: string): Promise<FoundRow[]> {
	if (!UUID.test(id)) return [];
	const sql = db();
	const rows = await sql<Omit<FoundRow, 'inLibrary'>[]>`
		SELECT url, title, publisher, published, coalesce(why, '') AS why, question, found_at AS "foundAt"
		FROM found_sources WHERE workstream_id = ${id} AND status = 'new' ORDER BY found_at DESC, title`;
	if (!rows.length) return [];
	const ids = rows.map((r) => linkId(r.url));
	const have = await sql<{ id: string; url: string | null }[]>`SELECT id, url FROM documents WHERE id = ANY(${ids}) OR url = ANY(${rows.map((r) => r.url)})`;
	const known = new Set(have.flatMap((d) => [d.id, d.url]));
	return rows.map((r, i) => ({ ...r, inLibrary: known.has(ids[i]) || known.has(r.url) }));
}

export async function setFoundStatus(id: string, url: string, status: FoundStatus): Promise<void> {
	if (!UUID.test(id)) return;
	await db()`UPDATE found_sources SET status = ${status} WHERE workstream_id = ${id} AND url = ${url}`;
}
