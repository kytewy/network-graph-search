/** Answers saved to a workstream's report, by question, each with its receipt. Server only. */
import { db } from '@/lib/db/client';
import { laterStep, type StepId } from './steps';

export type SavedAnswer = { turnId: string; chatId: string | null; question: string | null; title: string; body: string; receipt: unknown; createdAt: Date };
const UUID = /^[0-9a-f-]{36}$/i;

/** Keeps an answer (once); the workstream moves on to Report. False when there's no such workstream. */
export async function saveAnswer(id: string, a: Omit<SavedAnswer, 'createdAt'>): Promise<boolean> {
	if (!UUID.test(id)) return false;
	const sql = db();
	const [w] = await sql<{ step: StepId }[]>`SELECT step FROM workstreams WHERE id = ${id}`;
	if (!w) return false;
	await sql`
		INSERT INTO reports (workstream_id, turn_id, chat_id, question, title, body, receipt)
		VALUES (${id}, ${a.turnId}, ${a.chatId}, ${a.question}, ${a.title}, ${a.body}, ${a.receipt ? sql.json(a.receipt as never) : null})
		ON CONFLICT (workstream_id, turn_id) DO NOTHING`;
	await sql`UPDATE workstreams SET step = ${laterStep(w.step, 'report')}, updated_at = now() WHERE id = ${id}`;
	return true;
}

export async function removeAnswer(id: string, turnId: string): Promise<void> {
	if (!UUID.test(id)) return;
	await db()`DELETE FROM reports WHERE workstream_id = ${id} AND turn_id = ${turnId}`;
}

/** Its saved answers, oldest first */
export async function savedAnswers(id: string): Promise<SavedAnswer[]> {
	if (!UUID.test(id)) return [];
	return db()<SavedAnswer[]>`
		SELECT turn_id AS "turnId", chat_id AS "chatId", question, title, body, receipt, created_at AS "createdAt"
		FROM reports WHERE workstream_id = ${id} ORDER BY created_at`;
}
