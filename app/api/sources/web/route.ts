import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { LinkError } from '@/lib/sources/fetch-page';
import { saveUnchecked } from '@/lib/sources/save-unchecked';
import { badRequest, rateLimit, serverError, tagWritesAllowed } from '@/lib/utils/api-guard';

export const runtime = 'nodejs';
const webSchema = z.object({ url: z.string().max(2000), title: z.string().trim().min(1).max(300).optional() });

/** A web result going into a chat: saved as unchecked first, so the chat can read and cite it */
export async function POST(request: NextRequest) {
	const limited = rateLimit(request, 'webSaves');
	if (limited) return limited;
	if (!tagWritesAllowed()) return NextResponse.json({ error: 'Adding documents is turned off on this deployment' }, { status: 403 });
	const parsed = webSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return badRequest('Say which page');
	try {
		return NextResponse.json(await saveUnchecked(parsed.data.url, parsed.data.title));
	} catch (error) {
		if (error instanceof LinkError) return badRequest(error.message);
		return serverError('sources/web', error, 'Couldn’t save that page');
	}
}
