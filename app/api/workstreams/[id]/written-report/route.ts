import { NextRequest, NextResponse } from 'next/server';
import { AnswerError } from '@/lib/workstreams/answers';
import { getWrittenReport, writeReport } from '@/lib/workstreams/written-report';
import { badRequest, rateLimit, serverError, tagWritesAllowed } from '@/lib/utils/api-guard';
import { llmError } from '@/lib/utils/openai-client';

export const runtime = 'nodejs';
export const maxDuration = 120;
type Ctx = { params: Promise<{ id: string }> };

/** The workstream's written report, or null before one is written */
export async function GET(request: NextRequest, { params }: Ctx) {
	const limited = rateLimit(request, 'workstreams');
	if (limited) return limited;
	try {
		return NextResponse.json({ saved: await getWrittenReport((await params).id) });
	} catch (error) {
		return serverError('workstreams/written-report', error, 'Couldn’t load the report');
	}
}

/** "Write the report" / "↻ Rewrite": one report from all the questions' written answers */
export async function POST(request: NextRequest, { params }: Ctx) {
	const limited = rateLimit(request, 'llm');
	if (limited) return limited;
	if (!tagWritesAllowed()) return NextResponse.json({ error: 'Saving is turned off on this deployment' }, { status: 403 });
	try {
		return NextResponse.json({ saved: await writeReport((await params).id) });
	} catch (error) {
		if (error instanceof AnswerError) return badRequest(error.message);
		return llmError('workstreams/written-report', error, 'Couldn’t write the report');
	}
}
