import { db } from '@/lib/db/client';

/** Also whether it came from the web (added by link) and whether its labels are still unchecked, for the graph */
export type DocumentDates = { published?: string; added?: string; fromWeb?: boolean; unchecked?: boolean };

/** Each document's publication date and when it was added (YYYY-MM-DD), from Postgres; none if it can't be reached */
export async function documentDates(ids: string[]): Promise<Map<string, DocumentDates>> {
	if (ids.length === 0) return new Map();
	try {
		const sql = db();
		const rows = await sql<{ id: string; published: string | null; added: string; source: string; checked: boolean }[]>`
			SELECT id, to_char(published_at, 'YYYY-MM-DD') AS published, to_char(added_at, 'YYYY-MM-DD') AS added, source, checked
			FROM documents WHERE id IN ${sql(ids)}`;
		return new Map(rows.map((r) => [r.id, {
			...(r.published && { published: r.published }),
			added: r.added,
			...(r.source === 'link' || r.source === 'web' ? { fromWeb: true } : {}),
			...(!r.checked && { unchecked: true }),
		}]));
	} catch {
		// Search still works without Postgres; the timelines just have no dates
		return new Map();
	}
}
