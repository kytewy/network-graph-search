/**
 * Exa's Contents API as Lantern's second reader: it returns a page's text when our own fetch can't
 * (PDFs, sites that block us, pages that time out). Server only.
 */
import type { Article } from '@/lib/sources/extract';
import { MIN_TEXT_CHARS } from '@/lib/sources/extract';
import { exaConfigured } from './client';
import { cappedFetch } from '@/lib/utils/spend-cap';

export const EXA_CONTENTS = { url: 'https://api.exa.ai/contents', timeoutMs: 45_000, maxChars: 200_000 } as const;

type ExaResult = { url?: string; title?: string | null; text?: string | null; publishedDate?: string | null };
type ExaStatus = { id?: string; status?: string; source?: string };

/** Exa's answer as an Article, or null when it has no usable text for that link */
export function articleFromExa(data: { results?: ExaResult[]; statuses?: ExaStatus[] } | null, url: string): Article | null {
	const status = data?.statuses?.[0];
	if (status && status.status !== 'success') return null;
	const r = data?.results?.[0];
	const text = (r?.text ?? '').replace(/[ \t ]+/g, ' ').replace(/\s*\n\s*(\n\s*)+/g, '\n\n').trim();
	if (text.length < MIN_TEXT_CHARS) return null;
	const published = r?.publishedDate?.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? null;
	return {
		title: (r?.title || new URL(url).hostname).trim().slice(0, 300),
		text,
		excerpt: text.slice(0, 280).trim(),
		siteName: null,
		published,
	};
}

/** The page's text from Exa (a cached copy is fine for adding), or null */
export async function readWithExa(url: string): Promise<Article | null> {
	if (!exaConfigured()) return null;
	const res = await cappedFetch(EXA_CONTENTS.url, {
		method: 'POST',
		headers: { 'x-api-key': process.env.EXA_API_KEY!, 'Content-Type': 'application/json' },
		body: JSON.stringify({ urls: [url], text: { maxCharacters: EXA_CONTENTS.maxChars } }),
		signal: AbortSignal.timeout(EXA_CONTENTS.timeoutMs),
	}).catch(() => null);
	if (!res?.ok) return null;
	return articleFromExa(await res.json().catch(() => null), url);
}
