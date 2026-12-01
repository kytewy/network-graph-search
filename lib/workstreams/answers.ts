/** The Report's written answers: one per question, written from the sources behind its saved answers. Server only. */
import { db } from '@/lib/db/client';
import { searchPassages } from '@/lib/services/vector_search';
import { getAnswerCompletion } from '@/lib/utils/openai-client';
import { answerPrompt, cleanAnswer, coverageNotes, type AnswerPoint, type AnswerSource } from './answer-writing';
import { topicLine } from './brief';
import { questionsOf } from './questions';
import { savedAnswers } from './reports';
import { getSession } from './store';

export type QuestionAnswer = { questionId: string; short: string; points: AnswerPoint[]; gap: string | null; sources: AnswerSource[]; editedText: string | null; writtenAt: Date };
const LIMITS = { documents: 12, passagesPerDoc: 2, quoteChars: 1_200 } as const;

/** A problem the researcher can fix (nothing saved yet, no such question) */
export class AnswerError extends Error {}

export async function questionAnswers(id: string): Promise<Map<string, QuestionAnswer>> {
	const rows = await db()<QuestionAnswer[]>`
		SELECT question_id AS "questionId", short, points, gap, sources, edited_text AS "editedText", written_at AS "writtenAt"
		FROM question_answers WHERE workstream_id = ${id}`;
	return new Map(rows.map((r) => [r.questionId, r]));
}

/** Writes (or rewrites) a question's answer from the passages of the documents its saved answers used */
export async function writeAnswer(id: string, questionId: string): Promise<QuestionAnswer> {
	const ws = await getSession(id);
	const question = ws && questionsOf(ws.session, ws.goal).find((q) => q.id === questionId);
	if (!ws || !question) throw new AnswerError('No such question');
	const saved = (await savedAnswers(id)).filter((a) => a.chatId === question.id || (!a.chatId && a.question === question.text));
	if (!saved.length) throw new AnswerError('Save an answer to this question in Explore first');
	const ids = [...new Set(saved.flatMap((a) => ((a.receipt as { documents?: { id: string }[] })?.documents ?? []).map((d) => d.id)))].slice(0, LIMITS.documents);

	const sql = db();
	const docs = ids.length ? await sql<{ id: string; title: string; url: string | null; continent: string | null; published: string | null; body: string | null }[]>`
		SELECT id, title, url, continent, to_char(published_at, 'YYYY-MM-DD') AS published, body FROM documents WHERE id IN ${sql(ids)}` : [];
	// The passages that best answer the question, a couple per document; a document's opening if none were found
	const hits = docs.length ? ((await searchPassages(question.text, 30, { document_id: { $in: docs.map((d) => d.id) } })) as { fields?: Record<string, unknown> }[]) : [];
	const byDoc = new Map<string, string[]>();
	for (const h of hits) {
		const docId = String(h.fields?.document_id ?? '');
		const text = String(h.fields?.chunk_text ?? '').replace(/^[^\n]*\n/, '');
		if (docId && text && (byDoc.get(docId)?.length ?? 0) < LIMITS.passagesPerDoc) byDoc.set(docId, [...(byDoc.get(docId) ?? []), text]);
	}
	const sources: AnswerSource[] = docs.map((d, i) => ({
		key: `S${i + 1}`, id: d.id, title: d.title, url: d.url,
		quote: (byDoc.get(d.id)?.join('\n…\n') ?? d.body ?? '').slice(0, LIMITS.quoteChars),
	})).filter((s) => s.quote);

	const notes = coverageNotes(docs, ws.scope?.continents ?? []);
	const raw = await getAnswerCompletion(answerPrompt(question.text, topicLine(ws.name, ws), saved.map((a) => a.body), sources, notes));
	const answer = cleanAnswer(raw, sources.map((s) => s.key));
	if (!answer) throw new Error('The AI didn’t return an answer');
	// Kept for the Report: each source with a shorter quote, to show where a point came from
	const kept = sources.map((s) => ({ ...s, quote: s.quote.slice(0, 400) }));
	const [row] = await sql<QuestionAnswer[]>`
		INSERT INTO question_answers (workstream_id, question_id, short, points, gap, sources, edited_text, written_at)
		VALUES (${id}, ${questionId}, ${answer.short}, ${sql.json(answer.points as never)}, ${answer.gap}, ${sql.json(kept as never)}, NULL, now())
		ON CONFLICT (workstream_id, question_id) DO UPDATE SET short = EXCLUDED.short, points = EXCLUDED.points, gap = EXCLUDED.gap,
			sources = EXCLUDED.sources, edited_text = NULL, written_at = now()
		RETURNING question_id AS "questionId", short, points, gap, sources, edited_text AS "editedText", written_at AS "writtenAt"`;
	return row;
}

/** Saves a hand edit of an answer; false when it hasn't been written yet */
export async function editAnswer(id: string, questionId: string, text: string): Promise<boolean> {
	const rows = await db()`UPDATE question_answers SET edited_text = ${text} WHERE workstream_id = ${id} AND question_id = ${questionId} RETURNING question_id`;
	return rows.length > 0;
}
