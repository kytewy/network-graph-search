/** Workstreams in Postgres: the list with its counts, one workstream, and creating one. Server only. */
import { db } from '@/lib/db/client';
import type { BriefScope } from './brief';
import type { CreateWorkstream } from '@/lib/contracts/workstreams';
import type { z } from 'zod';
import type { updateWorkstreamSchema } from '@/lib/contracts/workstreams';
import { laterStep, stepFromWork, type StepId } from './steps';
import { summarise } from './summary';
import { applyQuestions, emptySession, keepPageQuestions, questionsOf } from './questions';

export type Workstream = {
	id: string;
	name: string;
	goal: string | null;
	/** The Brief: what it's trying to answer, who reads it, what they'll decide (useCase), the scope its searches start from */
	aim: string | null;
	reader: string | null;
	useCase: string | null;
	scope: BriefScope | null;
	dueOn: Date | null;
	step: StepId;
	updatedAt: Date;
	/** Set when archived: hidden from the list and the switcher, restorable */
	archivedAt: Date | null;
	documents: number;
	searches: number;
	chats: number;
	/** Its questions (chats with a goal) and saved answers, for the delete confirmation */
	questions: number;
	/** Questions whose chat has at least one answer */
	answered: number;
	saved: number;
};

const COLUMNS = (sql: ReturnType<typeof db>) => sql`
	w.id, w.name, w.goal, w.aim, w.reader, w.use_case AS "useCase", w.scope, w.due_on AS "dueOn", w.step, w.updated_at AS "updatedAt", w.archived_at AS "archivedAt",
	(SELECT count(DISTINCT n->>'id')::int FROM (
		SELECT jsonb_array_elements(coalesce(w.session->'context', '[]'::jsonb)) AS n
		UNION ALL SELECT jsonb_array_elements(coalesce(c->'nodes', '[]'::jsonb)) FROM jsonb_array_elements(coalesce(w.session->'chats', '[]'::jsonb)) c
	) docs) AS documents,
	coalesce(jsonb_array_length(w.session->'tabs'->'recent'), jsonb_array_length(w.session->'rounds'), 0)::int AS searches,
	(SELECT count(DISTINCT coalesce(t->>'chatId', 'main'))::int FROM jsonb_array_elements(coalesce(w.session->'chat', '[]'::jsonb)) t) AS chats,
	(SELECT count(*)::int FROM jsonb_array_elements(coalesce(w.session->'chats', '[]'::jsonb)) c WHERE coalesce(c->>'goal', '') <> '') AS questions,
	(SELECT count(*)::int FROM jsonb_array_elements(coalesce(w.session->'chats', '[]'::jsonb)) c WHERE coalesce(c->>'goal', '') <> ''
		AND EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(w.session->'chat', '[]'::jsonb)) t
			WHERE coalesce(t->>'chatId', 'main') = c->>'id' AND coalesce(t->>'status', '') NOT IN ('failed', 'stopped'))) AS answered,
	(SELECT count(*)::int FROM reports r WHERE r.workstream_id = w.id) AS saved`;
// Counts come from the saved session (WS1–2): its tabs, its chats with questions, and the documents in them

/** Every workstream, most recently changed first */
export async function listWorkstreams(): Promise<Workstream[]> {
	const sql = db();
	return sql<Workstream[]>`SELECT ${COLUMNS(sql)} FROM workstreams w ORDER BY w.updated_at DESC`;
}

/** Archives it (true) or brings it back (false); false when there's no such workstream */
export async function setArchived(id: string, archived: boolean): Promise<boolean> {
	if (!/^[0-9a-f-]{36}$/i.test(id)) return false;
	const rows = await db()`UPDATE workstreams SET archived_at = ${archived ? new Date() : null} WHERE id = ${id} RETURNING id`;
	return rows.length > 0;
}

/** Deletes it for good, with its searches, chats, saved answers and found sources (its documents stay) */
export async function deleteWorkstream(id: string): Promise<boolean> {
	if (!/^[0-9a-f-]{36}$/i.test(id)) return false;
	const rows = await db()`DELETE FROM workstreams WHERE id = ${id} RETURNING id`;
	return rows.length > 0;
}

/** One workstream, or null (also for an id that isn't a uuid) */
export async function getWorkstream(id: string): Promise<Workstream | null> {
	if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
	const sql = db();
	const [row] = await sql<Workstream[]>`SELECT ${COLUMNS(sql)} FROM workstreams w WHERE w.id = ${id}`;
	return row ?? null;
}

