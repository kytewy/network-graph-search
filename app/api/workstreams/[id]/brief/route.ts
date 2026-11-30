import { NextRequest, NextResponse } from 'next/server';
import { briefSchema } from '@/lib/workstreams/brief';
import { updateBrief } from '@/lib/workstreams/store';
import { badRequest, rateLimit, serverError, tagWritesAllowed } from '@/lib/utils/api-guard';

export const runtime = 'nodejs';

/** Saving the Brief as it's edited: what it's trying to answer, what it's for, its scope */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
	const limited = rateLimit(request, 'workstreams');
	if (limited) return limited;
	if (!tagWritesAllowed()) return NextResponse.json({ error: 'Editing workstreams is turned off on this deployment' }, { status: 403 });
	const parsed = briefSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? 'Invalid brief');
	try {
		const ok = await updateBrief((await params).id, parsed.data);
		return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'No such workstream' }, { status: 404 });
	} catch (error) {
		return serverError('workstreams/brief', error, 'Couldn’t save the brief');
	}
}
