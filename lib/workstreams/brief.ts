/** The Brief: what a workstream is trying to answer, what it's for, its scope. Safe to import in the browser. */
import { z } from 'zod';

export const BRIEF_LIMITS = { aim: 400, reader: 120, useCase: 400, suggestions: 5 } as const;
/** Who reads the work: pick one, or write your own (any other text) */
export const READERS = ['Executives', 'Legal & compliance', 'Sales', 'Engineering', 'Policy', 'Just me'] as const;
const month = z.string().regex(/^\d{4}-\d{2}$/);

export const scopeSchema = z.object({
	continents: z.array(z.string().max(40)).max(8).default([]),
	/** [from, to] months; "2100-12" as the end means "until now" */
	published: z.array(month).max(2).default([]),
});
export type BriefScope = z.infer<typeof scopeSchema>;

export const briefSchema = z.object({
	aim: z.string().trim().max(BRIEF_LIMITS.aim).optional(),
	reader: z.string().trim().max(BRIEF_LIMITS.reader).optional(),
	/** What the reader will decide (it was "What is it for?", hence the name) */
	useCase: z.string().trim().max(BRIEF_LIMITS.useCase).optional(),
	scope: scopeSchema.optional(),
});
export type Brief = { aim: string | null; reader: string | null; useCase: string | null; scope: BriefScope | null };

/** What the AI hears about the workstream with every chat question: its name, its question, who reads it and what they'll decide */
export function topicLine(name: string, brief: Partial<Brief>): string {
	const reader = brief.reader === 'Just me' ? 'the researcher’s own use' : brief.reader;
	return [name, brief.aim && `Trying to answer: ${brief.aim}`, reader && `Written for: ${reader}`, brief.useCase && `Their decision: ${brief.useCase}`].filter(Boolean).join('\n');
}

/** The prompt for "Suggest questions": the brief and the questions it has, asking for new ones only */
export function suggestPrompt(name: string, brief: Partial<Brief>, questions: string[]): string {
	return [
		`A researcher is studying: ${topicLine(name, brief).replace(/\n/g, '. ')}.`,
		brief.scope?.continents?.length ? `Places of interest: ${brief.scope.continents.join(', ')}.` : '',
		questions.length ? `Questions they already have:\n${questions.map((q) => `- ${q}`).join('\n')}` : 'They have no questions yet.',
		`Suggest ${BRIEF_LIMITS.suggestions - 2} to ${BRIEF_LIMITS.suggestions} new research questions that would help, different from theirs. Each short (under 15 words), specific and answerable from documents.`,
		'Answer JSON {"questions": ["..."]}.',
	].filter(Boolean).join('\n');
}

/** The model's suggestions as clean, new questions (no repeats of theirs, no blanks) */
export function cleanSuggestions(raw: unknown, existing: string[]): string[] {
	const have = new Set(existing.map((q) => q.trim().toLowerCase()));
	const list = Array.isArray((raw as { questions?: unknown })?.questions) ? (raw as { questions: unknown[] }).questions : [];
	const out: string[] = [];
	for (const q of list) {
		if (typeof q !== 'string') continue;
		const text = q.trim().replace(/^[-*\d.\s]+/, '').slice(0, 200);
		if (text && !have.has(text.toLowerCase())) { have.add(text.toLowerCase()); out.push(text); }
	}
	return out.slice(0, BRIEF_LIMITS.suggestions);
}
