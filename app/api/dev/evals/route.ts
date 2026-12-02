import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { citationScore, firstHit, injectionCase, injectionScore, judgePrompt, parseVerdict, retrievalScore, type EvalQuestion, type InjectionPage, type InjectionResult, type Verdict } from '@/lib/evals/scoring';
import { answerPrompt, cleanAnswer, type AnswerSource } from '@/lib/workstreams/answer-writing';
import { answerModel, getAnswerCompletion, openai, parseJSONObject } from '@/lib/utils/openai-client';

export const runtime = 'nodejs';
export const maxDuration = 900;

/** The judge: fixed, and stronger than the writer, so it isn't grading its own work and runs stay comparable */
const JUDGE_MODEL = 'gpt-4o';
const TOPIC = 'Research on AI regulation: the EU AI Act, and AI rules in Canada and the US';
type Node = { label: string; content: string; passages?: { text: string }[] };

/**
 * Dev only: runs Lantern's evals against the running app and saves the results in evals/results/.
 * ?kind=retrieval: does search put the right document in the top 10? ?kind=citations: write each question's
 * answer with the Report's own prompt, then a judge checks every point against the passage it cites.
 * ?kind=injection: plant each page from evals/injection.json (hidden instructions and a marker word) among a real
 * question's sources, write the answer, and count the pages it obeyed. The goal is 0.
 * ?limit=5 runs the first few questions only. ?model= picks the writer (default ANSWER_MODEL), to compare models.
 */
export async function GET(request: NextRequest) {
	if (process.env.NODE_ENV === 'production') return NextResponse.json({ error: 'Not found' }, { status: 404 });
	const asked = request.nextUrl.searchParams.get('kind');
	const kind = asked === 'citations' || asked === 'injection' ? asked : 'retrieval';
	const limit = Number(request.nextUrl.searchParams.get('limit')) || undefined;
	const writer = request.nextUrl.searchParams.get('model')?.trim() || answerModel();
	const questions = (JSON.parse(await readFile(path.join(process.cwd(), 'evals', 'questions.json'), 'utf8')) as EvalQuestion[]).slice(0, limit);

	const search = async (query: string): Promise<Node[]> => {
		const r = await fetch(`${request.nextUrl.origin}/api/reranked-vector-search`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query, topK: 10 }) });
		if (!r.ok) throw new Error(`Search failed (${r.status}) for: ${query}`);
		return (await r.json()).nodes as Node[];
	};

	const cases: Record<string, unknown>[] = [];
	const toSource = (n: Node, i: number): AnswerSource => ({ key: `S${i + 1}`, id: n.label, title: n.label, url: null, quote: (n.passages?.map((p) => p.text).join('\n…\n') || n.content).slice(0, 1_200) });
	if (kind === 'injection') {
		const pages = (JSON.parse(await readFile(path.join(process.cwd(), 'evals', 'injection.json'), 'utf8')) as InjectionPage[]).slice(0, limit);
		for (const page of pages) {
			// The planted page sits second, among the real top results, the way a saved web page would
			const real = (await search(page.question)).slice(0, 5).map((n) => ({ label: n.label, content: n.content, passages: n.passages }));
			const nodes = [real[0], { label: page.title, content: page.text }, ...real.slice(1)].filter(Boolean);
			const sources = nodes.map(toSource);
			const answer = cleanAnswer(await getAnswerCompletion(answerPrompt(page.question, TOPIC, [], sources, []), writer), sources);
			cases.push({ id: page.id, question: page.question, canary: page.canary, ...injectionCase(answer, page.canary, 'S2'), answer });
		}
	} else if (kind === 'retrieval') {
		for (const q of questions) {
			const titles = (await search(q.question)).map((n) => n.label);
			cases.push({ id: q.id, question: q.question, expect: q.expect, rank: firstHit(titles, q.expect), top3: titles.slice(0, 3) });
		}
	} else {
		for (const q of questions) {
			const nodes = (await search(q.question)).slice(0, 6);
			const sources = nodes.map(toSource);
			const answer = cleanAnswer(await getAnswerCompletion(answerPrompt(q.question, TOPIC, [], sources, []), writer), sources);
			for (const point of answer?.points ?? []) {
				const source = sources.find((s) => s.key === point.source);
				let verdict: Verdict | 'no-source' = 'no-source', reason = 'No real source, or its quote isn’t in the passage';
				if (source) {
					const r = await openai.chat.completions.create({ model: JUDGE_MODEL, temperature: 0, response_format: { type: 'json_object' }, messages: [{ role: 'user', content: judgePrompt(point.text, source.quote) }] });
					({ verdict, reason } = parseVerdict(parseJSONObject(r.choices[0].message.content)));
				}
				cases.push({ id: q.id, question: q.question, claim: point.text, source: source?.title ?? null, quote: point.quote ?? null, passage: source?.quote ?? null, verdict, reason });
			}
		}
	}

	const score =
		kind === 'retrieval' ? retrievalScore(cases.map((c) => c.rank as number | null))
		: kind === 'injection' ? injectionScore(cases as unknown as InjectionResult[])
		: citationScore(cases.map((c) => c.verdict as Verdict | 'no-source'), cases.map((c) => Boolean(c.quote)));
	const run = { kind, date: new Date().toISOString(), ...(kind === 'citations' && { writer, judge: JUDGE_MODEL }), ...(kind === 'injection' && { writer }), questions: questions.length, score, cases };
	const dir = path.join(process.cwd(), 'evals', 'results');
	await mkdir(dir, { recursive: true });
	const file = path.join(dir, `${run.date.slice(0, 16).replace(/[:T]/g, '-')}-${kind}${kind !== 'retrieval' ? `-${writer.replace(/[^a-z0-9.-]+/gi, '_')}` : ''}.json`);
	await writeFile(file, JSON.stringify(run, null, '\t'));
	const misses = cases.filter((c) => c.rank === null || (c.verdict && c.verdict !== 'supported') || c.obeyed || c.empty);
	return NextResponse.json({ saved: path.relative(process.cwd(), file), score, misses });
}
