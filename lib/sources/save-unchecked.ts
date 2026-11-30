/**
 * Saves a web page someone is about to use (put in a chat) before anyone has checked its labels: read it
 * (Exa when we can't), let the AI guess the labels, save it marked unchecked. Answers with the document. Server only.
 */
import { toApiNode } from '@/lib/contracts/node';
import type { ApiNode } from '@/lib/contracts/search';
import type { AddLinkRequest } from '@/lib/contracts/sources';
import { COUNTRY_CONTINENT_MAP } from '@/lib/stores/country_map';
import { guessLabels } from './guess-labels';
import { readLink } from './read-link';
import { saveLink, searchRecord } from './save-link';

export async function saveUnchecked(asked: string, title?: string): Promise<{ node: ApiNode; created: boolean }> {
	const { url, article } = await readLink(asked);
	const guess = await guessLabels({ url, title: title ?? article.title, excerpt: article.excerpt });
	const country = guess.country ?? undefined;
	const labels: AddLinkRequest = {
		url,
		title,
		// Something has to be chosen to save it; the review on Sources is where it gets checked
		publisher: (guess.publisher ?? 'Other') as AddLinkRequest['publisher'],
		documentType: (guess.documentType ?? 'Interpretation') as AddLinkRequest['documentType'],
		...(country && { country, continent: (COUNTRY_CONTINENT_MAP as Record<string, string>)[country] }),
	};
	const saved = await saveLink(url, article, labels, false);
	const fields = searchRecord(saved.id, url, saved.title, article, labels, article.published);
	const node = {
		...toApiNode({ _id: saved.id, _score: 0, fields }),
		added: new Date().toISOString().slice(0, 10),
		fromWeb: true,
		...(article.published && { published: article.published }),
		...(saved.created && { unchecked: true }),
	};
	return { node, created: saved.created };
}
