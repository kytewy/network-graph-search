import { NextRequest, NextResponse } from 'next/server';
import { updateWorkstreamSchema } from '@/lib/contracts/workstreams';
import { deleteWorkstream, setArchived, updateWorkstream } from '@/lib/workstreams/store';
import { badRequest, rateLimit, serverError, tagWritesAllowed } from '@/lib/utils/api-guard';

export const runtime = 'nodejs';

/** Editing a workstream from its page: name, questions and due date; or { archived } to archive or restore it */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
	const limited = rateLimit(request, 'workstreams');
	if (limited) return limited;
	if (!tagWritesAllowed()) return NextResponse.json({ error: 'Editing workstreams is turned off on this deployment' }, { status: 403 });
	const body = await request.json().catch(() => null);
	if (body && typeof body === 'object' && typeof (body as { archived?: unknown }).archived === 'boolean' && Object.keys(body).length === 1) {
		try {
			const ok = await setArchived((await params).id, (body as { archived: boolean }).archived);
			return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'No such workstream' }, { status: 404 });
		} catch (error) {
			return serverError('workstreams/archive', error, 'Couldn’t archive the workstream');
		}
	}
	const parsed = updateWorkstreamSchema.safeParse(body);
	if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? 'Invalid request');
	try {
		const ok = await updateWorkstream((await params).id, parsed.data);
		return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'No such workstream' }, { status: 404 });
	} catch (error) {
		return serverError('workstreams/update', error, 'Couldn’t save the workstream');
	}
}

/** Deletes a workstream for good (asked to confirm first, in the app); its documents stay in the library */
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
	const limited = rateLimit(request, 'workstreams');
	if (limited) return limited;
	if (!tagWritesAllowed()) return NextResponse.json({ error: 'Deleting workstreams is turned off on this deployment' }, { status: 403 });
	try {
		const ok = await deleteWorkstream((await params).id);
		return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'No such workstream' }, { status: 404 });
	} catch (error) {
		return serverError('workstreams/delete', error, 'Couldn’t delete the workstream');
	}
}
