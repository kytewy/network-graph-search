import { describe, expect, it, vi } from 'vitest';
import { THIN_CHARS, readLink, recall } from '@/lib/sources/read-link';
import { LinkError } from '@/lib/sources/fetch-page';
import { articleFromExa } from '@/lib/exa/contents';
import { cleanLabels } from '@/lib/sources/guess-labels';
import type { Article } from '@/lib/sources/extract';

const article = (chars: number, over: Partial<Article> = {}): Article => ({ title: 'T', text: 'x'.repeat(chars), excerpt: 'x', siteName: 'Site', published: null, ...over });
let n = 0;
const link = () => `https://example.org/page-${++n}`;
const readers = (lantern: () => Promise<{ url: string; article: Article }>, exa: () => Promise<Article | null>) => ({ lantern, exa: vi.fn(exa), check: async (u: string) => u });

describe('readLink', () => {
	it('uses our own read when it found a full article, without asking Exa', async () => {
		const url = link();
		const r = readers(async () => ({ url, article: article(THIN_CHARS + 10) }), async () => article(9_000));
		expect((await readLink(url, r)).via).toBe('lantern');
		expect(r.exa).not.toHaveBeenCalled();
	});

	it('asks Exa when our fetch is refused (a 403, a PDF)', async () => {
		const url = link();
		const r = readers(async () => { throw new LinkError('The website answered 403'); }, async () => article(5_000, { published: '2025-06-09' }));
		const read = await readLink(url, r);
		expect(read.via).toBe('exa');
		expect(read.article.published).toBe('2025-06-09');
	});

	it('asks Exa when our read is thin, and keeps ours if Exa has less', async () => {
		const url = link();
		expect((await readLink(url, readers(async () => ({ url, article: article(900) }), async () => article(8_000)))).via).toBe('exa');
		const other = link();
		expect((await readLink(other, readers(async () => ({ url: other, article: article(900) }), async () => null))).via).toBe('lantern');
	});

	it('gives our error when neither can read it', async () => {
		const url = link();
		await expect(readLink(url, readers(async () => { throw new LinkError('The website answered 403'); }, async () => null))).rejects.toThrow('403');
	});

	it('remembers what the preview read, so Add saves the same text without fetching again', async () => {
		const url = link();
		await readLink(url, readers(async () => ({ url, article: article(3_000) }), async () => null));
		const lantern = vi.fn(async () => { throw new Error('should not fetch again'); });
		expect((await readLink(`${url}/`, { lantern, exa: async () => null, check: async (u) => u })).article.text).toHaveLength(3_000);
		expect(lantern).not.toHaveBeenCalled();
		expect(recall(url)).not.toBeNull();
	});
});

describe('articleFromExa', () => {
	const url = 'https://estyn.gov.wales/report.pdf';
	it('turns Exa’s text into an article', () => {
		const a = articleFromExa({ results: [{ title: 'A New Era', text: 'word '.repeat(100), publishedDate: '2025-10-01T00:00:00Z' }], statuses: [{ status: 'success' }] }, url);
		expect(a).toMatchObject({ title: 'A New Era', published: '2025-10-01' });
	});
	it('gives null for a failed status, or too little text', () => {
		expect(articleFromExa({ results: [{ text: 'word '.repeat(100) }], statuses: [{ status: 'error' }] }, url)).toBeNull();
		expect(articleFromExa({ results: [{ text: 'short' }] }, url)).toBeNull();
		expect(articleFromExa(null, url)).toBeNull();
	});
});

describe('cleanLabels', () => {
	it('keeps only labels Lantern knows', () => {
		expect(cleanLabels({ publisher: 'Government', documentType: 'Guidance', country: 'France' })).toEqual({ publisher: 'Government', documentType: 'Guidance', country: 'France' });
		expect(cleanLabels({ publisher: 'Ministry', documentType: 'law', country: 'Atlantis' })).toEqual({ publisher: null, documentType: null, country: null });
	});
});
