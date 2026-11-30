import { NextRequest, NextResponse } from 'next/server';
import { createWorkstreamSchema } from '@/lib/contracts/workstreams';
import { createWorkstream, listWorkstreams } from '@/lib/workstreams/store';
import { badRequest, rateLimit, serverError, tagWritesAllowed } from '@/lib/utils/api-guard';

export const runtime = 'nodejs';

/** Every workstream that isn't archived, most recently changed first (for the switcher in Explore) */
export async function GET() {
	try {
		const list = (await listWorkstreams()).filter((w) => !w.archivedAt);
		return NextResponse.json(list.map(({ id, name, step, updatedAt, searches, chats }) => ({ id, name, step, updatedAt, searches, chats })));
	} catch (error) {
		return serverError('workstreams/list', error, 'Couldn’t load workstreams');
	}
}

/** Starts a workstream from its name, goal and due date (and, from Explore, the work on screen) */
export async function POST(request: NextRequest) {
	const limited = rateLimit(request, 'tags');
	if (limited) return limited;
	if (!tagWritesAllowed()) return NextResponse.json({ error: 'Creating workstreams is turned off on this deployment' }, { status: 403 });
	const parsed = createWorkstreamSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? 'Invalid request');
	try {
		return NextResponse.json(await createWorkstream(parsed.data), { status: 201 });
	} catch (error) {
		return serverError('workstreams/create', error, 'Couldn’t create the workstream');
	}
}
