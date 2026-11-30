import { describe, expect, it, vi } from 'vitest';
import { webHits } from '@/lib/exa/search';
import { scoreWebHits, scoringText, webNode } from '@/lib/search/web-results';
import { linkId } from '@/lib/sources/save-link';

const hit = { url: 'https://www.unesco.org/en/ai-teachers', title: 'AI competency framework for teachers', published: '2024-08-08', text: 'Full text '.repeat(50), quote: 'Sets out 15 competencies.' };

describe('webHits', () => {
	it('keeps real links with some text, and only dates that look like dates', () => {
		const out = webHits({ results: [
			{ url: hit.url, title: hit.title, publishedDate: '2024-08-08T00:00:00.000Z', text: 'Body', highlights: ['Best quote'] },
			{ url: 'javascript:alert(1)', title: 'x', text: 'y' },
			{ url: 'https://empty.org', title: 'Nothing to show' },
			{ url: 'https://no-title.org/a', text: 'Body', publishedDate: 'soon' },
		] });
		expect(out).toEqual([
			{ url: hit.url, title: hit.title, published: '2024-08-08', text: 'Body', quote: 'Best quote' },
			{ url: 'https://no-title.org/a', title: 'no-title.org', published: null, text: 'Body', quote: '' },
		]);
	});
	it('copes with no reply', () => {
		expect(webHits(null)).toEqual([]);
	});
});

describe('webNode', () => {
	it('has the id it will have once saved, and is marked as a web page', () => {
		const node = webNode(hit, 0.81);
		expect(node.id).toBe(linkId(hit.url));
		expect(node).toMatchObject({ label: hit.title, onWeb: true, site: 'unesco.org', summary: hit.quote, score: 0.81, published: '2024-08-08' });
	});
	it('is scored on its title, best quote and opening', () => {
		expect(scoringText(hit)).toBe(`AI competency framework for teachers\nSets out 15 competencies.\n${hit.text.slice(0, 1_200)}`);
	});
});

describe('scoreWebHits', () => {
	it('keeps Exa’s order with modest scores when the reranker can’t be reached', async () => {
		vi.stubEnv('PINECONE_API_KEY', '');
		const out = await scoreWebHits('teachers', [hit, { ...hit, url: 'https://b.org/x', title: 'Second' }]);
		expect(out.map((n) => n.label)).toEqual([hit.title, 'Second']);
		expect(out[0].score).toBeGreaterThan(out[1].score);
		expect(out[0].score).toBeLessThanOrEqual(0.5);
		vi.unstubAllEnvs();
	});
});
