/**
 * Gathers a workstream's written answers for its report memo (memo-writing.ts). Pure: safe to import anywhere.
 *
 * Every point is numbered P1, P2… across the answers. A point with a checked quote can lend it to the memo's
 * claims, which were checked word for word when the answer was written, so the memo never quotes on its own.
 */
export type ReportDoc = { key: string; id: string; title: string; url: string | null };

type StoredAnswer = {
	questionId: string; short: string; gap: string | null; editedText: string | null;
	points: { text: string; source: string | null; quote?: string | null }[];
	sources: { key: string; id: string; title: string; url: string | null }[];
};
export type ReportInput = { question: string; short: string; gap: string | null; points: { id: string; text: string; cited: boolean }[] };
/** What a point can lend a claim: its document and its checked quote */
export type Cite = { doc: Omit<ReportDoc, 'key'>; quote: string };

/** The answers in question order, every point numbered P1, P2… across them, and what each cited point can lend */
export function gatherReport(questions: { id: string; text: string }[], answers: StoredAnswer[]) {
	const inputs: ReportInput[] = [];
	const cites = new Map<string, Cite>();
	let n = 0;
	for (const q of questions) {
		const a = answers.find((x) => x.questionId === q.id);
		if (!a) continue;
		if (a.editedText) { inputs.push({ question: q.text, short: a.editedText, gap: null, points: [] }); continue; }
		const points = a.points.map((p) => {
			const id = `P${++n}`;
			const doc = a.sources.find((s) => s.key === p.source);
			if (doc && p.quote) cites.set(id, { doc: { id: doc.id, title: doc.title, url: doc.url }, quote: p.quote });
			return { id, text: p.text, cited: cites.has(id) };
		});
		inputs.push({ question: q.text, short: a.short, gap: a.gap, points });
	}
	return { inputs, cites };
}
