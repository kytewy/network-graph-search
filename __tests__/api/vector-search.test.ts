/**
 * @vitest-environment node
 */

/**
 * Pinecone search request building
 *
 * The search route always asked for reranking, but the request never
 * included a rerank block, so results came back in raw vector order.
 */

import { buildSearchRequest, isRerankLimit, RERANK, resetRerankPause, searchWithFallback } from '@/lib/services/vector_search';

describe('buildSearchRequest', () => {
	it('adds a rerank block when reranking is on', () => {
		const request = buildSearchRequest('high-risk AI', 10, true);
		expect(request.rerank).toEqual({
			model: RERANK.model,
			topN: 10,
			rankFields: ['chunk_text'],
			parameters: { truncate: 'END' },
		});
	});

	it('over-fetches candidates for the reranker, capped at its limit', () => {
		expect(buildSearchRequest('q', 10, true).query.topK).toBe(RERANK.minCandidates);
		expect(buildSearchRequest('q', 30, true).query.topK).toBe(60);
		expect(buildSearchRequest('q', 100, true).query.topK).toBe(RERANK.maxCandidates);
	});

	it('returns exactly topK results after reranking', () => {
		expect(buildSearchRequest('q', 25, true).rerank?.topN).toBe(25);
	});

	it('sends a plain vector query when reranking is off', () => {
		const request = buildSearchRequest('q', 10, false);
		expect(request.rerank).toBeUndefined();
		expect(request.query.topK).toBe(10);
	});

	it('passes the query text and filters through', () => {
		const filter = { continent: { $in: ['Europe'] } };
		const request = buildSearchRequest('watermarking', 10, true, filter);
		expect(request.query.inputs).toEqual({ text: 'watermarking' });
		expect(request.query.filter).toEqual(filter);
	});

	it('leaves the filter out when none is given', () => {
		expect(buildSearchRequest('q', 10, true, {}).query.filter).toBeUndefined();
	});
});

describe('when the reranker is over its monthly limit', () => {
	const LIMIT = new Error('{"error":{"code":"RESOURCE_EXHAUSTED","message":"You\'ve reached the rerank request limit (500) for model bge-reranker-v2-m3 for the current month"}}');
	const request = buildSearchRequest('high-risk AI', 10, true);
	beforeEach(() => resetRerankPause());

	it('runs the same search without the reranker, returning topK results', async () => {
		const run = vi.fn().mockRejectedValueOnce(LIMIT).mockResolvedValueOnce('plain results');
		expect(await searchWithFallback(request, run)).toBe('plain results');
		const retried = run.mock.calls[1][0];
		expect(retried.rerank).toBeUndefined();
		expect(retried.query).toMatchObject({ topK: 10, inputs: { text: 'high-risk AI' } });
	});

	it('skips the reranker for an hour after, instead of failing first every time', async () => {
		const t = 1_000_000;
		await searchWithFallback(request, vi.fn().mockRejectedValueOnce(LIMIT).mockResolvedValue('ok'), t);
		const later = vi.fn().mockResolvedValue('ok');
		await searchWithFallback(request, later, t + 30 * 60_000);
		expect(later).toHaveBeenCalledTimes(1);
		expect(later.mock.calls[0][0].rerank).toBeUndefined();
		const afterAnHour = vi.fn().mockResolvedValue('ok');
		await searchWithFallback(request, afterAnHour, t + 61 * 60_000);
		expect(afterAnHour.mock.calls[0][0].rerank).toBeDefined();
	});

	it('still fails on any other error', async () => {
		await expect(searchWithFallback(request, vi.fn().mockRejectedValue(new Error('Network down')))).rejects.toThrow('Network down');
		expect(isRerankLimit(LIMIT)).toBe(true);
		expect(isRerankLimit(new Error('429 Too Many Requests'))).toBe(false);
	});
});
