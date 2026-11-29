import { NextRequest, NextResponse } from 'next/server';
import { saveAnswerSchema } from '@/lib/contracts/workstreams';
import { removeAnswer, saveAnswer } from '@/lib/workstreams/reports';
import { badRequest, rateLimit, serverError, tagWritesAllowed } from '@/lib/utils/api-guard';

export const runtime = 'nodejs';
type Ctx = { params: Promise<{ id: string }> };

/** "☆ Save to report": keeps a chat answer in the workstream's report */
export async function POST(request: NextRequest, { params }: Ctx) {
	const limited = rateLimit(request, 'workstreams');
	if (limited) return limited;
	if (!tagWritesAllowed()) return NextResponse.json({ error: 'Saving is turned off on this deployment' }, { status: 403 });
	const parsed = saveAnswerSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return badRequest('Send the answer to save');
	try {
		const ok = await saveAnswer((await params).id, parsed.data);
		return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'No such workstream' }, { status: 404 });
	} catch (error) {
		return serverError('workstreams/report-save', error, 'Couldn’t save the answer');
	}
}

/** "★ Saved": takes it back out (?turn=<answer id>) */
export async function DELETE(request: NextRequest, { params }: Ctx) {
	const limited = rateLimit(request, 'workstreams');
	if (limited) return limited;
	if (!tagWritesAllowed()) return NextResponse.json({ error: 'Saving is turned off on this deployment' }, { status: 403 });
	const turn = request.nextUrl.searchParams.get('turn');
	if (!turn) return badRequest('Say which answer');
	try {
		await removeAnswer((await params).id, turn);
		return NextResponse.json({ ok: true });
	} catch (error) {
		return serverError('workstreams/report-remove', error, 'Couldn’t remove the answer');
	}
}
