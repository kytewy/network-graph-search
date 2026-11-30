import { NextRequest, NextResponse } from 'next/server';
import { foundStatusSchema } from '@/lib/contracts/workstreams';
import { foundSources, setFoundStatus } from '@/lib/workstreams/found';
import { badRequest, rateLimit, serverError, tagWritesAllowed } from '@/lib/utils/api-guard';

export const runtime = 'nodejs';
type Ctx = { params: Promise<{ id: string }> };

/** The workstream's inbox of found links */
export async function GET(request: NextRequest, { params }: Ctx) {
	const limited = rateLimit(request, 'workstreams');
	if (limited) return limited;
	try {
		return NextResponse.json({ found: await foundSources((await params).id) });
	} catch (error) {
		return serverError('workstreams/found', error, 'Couldn’t load found sources');
	}
}

/** Added to the library, or dismissed: either way it leaves the inbox and won't come back */
export async function PATCH(request: NextRequest, { params }: Ctx) {
	const limited = rateLimit(request, 'workstreams');
	if (limited) return limited;
	if (!tagWritesAllowed()) return NextResponse.json({ error: 'Saving is turned off on this deployment' }, { status: 403 });
	const parsed = foundStatusSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return badRequest('Say which link and what to do');
	try {
		await setFoundStatus((await params).id, parsed.data.url, parsed.data.status);
		return NextResponse.json({ ok: true });
	} catch (error) {
		return serverError('workstreams/found-status', error, 'Couldn’t update the link');
	}
}
