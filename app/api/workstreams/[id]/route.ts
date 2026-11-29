import { NextRequest, NextResponse } from 'next/server';
import { updateWorkstreamSchema } from '@/lib/contracts/workstreams';
import { updateWorkstream } from '@/lib/workstreams/store';
import { badRequest, rateLimit, serverError, tagWritesAllowed } from '@/lib/utils/api-guard';

export const runtime = 'nodejs';

/** Editing a workstream from its page: name, purpose and due date */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
	const limited = rateLimit(request, 'workstreams');
	if (limited) return limited;
	if (!tagWritesAllowed()) return NextResponse.json({ error: 'Editing workstreams is turned off on this deployment' }, { status: 403 });
	const parsed = updateWorkstreamSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? 'Invalid request');
	try {
		const ok = await updateWorkstream((await params).id, parsed.data);
		return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'No such workstream' }, { status: 404 });
	} catch (error) {
		return serverError('workstreams/update', error, 'Couldn’t save the workstream');
	}
}
