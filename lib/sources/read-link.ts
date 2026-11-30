/**
 * Reads a link for Add by link: our own fetch first, then Exa when ours fails or finds very little.
 * What the preview read is kept for a while, so Add saves exactly that instead of fetching again. Server only.
 */
import { readWithExa } from '@/lib/exa/contents';
import { extractArticle, type Article } from './extract';
import { LinkError, checkLink, fetchPage } from './fetch-page';

export type ReadLink = { url: string; article: Article; via: 'lantern' | 'exa' };

/** Less than this and Exa may well have the full text (a cookie wall, a page drawn by scripts) */
export const THIN_CHARS = 1_500;
const KEEP_MS = 30 * 60_000;
const MAX_KEPT = 100;

const g = globalThis as unknown as { readLinks?: Map<string, { read: ReadLink; at: number }> };
const kept = (g.readLinks ??= new Map());
const keyOf = (url: string) => url.trim().replace(/#.*$/, '').replace(/\/$/, '').toLowerCase();

export function remember(asked: string, read: ReadLink, now = Date.now()) {
	for (const [k, v] of kept) if (now - v.at > KEEP_MS || kept.size >= MAX_KEPT) kept.delete(k);
	kept.set(keyOf(asked), { read, at: now });
	kept.set(keyOf(read.url), { read, at: now });
}

export function recall(url: string, now = Date.now()): ReadLink | null {
	const hit = kept.get(keyOf(url));
	return hit && now - hit.at <= KEEP_MS ? hit.read : null;
}

type Readers = {
	lantern: (url: string) => Promise<{ url: string; article: Article }>;
	exa: (url: string) => Promise<Article | null>;
	/** Throws for links Lantern won't read (private addresses, not http) */
	check: (url: string) => Promise<string>;
};
const defaults: Readers = {
	lantern: async (url) => { const page = await fetchPage(url); return { url: page.url, article: extractArticle(page.html, page.url) }; },
	exa: readWithExa,
	check: async (url) => (await checkLink(url)).toString(),
};

export async function readLink(asked: string, readers: Readers = defaults): Promise<ReadLink> {
	const known = recall(asked);
	if (known) return known;
	let ours: ReadLink | null = null;
	let problem: LinkError | null = null;
	try {
		const page = await readers.lantern(asked);
		ours = { ...page, via: 'lantern' };
	} catch (e) {
		if (!(e instanceof LinkError)) throw e;
		problem = e;
	}
	if (!ours || ours.article.text.length < THIN_CHARS) {
		// Same safety rule as our own fetch: never public-looking links to private addresses
		const url = ours?.url ?? (await readers.check(asked));
		const fromExa = await readers.exa(url).catch(() => null);
		if (fromExa && fromExa.text.length > (ours?.article.text.length ?? 0)) {
			ours = { url, via: 'exa', article: { ...fromExa, siteName: ours?.article.siteName ?? null, published: fromExa.published ?? ours?.article.published ?? null } };
		}
	}
	if (!ours) throw problem ?? new LinkError('The page couldn’t be loaded');
	remember(asked, ours);
	return ours;
}
