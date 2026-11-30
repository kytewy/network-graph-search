/**
 * Web pages as search results, scored exactly like library documents: each page's text is split into
 * passages with the library's splitter, the passages are scored by the same reranker, and the best one
 * sets the page's score (its key sections too). Shaped like library documents, marked onWeb until used.
 */
import { Pinecone } from '@pinecone-database/pinecone';
import type { ApiNode, PassageMatch } from '@/lib/contracts/search';
import type { WebHit, WebOptions } from '@/lib/exa/search';
import { splitPassages } from '@/lib/passages/passages.mjs';
import { RERANK } from '@/lib/services/vector_search';
import { linkId } from '@/lib/sources/save-link';
import { guessLabelsMany } from '@/lib/sources/guess-labels';
import { COUNTRY_CONTINENT_MAP } from '@/lib/stores/country_map';
import { PASSAGES_PER_DOCUMENT, STRONG_SHARE } from './passage-results';

/** The reranker takes at most 100 passages a call; each page gets an equal share, up to 12 */
export const WEB_SCORING = { maxPassages: 100, perPageMax: 12 } as const;

const host = (url: string) => new URL(url).hostname.replace(/^www\./, '');
type Piece = Omit<PassageMatch, 'score'>;

/**
 * The passages of a page worth scoring: when it has more than its share, the ones sharing the most words
 * with the query (from anywhere in the article, not just the top). A page with no usable text gives its quote.
 */
export function piecesToScore(h: WebHit, query: string, share: number): Piece[] {
	const all: Piece[] = splitPassages(h.text);
	if (all.length === 0) return [{ position: 0, heading: null, start: 0, text: h.quote || h.title }];
	if (all.length <= share) return all;
	const words = [...new Set(query.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [])];
	const overlap = (t: string) => { const lower = t.toLowerCase(); return words.filter((w) => lower.includes(w)).length; };
	return [...all].sort((a, b) => overlap(b.text) - overlap(a.text) || a.position - b.position).slice(0, share);
}

/** The page's key sections from its scored passages, the same rule as the library's (strong ones, at most 3) */
export function keySections(scored: PassageMatch[]): PassageMatch[] {
	const sorted = [...scored].sort((a, b) => b.score - a.score);
	const best = sorted[0]?.score ?? 0;
	return sorted.filter((p) => p.score >= best * STRONG_SHARE).slice(0, PASSAGES_PER_DOCUMENT);
}

export function webNode(h: WebHit, score: number, passages: PassageMatch[] = []): ApiNode {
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
		...(passages.length && { passages, matches: passages.length }),
		...(h.published && { published: h.published }),
		onWeb: true,
		site: host(h.url),
	};
}

/** Scores the pages by their passages; if the reranker can't be reached, keeps Exa's order with modest scores */
export async function scoreWebHits(query: string, hits: WebHit[]): Promise<ApiNode[]> {
	if (hits.length === 0) return [];
	const share = Math.min(WEB_SCORING.perPageMax, Math.floor(WEB_SCORING.maxPassages / hits.length));
	const pieces = hits.flatMap((h, page) => piecesToScore(h, query, share).map((p) => ({ page, p })));
	try {
		const pc = new Pinecone({ apiKey: process.env.PINECONE_API_KEY! });
		// Like the library's search copy: the title on its own line, then the passage
		const ranked = await pc.inference.rerank(RERANK.model, query, pieces.map(({ page, p }) => `${hits[page].title}${p.heading ? ` · ${p.heading}` : ''}\n${p.text}`), { returnDocuments: false });
		const scored = hits.map(() => [] as PassageMatch[]);
		for (const d of ranked.data) {
			const piece = pieces[d.index];
			if (piece) scored[piece.page].push({ ...piece.p, score: d.score });
		}
		return hits.map((h, i) => { const keys = keySections(scored[i]); return webNode(h, keys[0]?.score ?? 0, keys); }).sort((a, b) => b.score - a.score);
	} catch {
		return hits.map((h, i) => webNode(h, Math.max(0.05, 0.5 - i * 0.02)));
	}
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

/** Publishers Exa has a category for; the others go into the question as words */
const EXA_CATEGORY: Record<string, string> = { 'News outlet': 'news', Academic: 'research paper' };
const lastDay = (month: string) => { const [y, m] = month.split('-').map(Number); return `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`; };

/**
 * The Scope choices as a web search: dates go to Exa exactly; one news or academic publisher becomes Exa's
 * category; continents and other publishers become words in the question. Asks for twice as many when
 * anything is set, since the labelled results are checked against the same choices afterwards.
 */
export function webRequest(query: string, n: number, filters: Record<string, unknown>): { query: string; n: number; options: WebOptions } {
	const list = (k: string) => (Array.isArray(filters[k]) ? (filters[k] as unknown[]).filter((v): v is string => typeof v === 'string') : []);
	const continents = list('continents');
	const publishers = list('publishers');
	const [from, to] = list('published');
	const options: WebOptions = {};
	if (from && from !== '1900-01') options.startPublishedDate = `${from}-01`;
	if (to && to !== '2100-12') options.endPublishedDate = lastDay(to);
	const category = publishers.length === 1 ? EXA_CATEGORY[publishers[0]] : undefined;
	if (category) options.category = category;
	const words = [...(continents.length ? [`in ${continents.join(' or ')}`] : []), ...(publishers.length && !category ? [`from ${publishers.join(' or ').toLowerCase()} sources`] : [])];
	const set = continents.length + publishers.length + (from ? 1 : 0) > 0;
	return { query: words.length ? `${query} ${words.join(' ')}` : query, n: set ? n * 2 : n, options };
}

/** Does a labelled web page fit the Scope's continents and publishers? (Exa already applied the dates) */
export function inScope(node: ApiNode, filters: Record<string, unknown>): boolean {
	const list = (k: string) => (Array.isArray(filters[k]) ? (filters[k] as string[]) : []);
	const continents = list('continents');
	const publishers = list('publishers');
	return (continents.length === 0 || continents.includes(node.continent)) && (publishers.length === 0 || publishers.includes(node.publisher));
}
