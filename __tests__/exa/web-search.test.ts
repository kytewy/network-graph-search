import { describe, expect, it, vi } from 'vitest';
import { webHits } from '@/lib/exa/search';
import { keySections, piecesToScore, scoreWebHits, webNode } from '@/lib/search/web-results';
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
});

describe('scoring a page by its passages', () => {
	const long = { ...hit, text: Array.from({ length: 30 }, (_, i) => (i === 25 ? 'Teachers report workload savings from AI tools in planning.' : `Paragraph ${i} about something else entirely. ${'Unrelated words fill this paragraph out. '.repeat(40)}`)).join('\n\n') };
	it('scores every passage when the page is short', () => {
		expect(piecesToScore({ ...hit, text: 'One short paragraph about teachers and AI.' }, 'teachers', 5)).toHaveLength(1);
	});
	it('picks passages that share words with the query from anywhere in the article', () => {
		const picked = piecesToScore(long, 'teachers workload AI', 2);
		expect(picked).toHaveLength(2);
		expect(picked[0].text).toContain('Teachers report workload');
	});
	it('falls back to the quote when there is no text', () => {
		expect(piecesToScore({ ...hit, text: '' }, 'x', 5)).toEqual([{ position: 0, heading: null, start: 0, text: hit.quote }]);
	});
	it('keeps strong key sections, best first, at most three', () => {
		const p = (score: number) => ({ position: score, heading: null, start: 0, text: 't', score });
		expect(keySections([p(0.2), p(0.9), p(0.5), p(0.8), p(0.7)]).map((x) => x.score)).toEqual([0.9, 0.8, 0.7]);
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
