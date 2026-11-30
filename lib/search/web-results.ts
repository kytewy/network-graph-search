/**
 * Web pages as search results: scored by the same reranker as the library (on the page's title, best
 * quote and opening, so roughly comparable), shaped like library documents, and marked onWeb until someone uses one.
 */
import { Pinecone } from '@pinecone-database/pinecone';
import type { ApiNode } from '@/lib/contracts/search';
import type { WebHit } from '@/lib/exa/search';
import { RERANK } from '@/lib/services/vector_search';
import { linkId } from '@/lib/sources/save-link';
import { guessLabelsMany } from '@/lib/sources/guess-labels';
import { COUNTRY_CONTINENT_MAP } from '@/lib/stores/country_map';

const host = (url: string) => new URL(url).hostname.replace(/^www\./, '');
/** What the reranker reads for a web page: its title, best quote and opening (about what a library passage gives it) */
export const scoringText = (h: WebHit) => [h.title, h.quote, h.text.slice(0, 1_200)].filter(Boolean).join('\n');

export function webNode(h: WebHit, score: number): ApiNode {
	return {
		// The id it will have once saved, so the same page is never shown twice
		id: linkId(h.url),
		label: h.title,
		score,
		similarity: score,
		publisher: '',
		documentType: '',
		summary: h.quote || h.text.slice(0, 280),
		content: h.text,
		country: '',
		continent: '',
		size: score * 10,
		url: h.url,
		tags: [],
		...(h.published && { published: h.published }),
		onWeb: true,
		site: host(h.url),
	};
}

/** Scores the pages against the query; if the reranker can't be reached, keeps Exa's order with modest scores */
export async function scoreWebHits(query: string, hits: WebHit[]): Promise<ApiNode[]> {
	if (hits.length === 0) return [];
	let scores = hits.map((_, i) => Math.max(0.05, 0.5 - i * 0.02));
	try {
		const pc = new Pinecone({ apiKey: process.env.PINECONE_API_KEY! });
		const ranked = await pc.inference.rerank(RERANK.model, query, hits.map(scoringText), { returnDocuments: false });
		scores = hits.map((_, i) => ranked.data.find((d) => d.index === i)?.score ?? 0);
	} catch {
		// Keep Exa's order
	}
	return hits.map((h, i) => webNode(h, scores[i])).sort((a, b) => b.score - a.score);
}

/** Gives web pages the library's labels (AI guesses, one call for all), so the same filters sort both */
export async function labelWebPages(nodes: ApiNode[]): Promise<ApiNode[]> {
	const labels = await guessLabelsMany(nodes.map((n) => ({ url: n.url ?? '', title: n.label, excerpt: n.summary })));
	return nodes.map((n, i) => {
		const l = labels[i];
		const country = l.country ?? '';
		return { ...n, publisher: l.publisher ?? n.publisher, documentType: l.documentType ?? n.documentType, country, continent: (COUNTRY_CONTINENT_MAP as Record<string, string>)[country] ?? '' };
	});
}
