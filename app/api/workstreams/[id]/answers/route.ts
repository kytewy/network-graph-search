import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { AnswerError, editAnswer, writeAnswer } from '@/lib/workstreams/answers';
import { badRequest, rateLimit, tagWritesAllowed } from '@/lib/utils/api-guard';
import { llmError } from '@/lib/utils/openai-client';

export const runtime = 'nodejs';
type Ctx = { params: Promise<{ id: string }> };
const writeSchema = z.object({ questionId: z.string().min(1).max(80) });
const editSchema = writeSchema.extend({ text: z.string().trim().min(1).max(8_000) });

/** "✦ Write the answer" / "↻ Rewrite": the Report's answer for one question */
export async function POST(request: NextRequest, { params }: Ctx) {
	const limited = rateLimit(request, 'llm');
	if (limited) return limited;
	if (!tagWritesAllowed()) return NextResponse.json({ error: 'Saving is turned off on this deployment' }, { status: 403 });
	const parsed = writeSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return badRequest('Say which question');
	try {
		return NextResponse.json(await writeAnswer((await params).id, parsed.data.questionId));
	} catch (error) {
		if (error instanceof AnswerError) return badRequest(error.message);
		const detail = process.env.NODE_ENV !== 'production' && error instanceof Error ? `: ${error.message}` : '';
		return llmError('workstreams/answers', error, `Couldn’t write the answer${detail}`);
	}
}

/** Saving a hand edit of an answer */
export async function PATCH(request: NextRequest, { params }: Ctx) {
	const limited = rateLimit(request, 'workstreams');
	if (limited) return limited;
	if (!tagWritesAllowed()) return NextResponse.json({ error: 'Saving is turned off on this deployment' }, { status: 403 });
	const parsed = editSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return badRequest('Send the question and the text');
	const ok = await editAnswer((await params).id, parsed.data.questionId, parsed.data.text);
	return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'Write the answer first' }, { status: 404 });
}
