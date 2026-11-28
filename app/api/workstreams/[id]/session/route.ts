import { NextRequest, NextResponse } from 'next/server';
import { MAX_SESSION_CHARS, saveSessionSchema } from '@/lib/contracts/workstreams';
import { getSession, saveSession } from '@/lib/workstreams/store';
import { badRequest, rateLimit, serverError, tagWritesAllowed } from '@/lib/utils/api-guard';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string }> };

/** Opening a workstream in Explore: its saved session (null if nothing saved yet), name, goal and step */
export async function GET(_request: NextRequest, { params }: Ctx) {
	try {
		const found = await getSession((await params).id);
		return found ? NextResponse.json(found) : NextResponse.json({ error: 'No such workstream' }, { status: 404 });
	} catch (error) {
		return serverError('workstreams/session', error, 'Couldn’t open the workstream');
	}
}

/** Saving as you work in Explore: the whole session, a moment after each change */
export async function PUT(request: NextRequest, { params }: Ctx) {
	const limited = rateLimit(request, 'workstreams');
	if (limited) return limited;
	if (!tagWritesAllowed()) return NextResponse.json({ error: 'Saving workstreams is turned off on this deployment' }, { status: 403 });
	const text = await request.text();
	if (text.length > MAX_SESSION_CHARS) return NextResponse.json({ error: 'This session is too large to save' }, { status: 413 });
	let body: unknown = null;
	try {
		body = JSON.parse(text);
	} catch {
		// fall through: invalid
	}
	const parsed = saveSessionSchema.safeParse(body);
	if (!parsed.success) return badRequest('Send the session to save');
	try {
		const saved = await saveSession((await params).id, parsed.data.session, parsed.data.goal);
		return saved ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'No such workstream' }, { status: 404 });
	} catch (error) {
		return serverError('workstreams/save', error, 'Couldn’t save the workstream');
	}
}
