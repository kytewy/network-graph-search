import { NextRequest, NextResponse } from 'next/server';
import { linkPreviewRequestSchema } from '@/lib/contracts/sources';
import { LinkError } from '@/lib/sources/fetch-page';
import { guessLabels } from '@/lib/sources/guess-labels';
import { readLink } from '@/lib/sources/read-link';
import { badRequest, rateLimit, serverError } from '@/lib/utils/api-guard';

export const runtime = 'nodejs';

/**
 * Reads a link and shows what would be added (title, site, length, first lines, who read it), with a guess
 * at its labels. Saves nothing, but keeps what it read so Add saves the same text.
 */
export async function POST(request: NextRequest) {
	const limited = rateLimit(request, 'sources');
	if (limited) return limited;
	const parsed = linkPreviewRequestSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return badRequest('Send { url } with the link to preview');
	try {
		const { url, article, via } = await readLink(parsed.data.url);
		const suggested = await guessLabels({ url, title: article.title, excerpt: article.excerpt });
		return NextResponse.json({ url, title: article.title, siteName: article.siteName, length: article.text.length, excerpt: article.excerpt, via, suggested });
	} catch (error) {
		if (error instanceof LinkError) return badRequest(error.message);
		return serverError('sources/preview', error, 'Couldn’t preview that link');
	}
}
