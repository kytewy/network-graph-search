import { NextRequest, NextResponse } from 'next/server';
import { AnswerError } from '@/lib/workstreams/answers';
import { getMemo, saveMemoEdit, writeMemo } from '@/lib/workstreams/written-report';
import { memoEditSchema } from '@/lib/contracts/workstreams';
import { badRequest, rateLimit, serverError, tagWritesAllowed } from '@/lib/utils/api-guard';
import { llmError } from '@/lib/utils/openai-client';

export const runtime = 'nodejs';
export const maxDuration = 120;
type Ctx = { params: Promise<{ id: string }> };

/** The workstream's report memo, or null before one is written */
export async function GET(request: NextRequest, { params }: Ctx) {
	const limited = rateLimit(request, 'workstreams');
	if (limited) return limited;
	try {
		return NextResponse.json({ saved: await getMemo((await params).id) });
	} catch (error) {
		return serverError('workstreams/written-report', error, 'Couldn’t load the report');
	}
}

/** "Write the report" / "↻ Rewrite": one memo from all the questions' written answers */
export async function POST(request: NextRequest, { params }: Ctx) {
	const limited = rateLimit(request, 'llm');
	if (limited) return limited;
	if (!tagWritesAllowed()) return NextResponse.json({ error: 'Saving is turned off on this deployment' }, { status: 403 });
	try {
		return NextResponse.json({ saved: await writeMemo((await params).id) });
	} catch (error) {
		if (error instanceof AnswerError) return badRequest(error.message);
		return llmError('workstreams/written-report', error, 'Couldn’t write the report');
	}
}

/** "Save changes": the researcher's edit of the memo; it keeps only the citations the memo already had */
export async function PUT(request: NextRequest, { params }: Ctx) {
	const limited = rateLimit(request, 'workstreams');
	if (limited) return limited;
	if (!tagWritesAllowed()) return NextResponse.json({ error: 'Saving is turned off on this deployment' }, { status: 403 });
	const parsed = memoEditSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return badRequest('The memo needs some text, under 12,000 characters');
	try {
		const saved = await saveMemoEdit((await params).id, parsed.data.markdown);
		return saved ? NextResponse.json({ saved }) : NextResponse.json({ error: 'Write the report first' }, { status: 404 });
	} catch (error) {
		return serverError('workstreams/written-report', error, 'Couldn’t save the changes');
	}
}
