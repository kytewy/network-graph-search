'use client';

import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ReportItem, ReportSection } from '@/lib/workstreams/report-writing';
import type { SavedReport } from '@/lib/workstreams/written-report';

type Props = { wsId: string; initial: SavedReport | null; answered: number; reader: string | null; decision: string | null };

const label = 'mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground';
/** "Article 16: Obligations of providers…" → "Article 16" */
const shortTitle = (title: string) => title.split(':')[0].slice(0, 28);

/**
 * The workstream's report, written from its questions' answers (R4): who it's for, the summary, sections drawn
 * by kind, what it can't tell you and what to ask next. A source chip opens the claim's checked quote.
 */
export function WrittenReport({ wsId, initial, answered, reader, decision }: Props) {
	const [saved, setSaved] = useState(initial);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	const [open, setOpen] = useState<string | null>(null);

	async function write() {
		setBusy(true);
		setError('');
		const r = await fetch(`/api/workstreams/${wsId}/written-report`, { method: 'POST' }).catch(() => null);
		const body = await r?.json().catch(() => null);
		if (r?.ok && body?.saved) setSaved(body.saved);
		else setError(body?.error ?? 'Couldn’t write the report. Try again');
		setBusy(false);
	}

	const report = saved?.report;
	const doc = (key: string | null) => report?.sources.find((s) => s.key === key);
	const chip = (item: ReportItem, at: string) => {
		const d = doc(item.source);
		return d && (
			<button type="button" onClick={() => setOpen(open === at ? null : at)} aria-expanded={open === at} title="Show the quote"
				className="ml-1 rounded bg-muted px-1.5 text-[11px] text-muted-foreground hover:text-primary">{shortTitle(d.title)}</button>
		);
	};
	const quote = (item: ReportItem, at: string) => {
		const d = doc(item.source);
		return open === at && d && item.quote && (
			<blockquote className="mt-1 border-l-2 border-primary/40 pl-3 text-[13px] text-muted-foreground">
				{`“${item.quote}”`} {d.url ? <a href={d.url} target="_blank" rel="noreferrer" className="text-primary hover:underline">{d.title.slice(0, 60)} ↗</a> : <span>{d.title.slice(0, 60)}</span>}
			</blockquote>
		);
	};
	const section = (s: ReportSection, si: number) => {
		const at = (i: number) => `${si}-${i}`;
		if (s.kind === 'table') return (
			<div className="overflow-x-auto">
				<table className="w-full text-left text-[13px]">
					{s.columns && <thead><tr className="border-b border-border">{s.columns.map((c) => <th key={c} className="py-1.5 pr-3 font-medium">{c}</th>)}<th className="w-0" /></tr></thead>}
					<tbody>
						{s.items.map((item, i) => (
							<tr key={i} className="border-b border-border align-top last:border-0">
								{(item.cells ?? [item.text]).map((c, j) => <td key={j} className="py-1.5 pr-3">{c}</td>)}
								<td className="py-1.5">{chip(item, at(i))}{quote(item, at(i))}</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
		);
		if (s.kind === 'timeline') return (
			<ol className="space-y-2 border-l-2 border-primary/30 pl-4">
				{s.items.map((item, i) => (
					<li key={i}>
						{item.date && <span className="mr-2 font-medium">{item.date}</span>}
						{item.text}{chip(item, at(i))}{quote(item, at(i))}
					</li>
				))}
			</ol>
		);
		return (
			<ul aria-label={s.heading} className={s.kind === 'checklist' ? 'space-y-1' : 'ml-5 list-disc space-y-1'}>
				{s.items.map((item, i) => (
					<li key={i}>
						{s.kind === 'checklist' && <span aria-hidden className="mr-2 text-muted-foreground">☐</span>}
						{item.text}{chip(item, at(i))}{quote(item, at(i))}
					</li>
				))}
			</ul>
		);
	};

	return (
		<section aria-label="Written report" className="rounded-xl border border-border bg-card p-5 text-sm leading-relaxed">
			<div className="flex flex-wrap items-baseline gap-2">
				<h2 className="text-base font-semibold">Report</h2>
				{(reader || decision) && <span className="text-[13px] text-muted-foreground">For: {[reader, decision].filter(Boolean).join(' · ')}</span>}
				<Button size="sm" variant={report ? 'outline' : 'default'} className="ml-auto" disabled={busy || answered === 0} onClick={() => void write()}>
					{!report && <Sparkles className="size-3.5" aria-hidden />}
					{busy ? 'Writing… reading the answers' : report ? '↻ Rewrite' : 'Write the report'}
				</Button>
			</div>
			{report && saved && (
				<p className="mt-1 text-xs text-muted-foreground">
					Written {new Date(saved.writtenAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · {report.sources.length} sources · {report.quoted} of {report.claims} claims cited
				</p>
			)}
			{!report && (
				<p className="mt-1.5 text-[13px] text-muted-foreground">
					{answered === 0 ? 'Write at least one question’s answer below first. The report is written from them.' : `One report from the ${answered} written answer${answered === 1 ? '' : 's'} below, organised around what the reader must decide.`}
				</p>
			)}
			{error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
			{report && (
				<div className="mt-4 space-y-5">
					<div><h3 className={label}>In short</h3><p>{report.summary}</p></div>
					{report.sections.map((s, si) => <div key={si}><h3 className={label}>{s.heading}</h3>{section(s, si)}</div>)}
					{report.gaps.length > 0 && (
						<div><h3 className={label}>What this report can’t tell you</h3>
							<ul className="space-y-1 text-warn">{report.gaps.map((g) => <li key={g}><span aria-hidden>⚠ </span>{g}</li>)}</ul></div>
					)}
					{report.next.length > 0 && (
						<div><h3 className={label}>Suggested next steps</h3>
							<ul className="space-y-1">{report.next.map((n) => <li key={n}><span aria-hidden>→ </span>{n}</li>)}</ul></div>
					)}
					{report.sources.length > 0 && (
						<div><h3 className={label}>Sources</h3>
							<ol className="list-decimal space-y-0.5 pl-5 text-[13px] text-muted-foreground">
								{report.sources.map((s) => <li key={s.key}>{s.url ? <a href={s.url} target="_blank" rel="noreferrer" className="hover:text-primary hover:underline">{s.title}</a> : s.title}</li>)}
							</ol></div>
					)}
				</div>
			)}
		</section>
	);
}
