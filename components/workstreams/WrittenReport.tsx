'use client';

import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ReportItem, ReportSection } from '@/lib/workstreams/report-writing';
import type { SavedReport } from '@/lib/workstreams/written-report';
import type { ReportEdits } from '@/lib/contracts/workstreams';

type Props = { wsId: string; initial: SavedReport | null; answered: number; latestAnswerAt?: string | null; reader: string | null; decision: string | null };

const field = 'w-full rounded border border-border bg-background px-2 py-1 text-[13px]';
const draftOf = (r: SavedReport['report']): ReportEdits => ({
	summary: r.summary,
	sections: r.sections.map((s) => ({ items: s.items.map((it, at) => ({ at, text: it.text, ...(it.cells ? { cells: it.cells } : {}) })) })),
	gaps: r.gaps, next: r.next,
});

const label = 'mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground';
/** "Article 16: Obligations of providers…" → "Article 16" */
const shortTitle = (title: string) => title.split(':')[0].slice(0, 28);

/**
 * The workstream's report, written from its questions' answers (R4): who it's for, the summary, sections drawn
 * by kind, what it can't tell you and what to ask next. A source chip opens the claim's checked quote.
 */
export function WrittenReport({ wsId, initial, answered, latestAnswerAt, reader, decision }: Props) {
	const [saved, setSaved] = useState(initial);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	const [open, setOpen] = useState<string | null>(null);
	const [draft, setDraft] = useState<ReportEdits | null>(null);

	async function write() {
		if (saved?.report.edited && !window.confirm('This replaces your edits with a new report. Continue?')) return;
		setBusy(true);
		setError('');
		const r = await fetch(`/api/workstreams/${wsId}/written-report`, { method: 'POST' }).catch(() => null);
		const body = await r?.json().catch(() => null);
		if (r?.ok && body?.saved) setSaved(body.saved);
		else setError(body?.error ?? 'Couldn’t write the report. Try again');
		setBusy(false);
	}

	async function saveEdits() {
		setBusy(true);
		setError('');
		const r = await fetch(`/api/workstreams/${wsId}/written-report`, { method: 'PUT', body: JSON.stringify(draft) }).catch(() => null);
		const body = await r?.json().catch(() => null);
		if (r?.ok && body?.saved) { setSaved(body.saved); setDraft(null); }
		else setError(body?.error ?? 'Couldn’t save the changes. Try again');
		setBusy(false);
	}

	const report = saved?.report;
	const stale = saved && latestAnswerAt && new Date(latestAnswerAt) > new Date(saved.writtenAt);
	const remove = (name: string, onClick: () => void) => (
		<button type="button" aria-label={`Remove: ${name}`} onClick={onClick} className="px-1 text-muted-foreground hover:text-destructive">✕</button>
	);
	const lines = (key: 'gaps' | 'next', heading: string) => draft && (
		<div><h3 className={label}>{heading}</h3>
			{draft[key].map((g, i) => (
				<div key={i} className="mb-1 flex gap-1">
					<input aria-label={`${heading} ${i + 1}`} className={field} value={g} onChange={(e) => setDraft({ ...draft, [key]: draft[key].map((x, j) => (j === i ? e.target.value : x)) })} />
					{remove(report?.[key][i] ?? g, () => setDraft({ ...draft, [key]: draft[key].filter((_, j) => j !== i) }))}
				</div>
			))}</div>
	);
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

	const editor = draft && report && (
		<div className="mt-4 space-y-5">
			<div><h3 className={label}>In short</h3>
				<textarea aria-label="Summary" rows={3} className={field} value={draft.summary} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} /></div>
			{report.sections.map((s, si) => {
				const items = draft.sections[si].items;
				const setItems = (next: typeof items) => setDraft({ ...draft, sections: draft.sections.map((x, j) => (j === si ? { items: next } : x)) });
				const change = (i: number, patch: Partial<(typeof items)[number]>) => setItems(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
				return (
					<div key={si}><h3 className={label}>{s.heading}</h3>
						{items.map((it, i) => (
							<div key={it.at} className="mb-1 flex items-center gap-1">
								{it.cells
									? it.cells.map((c, ci) => <input key={ci} aria-label={`${s.heading} line ${i + 1}, ${s.columns?.[ci] ?? `cell ${ci + 1}`}`} className={field} value={c} onChange={(e) => change(i, { cells: it.cells!.map((x, k) => (k === ci ? e.target.value : x)) })} />)
									: <input aria-label={`${s.heading} line ${i + 1}`} className={field} value={it.text} onChange={(e) => change(i, { text: e.target.value })} />}
								{chip(s.items[it.at], `${si}-${it.at}`)}
								{remove(s.items[it.at].text, () => setItems(items.filter((_, j) => j !== i)))}
							</div>
						))}</div>
				);
			})}
			{lines('gaps', 'What this report can’t tell you')}
			{lines('next', 'Suggested next steps')}
			<div className="flex justify-end gap-2">
				<Button size="sm" variant="outline" onClick={() => setDraft(null)}>Cancel</Button>
				<Button size="sm" disabled={busy} onClick={() => void saveEdits()}>{busy ? 'Saving…' : 'Save changes'}</Button>
			</div>
		</div>
	);

	return (
		<section aria-label="Written report" className="rounded-xl border border-border bg-card p-5 text-sm leading-relaxed">
			<div className="flex flex-wrap items-baseline gap-2">
				<h2 className="text-base font-semibold">Report</h2>
				{(reader || decision) && <span className="text-[13px] text-muted-foreground">For: {[reader, decision].filter(Boolean).join(' · ')}</span>}
				{report && !draft && <Button size="sm" variant="outline" className="ml-auto" onClick={() => setDraft(draftOf(report))}>✎ Edit</Button>}
				<Button size="sm" variant={report ? 'outline' : 'default'} className={report && !draft ? '' : 'ml-auto'} hidden={Boolean(draft)} disabled={busy || answered === 0} onClick={() => void write()}>
					{!report && <Sparkles className="size-3.5" aria-hidden />}
					{busy ? 'Writing… reading the answers' : report ? '↻ Rewrite' : 'Write the report'}
				</Button>
			</div>
			{report && saved && (
				<p className="mt-1 text-xs text-muted-foreground">
					Written {new Date(saved.writtenAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · {report.sources.length} sources · {report.quoted} of {report.claims} claims cited{report.edited ? ' · edited' : ''}
				</p>
			)}
			{!report && (
				<p className="mt-1.5 text-[13px] text-muted-foreground">
					{answered === 0 ? 'Write at least one question’s answer below first. The report is written from them.' : `One report from the ${answered} written answer${answered === 1 ? '' : 's'} below, organised around what the reader must decide.`}
				</p>
			)}
			{stale && !draft && <p className="mt-1.5 text-xs text-warn"><span aria-hidden>⚠ </span>Some answers changed since this report was written. Rewrite to include them.</p>}
			{error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
			{editor}
			{report && !draft && (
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