export async function createWorkstream(input: CreateWorkstream): Promise<{ id: string }> {
	const sql = db();
	const questions = (input.questions ?? []).filter(Boolean);
	// Its questions become chats; from Explore, they join the work already on screen
	const session = input.session ? (questions.length ? applyQuestions(input.session, questions.map((text) => ({ text }))) : input.session) : emptySession(questions);
	const [row] = await sql<{ id: string }[]>`
		INSERT INTO workstreams (name, goal, due_on, session, step)
		VALUES (${input.name}, ${input.goal || null}, ${input.dueOn ?? null}, ${sql.json(session as never)},
			${questions.length || input.goal ? 'collect' : 'brief'})
		RETURNING id`;
	return row;
}

/**
 * Edits the name, purpose and due date. Writing a purpose finishes the Brief step: a workstream still
 * on Brief moves to Collect. False when there's no such workstream.
 */
export async function updateWorkstream(id: string, input: z.infer<typeof updateWorkstreamSchema>): Promise<boolean> {
	if (!/^[0-9a-f-]{36}$/i.test(id)) return false;
	const sql = db();
	const [row] = await sql<{ session: unknown; goal: string | null }[]>`SELECT session, goal FROM workstreams WHERE id = ${id}`;
	if (!row) return false;
	// The questions live in the session, as chats; an old purpose has become question 1, so it's cleared
	const session = input.questions ? applyQuestions(row.session, input.questions) : row.session;
	const asked = questionsOf(session).length > 0;
	await sql`
		UPDATE workstreams SET name = ${input.name}, due_on = ${input.dueOn ?? null}, updated_at = now(),
			session = ${session ? sql.json(session as never) : null},
			goal = ${input.questions ? null : row.goal},
			step = CASE WHEN step = 'brief' AND ${asked} THEN 'collect' ELSE step END
		WHERE id = ${id}`;
	return true;
}

/** Saves the Brief (only the parts given); false when there's no such workstream */
export async function updateBrief(id: string, brief: { aim?: string; reader?: string; useCase?: string; scope?: BriefScope }): Promise<boolean> {
	if (!/^[0-9a-f-]{36}$/i.test(id)) return false;
	const sql = db();
	const rows = await sql`
		UPDATE workstreams SET updated_at = now()
			${brief.aim === undefined ? sql`` : sql`, aim = ${brief.aim || null}`}
			${brief.reader === undefined ? sql`` : sql`, reader = ${brief.reader || null}`}
			${brief.useCase === undefined ? sql`` : sql`, use_case = ${brief.useCase || null}`}
			${brief.scope === undefined ? sql`` : sql`, scope = ${sql.json(brief.scope as never)}`}
		WHERE id = ${id} RETURNING id`;
	return rows.length > 0;
}

/** A workstream's saved session in Explore (null until something is saved), with its name, goal, step and Brief */
export async function getSession(id: string): Promise<{ name: string; goal: string | null; step: StepId; session: unknown; aim: string | null; reader: string | null; useCase: string | null; scope: BriefScope | null } | null> {
	if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
	const [row] = await db()<{ name: string; goal: string | null; step: StepId; session: unknown; aim: string | null; reader: string | null; useCase: string | null; scope: BriefScope | null }[]>`
		SELECT name, goal, step, session, aim, reader, use_case AS "useCase", scope FROM workstreams WHERE id = ${id}`;
	return row ?? null;
}

/** How each document arrived (index, link, upload, web), for the workstream page */
export async function documentSources(ids: string[]): Promise<Map<string, string>> {
	if (ids.length === 0) return new Map();
	const sql = db();
	const rows = await sql<{ id: string; source: string }[]>`SELECT id, source FROM documents WHERE id IN ${sql(ids)}`;
	return new Map(rows.map((r) => [r.id, r.source]));
}

/** Saves the session (and the goal typed in Explore); false when there's no such workstream */
export async function saveSession(id: string, session: Record<string, unknown>, goal?: string): Promise<boolean> {
	if (!/^[0-9a-f-]{36}$/i.test(id)) return false;
	const sql = db();
	const [row] = await sql<{ step: StepId; session: unknown }[]>`SELECT step, session FROM workstreams WHERE id = ${id}`;
	if (!row) return false;
	// Questions added on the Brief while Explore was open aren't in Explore's copy: keep them
	session = keepPageQuestions(row.session, session);
	// The step follows the work: documents in a chat → Collect, an answered question → Analyze (never back)
	const { documents, chats } = summarise(session);
	const step = laterStep(row.step, stepFromWork({ documents: documents.length, answered: chats.reduce((n, c) => n + c.questions, 0) }));
	await sql`
		UPDATE workstreams SET session = ${sql.json(session as never)}, step = ${step}, updated_at = now()
			${goal === undefined ? sql`` : sql`, goal = ${goal.trim() || null}`}
		WHERE id = ${id}`;
	return true;
}
