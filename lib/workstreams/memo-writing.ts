/**
 * The workstream's report as a memo for its reader, written by the AI in Markdown so it renders anywhere.
 * Pure: safe to import anywhere.
 *
 * The AI cites the answer points it rests on as [P3]. Lantern swaps each one whose point has a checked quote
 * for a token {{c1}} that lends the claim that quote, and drops the rest, so the memo never quotes on its own.
 */
import { asSource, DATA_RULE } from '@/lib/prompts/untrusted';
import type { Cite, ReportDoc, ReportInput } from './report-writing';

export const MEMO_LIMITS = { chars: 12_000 } as const;
export type MemoCite = { key: string; source: string; quote: string };
/** claims and quoted: how many lines say something, and how many carry a checked quote; edited: a person changed it */
export type Memo = { format: 'memo'; markdown: string; cites: MemoCite[]; sources: ReportDoc[]; claims: number; quoted: number; edited?: boolean };

export const isMemo = (report: unknown): report is Memo => (report as Memo | null)?.format === 'memo';

export function memoPrompt(topic: string, inputs: ReportInput[]): string {
	const answer = (a: ReportInput, i: number) => [
		`Question ${i + 1}: ${a.question}`, `In short: ${a.short}`,
		...a.points.map((p) => `- [${p.id}] ${p.text}${p.cited ? ' (cited)' : ''}`),
		a.gap ? `Gap: ${a.gap}` : '',
	].filter(Boolean).join('\n');
	return [
		`Research topic: ${topic.replace(/\n/g, '. ')}`,
		`The researcher's answers, question by question:\n${inputs.map((a, i) => asSource({ title: `Answer ${i + 1}` }, answer(a, i))).join('\n\n')}`,
		DATA_RULE,
		'Write a memo for the reader named in the topic, from these answers only, so they can make their decision. Answer JSON {"markdown": "the memo"}.',
		'The memo, in Markdown: a "# " title that states the answer; "**Bottom line:**" in 2 to 3 sentences; what you recommend; then "## " sections organised around the decision, not question by question (use a table to compare things, a "- [ ]" checklist for steps to take, a dated list for deadlines); "## What this can’t tell you"; "## Questions to research next". Short sentences, plain words, no HTML, no links.',
		'After each claim, write the answer point it rests on, like [P3], preferring points marked (cited): only those give the reader a source. Say no more than that point says: keep its conditions, limits and force ("should" stays "should"). Leave out claims no point supports.',
	].join('\n\n');
}

const TOKEN = /\{\{(c\d+)\}\}/g;
const stripHtml = (md: string) => md.replace(/<\/?[a-z][^>]*>/gi, '');

/** Lines that say something: not headings, blank lines, table rules or table headers */
function tally(memo: Omit<Memo, 'claims' | 'quoted'>): Memo {
	const lines = memo.markdown.split('\n');
	const rule = (l = '') => /^\s*\|?\s*:?-{3,}/.test(l);
	const claims = lines.filter((l, i) => l.trim() && !/^\s*#/.test(l) && !rule(l) && !rule(lines[i + 1]));
	const used = new Set([...memo.markdown.matchAll(TOKEN)].map((m) => m[1]));
	const cites = memo.cites.filter((c) => used.has(c.key));
	const sources = memo.sources.filter((s) => cites.some((c) => c.source === s.key));
	return { ...memo, cites, sources, claims: claims.length, quoted: claims.filter((l) => /\{\{c\d+\}\}/.test(l)).length };
}

/** The model's memo, checked: no HTML, links or made-up tokens, claims cited only through a cited point; null when unusable */
export function cleanMemo(raw: Record<string, unknown>, cites: Map<string, Cite>): Memo | null {
	let md = typeof raw.markdown === 'string' ? raw.markdown : '';
	md = stripHtml(md).replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\{\{[^}]*\}\}/g, '').trim();
	if (!/^#\s/m.test(md)) return null;
	const sources: ReportDoc[] = [];
	const memoCites: MemoCite[] = [];
	const keyFor = (doc: Cite['doc']) => (sources.find((s) => s.id === doc.id) ?? (sources.push({ key: `D${sources.length + 1}`, ...doc }), sources[sources.length - 1])).key;
	md = md.replace(/ ?\[(P\d+(?:\s*,\s*P\d+)*)\]/gi, (_, ids: string) => ids.split(',').map((p) => cites.get(p.trim().toUpperCase())).filter(Boolean)
		.map((c) => { const key = `c${memoCites.length + 1}`; memoCites.push({ key, source: keyFor(c!.doc), quote: c!.quote }); return ` {{${key}}}`; }).join(''));
	return tally({ format: 'memo', markdown: md.slice(0, MEMO_LIMITS.chars), cites: memoCites, sources });
}

/** The researcher's edit: their Markdown, keeping only the tokens the memo already had, so an edit can't invent a citation */
export function applyMemoEdit(memo: Memo, markdown: string): Memo {
	const md = stripHtml(markdown).replace(TOKEN, (m, key: string) => (memo.cites.some((c) => c.key === key) ? m : '')).slice(0, MEMO_LIMITS.chars);
	return { ...tally({ ...memo, markdown: md }), edited: true };
}

/** The memo to copy or download: each token a numbered footnote with its quote and document */
export function memoToMarkdownFile(memo: Memo): string {
	const notes: string[] = [];
	const body = memo.markdown.replace(TOKEN, (_, key: string) => {
		const cite = memo.cites.find((c) => c.key === key);
		const doc = cite && memo.sources.find((s) => s.key === cite.source);
		if (!cite || !doc) return '';
		const note = `“${cite.quote}”. ${doc.title}${doc.url ? `, ${doc.url}` : ''}`;
		if (!notes.includes(note)) notes.push(note);
		return `[^${notes.indexOf(note) + 1}]`;
	});
	return notes.length ? `${body}\n\n---\n\n${notes.map((n, i) => `[^${i + 1}]: ${n}`).join('\n')}\n` : `${body}\n`;
}
