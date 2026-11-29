/** A workstream's five steps, in order (reading and analysing are one step: the chat does both). Safe in the browser. */
export const STEPS = [
	{ id: 'brief', label: 'Brief' },
	{ id: 'collect', label: 'Collect' },
	{ id: 'analyze', label: 'Analyze' },
	{ id: 'report', label: 'Report' },
	{ id: 'monitor', label: 'Monitor' },
] as const;

export type StepId = (typeof STEPS)[number]['id'];

/** "Collect · step 2 of 5" */
export function stepLine(step: StepId): string {
	const i = STEPS.findIndex((s) => s.id === step);
	return `${STEPS[i].label} · step ${i + 1} of ${STEPS.length}`;
}

/** "Due Dec 12", "Due today", "Overdue by 3 days", or null without a date */
export function dueLine(due: Date | null, now: Date = new Date()): string | null {
	if (!due) return null;
	const day = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
	const days = Math.round((day(due) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000);
	if (days === 0) return 'Due today';
	if (days < 0) return `Overdue by ${-days} day${days === -1 ? '' : 's'}`;
	return `Due ${due.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}`;
}

/**
 * A short name from a purpose: its first clause, without the "so I can…" part, about six words.
 * "Which AI rules bind our bank, and when, so I can brief the board" → "Which AI rules bind our bank"
 */
export function nameFromPurpose(purpose: string): string {
	const first = purpose.trim().split(/,|\bso (?:that )?(?:I|we) can\b|[.?!;:\n]/i)[0]?.trim() ?? '';
	const words = first.split(/\s+/).filter(Boolean).slice(0, 6).join(' ');
	return words ? words[0].toUpperCase() + words.slice(1) : '';
}

/** The later of two steps: work moves a workstream on, never back */
export const laterStep = (a: StepId, b: StepId): StepId => (STEPS.findIndex((s) => s.id === b) > STEPS.findIndex((s) => s.id === a) ? b : a);

/** Where the work itself has got to: documents in a chat → Collect; an answered question → Analyze */
export function stepFromWork(work: { documents: number; answered: number }): StepId {
	return work.answered > 0 ? 'analyze' : work.documents > 0 ? 'collect' : 'brief';
}
