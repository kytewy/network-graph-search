/** A first guess at a link's labels (publisher, type, country) so Add needs a check, not three choices. Server only. */
import { DOCUMENT_TYPES, PUBLISHERS } from '@/lib/config/document-taxonomy';
import { COUNTRY_CONTINENT_MAP } from '@/lib/stores/country_map';
import { getJSONCompletion } from '@/lib/utils/openai-client';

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

export async function guessLabels(page: { url: string; title: string; excerpt: string }): Promise<Labels> {
	const prompt = [
		'Label this document for a library of AI regulation sources. Answer JSON {"publisher","documentType","country"}.',
		`publisher: who published it, one of ${PUBLISHERS.map((p) => p.value).join(', ')}.`,
		`documentType: one of ${DOCUMENT_TYPES.map((d) => `${d.value} (${d.description})`).join('; ')}.`,
		`country: the country it is about, one of ${Object.keys(COUNTRY_CONTINENT_MAP).join(', ')}; null if none fits or it is international.`,
		`URL: ${page.url}`, `Title: ${page.title}`, `Opening: ${page.excerpt.slice(0, 600)}`,
	].join('\n');
	try {
		return cleanLabels(await getJSONCompletion(prompt));
	} catch {
		return NONE;
	}
}
