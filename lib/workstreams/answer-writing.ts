/** Writing a question's answer for the Report: the prompt, coverage facts, and cleaning the reply. Pure. */
import { asSource, DATA_RULE } from '@/lib/prompts/untrusted';

export type AnswerSource = { key: string; id: string; title: string; url: string | null; quote: string };
/** quote: the passage's own words the point rests on, checked to be there (answers written before this have none) */
export type AnswerPoint = { text: string; source: string | null; quote?: string | null };
export type WrittenAnswer = { short: string; points: AnswerPoint[]; gap: string | null };
export type SourceFacts = { title: string; continent: string | null; published: string | null };

/** What Lantern can tell from the sources' labels: places in scope with no source, how recent they are */
export function coverageNotes(sources: SourceFacts[], scopeContinents: string[], thisYear = new Date().getFullYear()): string[] {
	const notes: string[] = [];
	const have = new Set(sources.map((s) => s.continent).filter(Boolean));
	const missing = scopeContinents.filter((c) => !have.has(c));
	if (missing.length) notes.push(`No source covers ${missing.join(' or ')}, which the brief's scope includes.`);
	const years = sources.map((s) => Number(s.published?.slice(0, 4))).filter((y) => y > 1900);
	if (years.length && Math.max(...years) < thisYear - 1) notes.push(`The newest source is from ${Math.max(...years)}.`);
	if (sources.length === 1) notes.push('Everything rests on a single source.');
	return notes;
}

export function answerPrompt(question: string, topic: string, saved: string[], sources: AnswerSource[], notes: string[]): string {
	return [
		`Research topic: ${topic.replace(/\n/g, '. ')}`,
		`Question: ${question}`,
		saved.length ? `Earlier answers the researcher saved (use for direction, but cite only the passages):\n${saved.map((a) => asSource({ title: 'Saved answer' }, a.slice(0, 1500))).join('\n')}` : '',
		`Passages from the sources:\n${sources.map((s) => asSource({ id: s.key, title: s.title }, s.quote)).join('\n\n')}`,
		notes.length ? `Coverage facts: ${notes.join(' ')}` : '',
		DATA_RULE,
		'Write the answer for a report. Answer JSON {"short": "1-2 sentence direct answer", "points": [{"text": "one key finding, under 25 words", "source": "S1", "quote": "the words in that passage the point rests on, 5 to 30 words"}], "gap": "the single most important thing the sources do not cover, under 15 words"}.',
		'Give 2 to 4 points. Every point must come from a passage and name its source key. Do not invent figures. The gap may use the coverage facts.',
		'Copy each quote word for word from its passage: no paraphrase, no words added, no joining of separate sentences. A point whose quote is not in its passage loses its citation, so leave out any point you cannot quote.',
		'Never quote the saved answers: they are the researcher’s notes, not sources. Take each quote from the passage under the key you cite.',
		'Keep each point as narrow as its passage: keep its conditions, limits, scope words, names and figures, and do not widen a rule to cases the passage does not name.',
		`Keep the passage's force: where it says "should" or explains why, do not turn it into "must" or "is banned". When a recital (an explanation) and an article (the binding text) say the same thing, cite the article.`,
	].filter(Boolean).join('\n\n');
}

const QUOTE = { minWords: 4, maxChars: 400 } as const;
/** For matching only: lower case, one kind of quote mark and dash, single spaces */
const flat = (s: string) =>
	s.toLowerCase().replace(/[‘’‚‛′]/g, "'").replace(/[“”„‟″]/g, '"').replace(/[‐‑‒–—−]/g, '-').replace(/\s+/g, ' ').trim();

/**
 * The quote, without quote marks, ellipses or closing punctuation at its ends, when its passage holds it word for
 * word; otherwise null. Writers end a quote with a full stop where the law goes on with a comma or semicolon.
 */
export function foundQuote(quote: unknown, passage: string): string | null {
	if (typeof quote !== 'string') return null;
	const q = quote.replace(/^(\.\.\.|…|["'“”‘’\s])+/, '').replace(/(\.\.\.|…|["'“”‘’\s.,;:])+$/, '');
	if (q.split(/\s+/).length < QUOTE.minWords || q.length > QUOTE.maxChars) return null;
	return flat(passage).includes(flat(q)) ? q : null;
}

/** The model's reply as an answer: at most four points, cited only when the quote is really in the cited passage; null when unusable */
export function cleanAnswer(raw: Record<string, unknown>, sources: Pick<AnswerSource, 'key' | 'quote'>[]): WrittenAnswer | null {
	const short = typeof raw.short === 'string' ? raw.short.trim().slice(0, 600) : '';
	if (!short) return null;
	const points: AnswerPoint[] = (Array.isArray(raw.points) ? raw.points : [])
		.map((p) => (p && typeof p === 'object' ? (p as Record<string, unknown>) : {}))
		.filter((p) => typeof p.text === 'string' && p.text.trim())
		.map((p) => {
			const cited = sources.find((s) => s.key === p.source);
			const quote = cited ? foundQuote(p.quote, cited.quote) : null;
			return { text: String(p.text).trim().slice(0, 300), source: quote ? cited!.key : null, quote };
		})
		.slice(0, 4);
	const gap = typeof raw.gap === 'string' && raw.gap.trim() ? raw.gap.trim().slice(0, 200) : null;
	return { short, points, gap };
}

/** The answer as editable text: the short answer, then "- point [Source title]" lines, then the gap */
export function answerText(a: WrittenAnswer, sources: AnswerSource[]): string {
	const title = (key: string | null) => sources.find((s) => s.key === key)?.title;
	return [a.short, a.points.map((p) => `- ${p.text}${title(p.source) ? ` [${title(p.source)}]` : ''}`).join('\n'), a.gap ? `Gap: ${a.gap}` : ''].filter(Boolean).join('\n\n');
}
