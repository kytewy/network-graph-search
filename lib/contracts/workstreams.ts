/** What creating a workstream accepts. Safe to import in the browser. */
import { z } from 'zod';

export const createWorkstreamSchema = z.object({
	name: z.string().trim().min(1, 'Give it a name').max(120),
	/** What the work is for: "Brief the risk committee on which rules are binding, and by when" */
	goal: z.string().trim().max(500).optional(),
	dueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-12-12').optional(),
	/** Start it from the work already on screen in Explore ("Save as workstream") */
	session: z.record(z.string(), z.unknown()).optional(),
});

/** Editing a workstream (from its page): name, purpose and due date; empty purpose or date clears it */
export const updateWorkstreamSchema = z.object({
	name: z.string().trim().min(1, 'Give it a name').max(120),
	goal: z.string().trim().max(500).optional(),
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
