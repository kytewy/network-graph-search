import { NextRequest, NextResponse } from 'next/server';
import { findSourcesSchema } from '@/lib/contracts/workstreams';
import { exaConfigured } from '@/lib/exa/client';
import { findSources } from '@/lib/exa/find-sources';
import { rememberFound } from '@/lib/workstreams/found';
import { getWorkstream } from '@/lib/workstreams/store';
import { badRequest, rateLimit, tagWritesAllowed } from '@/lib/utils/api-guard';
import { debugLog } from '@/lib/utils/debug';

export const runtime = 'nodejs';
export const maxDuration = 300;
type Ctx = { params: Promise<{ id: string }> };

/**
 * "✦ Find sources": runs Exa's agent for one question and keeps what it finds in the workstream's inbox.
 * Answers with one JSON line per event: step (it's working), done { found, fresh }, or error { message }.
 * Closing the request (Stop) cancels the run.
 */
export async function POST(request: NextRequest, { params }: Ctx) {
	const limited = rateLimit(request, 'exa');
	if (limited) return limited;
	if (!tagWritesAllowed()) return NextResponse.json({ error: 'Saving is turned off on this deployment' }, { status: 403 });
	if (!exaConfigured()) return NextResponse.json({ error: 'Add EXA_API_KEY to .env to find sources' }, { status: 503 });
	const parsed = findSourcesSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return badRequest('Say which question');
	const id = (await params).id;
	const ws = await getWorkstream(id);
	if (!ws) return NextResponse.json({ error: 'No such workstream' }, { status: 404 });

	const { question, effort } = parsed.data;
	const encoder = new TextEncoder();
	const body = new ReadableStream({
		async start(controller) {
			const send = (event: object) => {
				try { controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`)); } catch { /* closed by Stop */ }
			};
			try {
				const sources = await findSources(ws.name, question, effort, request.signal, () => send({ type: 'step' }));
				const fresh = await rememberFound(id, question, sources);
				send({ type: 'done', found: sources.length, fresh });
			} catch (error) {
				if (!request.signal.aborted) {
					debugLog('find-sources', error);
					send({ type: 'error', message: error instanceof Error ? error.message : 'Couldn’t find sources' });
				}
			} finally {
				try { controller.close(); } catch { /* already closed */ }
			}
		},
	});
	return new Response(body, { headers: { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' } });
}
