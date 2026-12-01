/** Exa's quick web search (about two seconds), with each page's text and best quote. Server only. */
import { exaConfigured } from './client';
import { cappedFetch } from '@/lib/utils/spend-cap';

export const EXA_SEARCH = { url: 'https://api.exa.ai/search', timeoutMs: 20_000, textChars: 20_000, max: 25 } as const;

export type WebHit = { url: string; title: string; published: string | null; text: string; quote: string };

/** Exa's reply as clean hits: real http(s) links, each with some text to show and to score */
export function webHits(data: { results?: Array<Record<string, unknown>> } | null): WebHit[] {
	const out: WebHit[] = [];
	for (const r of data?.results ?? []) {
		const url = typeof r.url === 'string' ? r.url : '';
		if (!/^https?:\/\//.test(url)) continue;
		const text = typeof r.text === 'string' ? r.text.trim() : '';
		const quote = Array.isArray(r.highlights) && typeof r.highlights[0] === 'string' ? r.highlights[0].trim() : '';
		if (!text && !quote) continue;
		const title = (typeof r.title === 'string' && r.title.trim()) || new URL(url).hostname;
		const published = typeof r.publishedDate === 'string' ? (r.publishedDate.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? null) : null;
		out.push({ url, title: title.slice(0, 300), published, text, quote });
	}
	return out;
}

/** Exa's own filters: exact published dates, and a category hint (news, research paper) */
export type WebOptions = { startPublishedDate?: string; endPublishedDate?: string; category?: string };

/** Up to n pages from the web for the query; none when Exa isn't set up or doesn't answer */
export async function searchWeb(query: string, n: number, options: WebOptions = {}): Promise<WebHit[]> {
	if (!exaConfigured()) return [];
	const res = await cappedFetch(EXA_SEARCH.url, {
		method: 'POST',
		headers: { 'x-api-key': process.env.EXA_API_KEY!, 'Content-Type': 'application/json' },
		body: JSON.stringify({
			query,
			numResults: Math.min(n, EXA_SEARCH.max),
			type: 'auto',
			...options,
			contents: { text: { maxCharacters: EXA_SEARCH.textChars }, highlights: { numSentences: 3, highlightsPerUrl: 1 } },
		}),
		signal: AbortSignal.timeout(EXA_SEARCH.timeoutMs),
	}).catch(() => null);
	if (!res?.ok) return [];
	return webHits(await res.json().catch(() => null));
}
