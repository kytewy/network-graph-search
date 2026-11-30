import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { LinkError } from '@/lib/sources/fetch-page';
import { saveUnchecked } from '@/lib/sources/save-unchecked';
import { setFoundStatus } from '@/lib/workstreams/found';
import { badRequest, rateLimit, serverError, tagWritesAllowed } from '@/lib/utils/api-guard';

export const runtime = 'nodejs';
type Ctx = { params: Promise<{ id: string }> };
const useSchema = z.object({ url: z.string().max(2000), title: z.string().trim().min(1).max(300).optional() });

/** "+ Chat" on a found source: saved as unchecked, out of the inbox, and the document to put in the chat */
export async function POST(request: NextRequest, { params }: Ctx) {
	const limited = rateLimit(request, 'sources');
	if (limited) return limited;
	if (!tagWritesAllowed()) return NextResponse.json({ error: 'Adding documents is turned off on this deployment' }, { status: 403 });
	const parsed = useSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return badRequest('Say which link');
	try {
		const saved = await saveUnchecked(parsed.data.url, parsed.data.title);
		await setFoundStatus((await params).id, parsed.data.url, 'added');
		return NextResponse.json(saved);
	} catch (error) {
		if (error instanceof LinkError) return badRequest(error.message);
		return serverError('workstreams/found-use', error, 'Couldn’t add that source');
	}
}
