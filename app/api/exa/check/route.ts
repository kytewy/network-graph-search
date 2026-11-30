import { NextResponse } from 'next/server';
import { EXA_MODEL, exa, exaConfigured } from '@/lib/exa/client';
import { debugLog } from '@/lib/utils/debug';

export const runtime = 'nodejs';

/** Dev only: does the Exa key work? One tiny agent run (minimal effort), with how long it took */
export async function GET() {
	if (process.env.NODE_ENV === 'production') return NextResponse.json({ error: 'Not found' }, { status: 404 });
	if (!exaConfigured()) return NextResponse.json({ ok: false, error: 'EXA_API_KEY is not set' }, { status: 503 });
	const started = Date.now();
	try {
		const r = await exa().responses.create({
			model: EXA_MODEL,
			input: 'Give the URL of the official EU AI Act text on EUR-Lex. Reply with the URL only.',
			reasoning: { effort: 'minimal' },
		});
		return NextResponse.json({ ok: true, model: EXA_MODEL, ms: Date.now() - started, reply: r.output_text.slice(0, 300) });
	} catch (error) {
		debugLog('exa-check', error);
		const status = (error as { status?: number }).status ?? 502;
		return NextResponse.json({ ok: false, model: EXA_MODEL, status, error: error instanceof Error ? error.message : String(error) }, { status: 502 });
	}
}
