/** A first guess at a link's labels (publisher, type, country) so Add needs a check, not three choices. Server only. */
import { DOCUMENT_TYPES, PUBLISHERS } from '@/lib/config/document-taxonomy';
import { COUNTRY_CONTINENT_MAP } from '@/lib/stores/country_map';
import { getJSONCompletion } from '@/lib/utils/openai-client';
import { asSource, DATA_RULE } from '@/lib/prompts/untrusted';

export type Labels = { publisher: string | null; documentType: string | null; country: string | null };
const NONE: Labels = { publisher: null, documentType: null, country: null };

const pick = (value: unknown, allowed: readonly string[]) => (typeof value === 'string' && allowed.includes(value) ? value : null);

/** Keeps only values Lantern knows; anything else becomes "not chosen" */
export function cleanLabels(raw: Record<string, unknown>): Labels {
	return {
		publisher: pick(raw.publisher, PUBLISHERS.map((p) => p.value)),
		documentType: pick(raw.documentType, DOCUMENT_TYPES.map((d) => d.value)),
		country: pick(raw.country, Object.keys(COUNTRY_CONTINENT_MAP)),
	};
}

/** The three labels and the values each may take */
const LABEL_RULES = [
	`publisher: who published it, one of ${PUBLISHERS.map((p) => p.value).join(', ')}.`,
	`documentType: one of ${DOCUMENT_TYPES.map((d) => `${d.value} (${d.description})`).join('; ')}.`,
	`country: the country it is about, one of ${Object.keys(COUNTRY_CONTINENT_MAP).join(', ')}; null if none fits or it is international.`,
];

/** Labels for several pages in one AI call (web search results), in the same order; unknown ones left empty */
export async function guessLabelsMany(pages: { url: string; title: string; excerpt: string }[]): Promise<Labels[]> {
	if (pages.length === 0) return [];
	const prompt = [
		'Label each document for a library of AI regulation sources. Answer JSON {"labels":[{"i","publisher","documentType","country"}]}, one per document, i its number.',
		...LABEL_RULES,
		DATA_RULE,
		...pages.map((p, i) => asSource({ id: String(i), title: p.title }, `${p.url}\n${p.excerpt.slice(0, 300)}`)),
	].join('\n');
	try {
		const raw = (await getJSONCompletion(prompt)).labels;
		const byIndex = new Map((Array.isArray(raw) ? raw : []).map((l: Record<string, unknown>) => [Number(l.i), cleanLabels(l)]));
		return pages.map((_, i) => byIndex.get(i) ?? NONE);
	} catch {
		return pages.map(() => NONE);
	}
}

export async function guessLabels(page: { url: string; title: string; excerpt: string }): Promise<Labels> {
	const prompt = [
		'Label this document for a library of AI regulation sources. Answer JSON {"publisher","documentType","country"}.',
		...LABEL_RULES,
		DATA_RULE,
		asSource({ title: page.title }, `URL: ${page.url}\nOpening: ${page.excerpt.slice(0, 600)}`),
	].join('\n');
	try {
		return cleanLabels(await getJSONCompletion(prompt));
	} catch {
		return NONE;
	}
}
