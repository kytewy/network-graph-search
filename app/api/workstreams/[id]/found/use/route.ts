import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { toApiNode } from '@/lib/contracts/node';
import type { AddLinkRequest } from '@/lib/contracts/sources';
import { LinkError } from '@/lib/sources/fetch-page';
import { guessLabels } from '@/lib/sources/guess-labels';
import { readLink } from '@/lib/sources/read-link';
import { saveLink, searchRecord } from '@/lib/sources/save-link';
import { COUNTRY_CONTINENT_MAP } from '@/lib/stores/country_map';
import { setFoundStatus } from '@/lib/workstreams/found';
import { badRequest, rateLimit, serverError, tagWritesAllowed } from '@/lib/utils/api-guard';

export const runtime = 'nodejs';
type Ctx = { params: Promise<{ id: string }> };
const useSchema = z.object({ url: z.string().max(2000), title: z.string().trim().min(1).max(300).optional() });

/**
 * "+ Chat" on a found source: reads the page, guesses its labels, saves it as unchecked (so the chat can
 * read and cite it), takes it out of the inbox, and answers with the document to put in the chat.
 */
export async function POST(request: NextRequest, { params }: Ctx) {
	const limited = rateLimit(request, 'sources');
	if (limited) return limited;
	if (!tagWritesAllowed()) return NextResponse.json({ error: 'Adding documents is turned off on this deployment' }, { status: 403 });
	const parsed = useSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return badRequest('Say which link');
	try {
		const { url, article } = await readLink(parsed.data.url);
		const guess = await guessLabels({ url, title: parsed.data.title ?? article.title, excerpt: article.excerpt });
		const country = guess.country ?? undefined;
		const labels = {
			url,
			title: parsed.data.title,
			// Something has to be chosen to save it; the review on Sources is where it gets checked
			publisher: (guess.publisher ?? 'Other') as AddLinkRequest['publisher'],
			documentType: (guess.documentType ?? 'Interpretation') as AddLinkRequest['documentType'],
			...(country && { country, continent: (COUNTRY_CONTINENT_MAP as Record<string, string>)[country] }),
		};
		const saved = await saveLink(url, article, labels, false);
		await setFoundStatus((await params).id, parsed.data.url, 'added');
		const fields = searchRecord(saved.id, url, saved.title, article, labels, article.published);
		const node = { ...toApiNode({ _id: saved.id, _score: 0.5, fields }), added: new Date().toISOString().slice(0, 10), fromWeb: true, ...(saved.created && { unchecked: true }) };
		return NextResponse.json({ node, created: saved.created });
	} catch (error) {
		if (error instanceof LinkError) return badRequest(error.message);
		return serverError('workstreams/found-use', error, 'Couldn’t add that source');
	}
}
