import { NextRequest, NextResponse } from 'next/server';
import { cleanSuggestions, suggestPrompt } from '@/lib/workstreams/brief';
import { questionsOf } from '@/lib/workstreams/questions';
import { getSession } from '@/lib/workstreams/store';
import { getJSONCompletion, llmError } from '@/lib/utils/openai-client';
import { rateLimit } from '@/lib/utils/api-guard';

export const runtime = 'nodejs';

/** "✦ Suggest questions": a few new research questions from the Brief and the questions it already has */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
	const limited = rateLimit(request, 'llm');
	if (limited) return limited;
	try {
		const ws = await getSession((await params).id);
		if (!ws) return NextResponse.json({ error: 'No such workstream' }, { status: 404 });
		const questions = questionsOf(ws.session, ws.goal).map((q) => q.text).filter(Boolean);
		const raw = await getJSONCompletion(suggestPrompt(ws.name, ws, questions));
		return NextResponse.json({ questions: cleanSuggestions(raw, questions) });
	} catch (error) {
		// In development, say what went wrong, so it can be fixed from the message on screen
		const detail = process.env.NODE_ENV !== 'production' && error instanceof Error ? `: ${error.message}` : '';
		return llmError('workstreams/suggest', error, `Couldn’t suggest questions${detail}`);
	}
}
