/** What creating a workstream accepts. Safe to import in the browser. */
import { z } from 'zod';

export const createWorkstreamSchema = z.object({
	name: z.string().trim().min(1, 'Give it a name').max(120),
	/** What the work is for: "Brief the risk committee on which rules are binding, and by when" */
	goal: z.string().trim().max(500).optional(),
	dueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-12-12').optional(),
	/** Its questions (sub-goals): each becomes a chat in Explore */
	questions: z.array(z.string().trim().max(500)).max(20).optional(),
	/** Start it from the work already on screen in Explore ("Save as workstream") */
	session: z.record(z.string(), z.unknown()).optional(),
});

/** Editing a workstream (from its page): name, questions and due date; an empty date clears it */
export const updateWorkstreamSchema = z.object({
	name: z.string().trim().min(1, 'Give it a name').max(120),
	/** The questions in their new order; an id keeps an existing question's chat and answers */
	questions: z.array(z.object({ id: z.string().max(80).optional(), text: z.string().trim().max(500) })).max(30).optional(),
	dueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-12-12').optional(),
});

/** The largest saved session accepted, in characters of JSON (results and chats included) */
export const MAX_SESSION_CHARS = 4_000_000;

/** Saving a workstream's session from Explore */
export const saveSessionSchema = z.object({
	session: z.record(z.string(), z.unknown()),
	goal: z.string().max(500).optional(),
});

export type CreateWorkstream = z.infer<typeof createWorkstreamSchema>;

/** "Save to report": one chat answer, with its question and receipt */
export const saveAnswerSchema = z.object({
	turnId: z.string().min(1).max(80),
	chatId: z.string().max(80).nullable(),
	question: z.string().max(500).nullable(),
	title: z.string().max(2_000),
	body: z.string().min(1).max(60_000),
	receipt: z.record(z.string(), z.unknown()).nullable(),
});

/** "✦ Find sources" for one of its questions */
export const findSourcesSchema = z.object({
	question: z.string().trim().min(1).max(500),
	effort: z.enum(['quick', 'deep']).default('quick'),
});

/** Add or Dismiss a found link */
export const foundStatusSchema = z.object({ url: z.string().max(2000), status: z.enum(['added', 'dismissed']) });

/** Hand edits to the written report: new wording by position only. Sources and quotes stay the server's own. */
const reportLine = z.string().trim().min(1).max(400);
export const reportEditsSchema = z.object({
	summary: z.string().trim().min(1).max(1_200),
	sections: z.array(z.object({
		items: z.array(z.object({ at: z.number().int().min(0).max(50), text: reportLine, cells: z.array(z.string().trim().max(400)).max(5).optional() })).max(12),
	})).max(8),
	gaps: z.array(reportLine).max(5),
	next: z.array(reportLine).max(5),
});
export type ReportEdits = z.infer<typeof reportEditsSchema>;

/** A hand edit of the memo: its Markdown. Tokens it didn't already have are dropped on the server. */
export const memoEditSchema = z.object({ markdown: z.string().trim().min(1).max(12_000) });
