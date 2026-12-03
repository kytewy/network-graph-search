/**
 * The workstream's report: written by the AI as data (sections of points, tables, checklists and timelines)
 * from the questions' written answers, then drawn by Lantern's own template. Pure: safe to import anywhere.
 *
 * Each claim names the answer point it rests on (P1, P2…). Lantern lends it that point's source and quote,
 * which were checked word for word when the answer was written, so the report never quotes on its own.
 */
import type { ReportEdits } from '@/lib/contracts/workstreams';
import { asSource, DATA_RULE } from '@/lib/prompts/untrusted';

export const REPORT_LIMITS = { sections: 8, items: 12, cells: 5, text: 400, list: 5 } as const;
export const SECTION_KINDS = ['points', 'table', 'checklist', 'timeline'] as const;
export type SectionKind = (typeof SECTION_KINDS)[number];

/** A claim: its source (a document key) and the checked words it rests on; both null when it rests on none */
export type ReportItem = { text: string; source: string | null; quote: string | null; cells?: string[]; date?: string };
export type ReportSection = { heading: string; kind: SectionKind; columns?: string[]; items: ReportItem[] };
export type ReportDoc = { key: string; id: string; title: string; url: string | null };
/** claims and quoted: how many claims there are, and how many carry a checked quote; edited: a person changed the wording */
export type WrittenReport = { summary: string; sections: ReportSection[]; gaps: string[]; next: string[]; sources: ReportDoc[]; claims: number; quoted: number; edited?: boolean };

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

export function reportPrompt(topic: string, inputs: ReportInput[]): string {
	const answer = (a: ReportInput, i: number) => [
		`Question ${i + 1}: ${a.question}`, `In short: ${a.short}`,
		...a.points.map((p) => `- [${p.id}] ${p.text}${p.cited ? ' (cited)' : ''}`),
		a.gap ? `Gap: ${a.gap}` : '',
	].filter(Boolean).join('\n');
	return [
		`Research topic: ${topic.replace(/\n/g, '. ')}`,
		`The researcher's answers, question by question:\n${inputs.map((a, i) => asSource({ title: `Answer ${i + 1}` }, answer(a, i))).join('\n\n')}`,
		DATA_RULE,
		'Write one report for the reader named in the topic, from these answers only. Answer JSON {"summary": "3 to 4 sentences that answer the topic directly", "sections": [{"heading": "short heading", "kind": "points | table | checklist | timeline", "columns": ["table only: column names"], "items": [{"text": "one claim, under 30 words", "cells": ["table only: one per column"], "date": "timeline only, e.g. 2 August 2026", "from": "P1"}]}], "gaps": ["what the answers do not cover, under 15 words each"], "next": ["a question worth researching next"]}.',
		'Give 3 to 6 sections, organised around what the reader must decide, not question by question. Use a table to compare things (products, options, places), a checklist for steps to take, a timeline for dates, points for the rest.',
		'Every item, table rows included, names in "from" the one answer point it rests on, preferring points marked (cited): only those give the reader a source. Say no more than that point says: keep its conditions, limits and force ("should" stays "should"). Leave out claims no point supports.',
	].join('\n\n');
}

const str = (v: unknown, max: number = REPORT_LIMITS.text) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const strings = (v: unknown, max: number) => (Array.isArray(v) ? v.map((x) => str(x)).filter(Boolean).slice(0, max) : []);

/** The model's reply as a report: known kinds, capped sizes, claims cited only through a cited point; null when unusable */
export function cleanReport(raw: Record<string, unknown>, cites: Map<string, Cite>): WrittenReport | null {
	const summary = str(raw.summary, 1_200);
	if (!summary) return null;
	const sources: ReportDoc[] = [];
	const keyFor = (doc: Cite['doc']) => (sources.find((s) => s.id === doc.id) ?? (sources.push({ key: `D${sources.length + 1}`, ...doc }), sources[sources.length - 1])).key;
	const sections: ReportSection[] = [];
	for (const s of Array.isArray(raw.sections) ? raw.sections : []) {
		const section = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
		const heading = str(section.heading, 120);
		const kind = (SECTION_KINDS as readonly string[]).includes(section.kind as string) ? (section.kind as SectionKind) : 'points';
		if (!heading) continue;
		const items: ReportItem[] = [];
		for (const it of Array.isArray(section.items) ? section.items : []) {
			const item = (it && typeof it === 'object' ? it : {}) as Record<string, unknown>;
			const cells = kind === 'table' ? strings(item.cells, REPORT_LIMITS.cells) : [];
			const text = str(item.text) || cells.join(' · ');
			if (!text) continue;
			const cite = cites.get(str(item.from, 10).toUpperCase());
			const date = kind === 'timeline' ? str(item.date, 40) : '';
			items.push({ text, source: cite ? keyFor(cite.doc) : null, quote: cite?.quote ?? null, ...(cells.length ? { cells } : {}), ...(date ? { date } : {}) });
			if (items.length === REPORT_LIMITS.items) break;
		}
		if (!items.length) continue;
		const columns = kind === 'table' ? strings(section.columns, REPORT_LIMITS.cells) : [];
		sections.push({ heading, kind, ...(columns.length ? { columns } : {}), items });
		if (sections.length === REPORT_LIMITS.sections) break;
	}
	const all = sections.flatMap((s) => s.items);
	return { summary, sections, gaps: strings(raw.gaps, REPORT_LIMITS.list), next: strings(raw.next, REPORT_LIMITS.list), sources, claims: all.length, quoted: all.filter((i) => i.quote).length };
}

/**
 * The researcher's edits applied to the saved report. Edits carry only wording and the position of each line kept;
 * every kept claim keeps its own source and checked quote, so an edit can't invent a citation.
 */
export function applyReportEdits(report: WrittenReport, edits: ReportEdits): WrittenReport {
	const sections: ReportSection[] = [];
	report.sections.forEach((s, si) => {
		const kept = edits.sections[si]?.items ?? [];
		const items = kept.flatMap(({ at, text, cells }) => {
			const was = s.items[at];
			if (!was) return [];
			const newCells = s.kind === 'table' && cells?.length ? cells : undefined;
			return [{ ...was, text: newCells ? newCells.join(' · ') : text, ...(newCells ? { cells: newCells } : {}) }];
		});
		if (items.length) sections.push({ ...s, items });
	});
	const all = sections.flatMap((s) => s.items);
	const sources = report.sources.filter((d) => all.some((i) => i.source === d.key));
	return { ...report, summary: edits.summary, sections, gaps: edits.gaps, next: edits.next, sources, claims: all.length, quoted: all.filter((i) => i.quote).length, edited: true };
}
