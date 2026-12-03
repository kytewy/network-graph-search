'use client';

import { useState } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { memoToMarkdownFile } from '@/lib/workstreams/memo-writing';
import type { SavedMemo } from '@/lib/workstreams/written-report';

type Props = { wsId: string; initial: SavedMemo | null; answered: number; latestAnswerAt?: string | null; reader: string | null; decision: string | null };

/** "Article 16: Obligations of providers…" → "Article 16" (no brackets, so it can be a Markdown link's text) */
const shortTitle = (title: string) => title.split(':')[0].replace(/[[\]]/g, '').slice(0, 28);
const button = 'rounded border border-border px-2.5 py-1 text-xs hover:bg-muted';
const memoStyle = [
	'max-w-3xl space-y-3',
	'[&_h1]:text-2xl [&_h1]:font-bold [&_h1]:leading-tight [&_h2]:pt-2 [&_h2]:text-base [&_h2]:font-semibold',
	'[&_ul]:ml-5 [&_ul]:list-disc [&_ul]:space-y-1 [&_ol]:ml-5 [&_ol]:list-decimal [&_.contains-task-list]:ml-0 [&_.contains-task-list]:list-none [&_input]:mr-2',
	'[&_table]:w-full [&_table]:text-left [&_table]:text-[13px] [&_th]:py-1.5 [&_th]:pr-3 [&_th]:font-medium [&_td]:py-1.5 [&_td]:pr-3 [&_td]:align-top [&_tr]:border-b [&_tr]:border-border',
].join(' ');

/**
 * The workstream's report (R4): a memo for its reader, written by the AI in Markdown from the questions' answers.
 * Each source chip opens the checked quote its claim rests on. It can be edited, copied or downloaded as Markdown.
 */
export function WrittenReport({ wsId, initial, answered, latestAnswerAt, reader, decision }: Props) {
	const [saved, setSaved] = useState(initial);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	const [open, setOpen] = useState<string | null>(null);
	const [draft, setDraft] = useState<string | null>(null);
	const [copied, setCopied] = useState(false);

	async function send(init: RequestInit, failed: string) {
		setBusy(true);
		setError('');
		const r = await fetch(`/api/workstreams/${wsId}/written-report`, init).catch(() => null);
		const body = await r?.json().catch(() => null);
		if (r?.ok && body?.saved) { setSaved(body.saved); setDraft(null); }
		else setError(body?.error ?? failed);
		setBusy(false);
	}
	const write = () => {
		if (saved?.report.edited && !window.confirm('This replaces your edits with a new report. Continue?')) return;
		void send({ method: 'POST' }, 'Couldn’t write the report. Try again');
	};

	const memo = saved?.report;
	const stale = saved && latestAnswerAt && new Date(latestAnswerAt) > new Date(saved.writtenAt);
	const docOf = (key: string) => {
		const cite = memo?.cites.find((c) => c.key === key);
		const doc = cite && memo?.sources.find((s) => s.key === cite.source);
		return cite && doc ? { cite, doc } : null;
	};
	// Each {{c1}} becomes a link to #cite-c1 that the template draws as a chip; any other link is plain text
	const shown = memo?.markdown.replace(/\{\{(c\d+)\}\}/g, (_, key: string) => {
		const found = docOf(key);
		return found ? `[${shortTitle(found.doc.title)}](#cite-${key})` : '';
	});
	const components: Components = {
		a: ({ href, children }) => {
			const found = href?.startsWith('#cite-') ? docOf(href.slice(6)) : null;
			if (!found) return <span>{children}</span>;
			const key = found.cite.key;
			return (
				<span>
					<button type="button" onClick={() => setOpen(open === key ? null : key)} aria-expanded={open === key} title="Show the quote"
						className="mx-0.5 rounded bg-muted px-1.5 text-[11px] text-muted-foreground hover:text-primary">{children}</button>
					{open === key && (
						<span className="mt-1 block border-l-2 border-primary/40 pl-3 text-[13px] text-muted-foreground">
							{`“${found.cite.quote}”`}{' '}
							{found.doc.url ? <a href={found.doc.url} target="_blank" rel="noreferrer" className="text-primary hover:underline">{found.doc.title.slice(0, 60)} ↗</a> : found.doc.title.slice(0, 60)}
						</span>
					)}
				</span>
			);
		},
		img: ({ alt }) => <span>{alt}</span>,
	};

	const file = () => (memo ? memoToMarkdownFile(memo) : '');
	async function copy() {
		const ok = await navigator.clipboard.writeText(file()).then(() => true, () => false);
		if (!ok) return setError('Couldn’t copy. Try Download .md');
		setCopied(true);
		setTimeout(() => setCopied(false), 2000);
	}
	function download() {
		const name = (memo?.markdown.match(/^#\s+(.+)$/m)?.[1] ?? 'report').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
		const url = URL.createObjectURL(new Blob([file()], { type: 'text/markdown' }));
		const a = Object.assign(document.createElement('a'), { href: url, download: `${name || 'report'}.md` });
		a.click();
		URL.revokeObjectURL(url);
	}

	return (
		<section aria-label="Written report" className="rounded-xl border border-border bg-card p-5 text-sm leading-relaxed">
			<div className="flex flex-wrap items-center gap-2">
				<h2 className="text-base font-semibold">Report</h2>
				{(reader || decision) && <span className="text-[13px] text-muted-foreground">For: {[reader, decision].filter(Boolean).join(' · ')}</span>}
				<div className="ml-auto flex flex-wrap gap-1.5">
					{memo && draft === null && (
						<>
							<button type="button" className={button} onClick={() => void copy()}>{copied ? 'Copied' : 'Copy Markdown'}</button>
							<button type="button" className={button} onClick={download}>Download .md</button>
							<button type="button" className={button} onClick={() => setDraft(memo.markdown)}>✎ Edit</button>
						</>
					)}
					{draft === null && (
						<Button size="sm" variant={memo ? 'outline' : 'default'} disabled={busy || answered === 0} onClick={write}>
							{!memo && <Sparkles className="size-3.5" aria-hidden />}
							{busy ? 'Writing… reading the answers' : memo ? '↻ Rewrite' : 'Write the report'}
						</Button>
					)}
				</div>
			</div>
			{memo && saved && (
				<p className="mt-1 text-xs text-muted-foreground">
					Written {new Date(saved.writtenAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · {memo.sources.length} sources · {memo.quoted} of {memo.claims} claims cited{memo.edited ? ' · edited' : ''}
				</p>
			)}
			{!memo && (
				<p className="mt-1.5 text-[13px] text-muted-foreground">
					{answered === 0 ? 'Write at least one question’s answer below first. The report is written from them.' : `One memo from the ${answered} written answer${answered === 1 ? '' : 's'} below, for the reader and their decision.`}
				</p>
			)}
			{stale && draft === null && <p className="mt-1.5 text-xs text-warn"><span aria-hidden>⚠ </span>Some answers changed since this report was written. Rewrite to include them.</p>}
			{error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
			{draft !== null && (
				<div className="mt-4 space-y-2">
					<label htmlFor="memo-markdown" className="block text-xs text-muted-foreground">
						The memo, in Markdown. Keep the <code className="rounded bg-muted px-1">{'{{c3}}'}</code> marks to keep a claim’s source; a mark you add yourself is removed when you save.
					</label>
					<textarea id="memo-markdown" rows={24} value={draft} onChange={(e) => setDraft(e.target.value)}
						className="w-full rounded-lg border border-border bg-background p-3 font-mono text-[12.5px] leading-relaxed" />
					<div className="flex justify-end gap-2">
						<Button size="sm" variant="outline" onClick={() => setDraft(null)}>Cancel</Button>
						<Button size="sm" disabled={busy || !draft.trim()} onClick={() => void send({ method: 'PUT', body: JSON.stringify({ markdown: draft }) }, 'Couldn’t save the changes. Try again')}>
							{busy ? 'Saving…' : 'Save changes'}
						</Button>
					</div>
				</div>
			)}
			{memo && draft === null && (
				<>
					<article className={`mt-4 ${memoStyle}`}>
						<ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>{shown}</ReactMarkdown>
					</article>
					{memo.sources.length > 0 && (
						<div className="mt-5 border-t border-border pt-3">
							<h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Sources</h3>
							<ol className="list-decimal space-y-0.5 pl-5 text-[13px] text-muted-foreground">
								{memo.sources.map((s) => <li key={s.key}>{s.url ? <a href={s.url} target="_blank" rel="noreferrer" className="hover:text-primary hover:underline">{s.title}</a> : s.title}</li>)}
							</ol>
						</div>
					)}
				</>
			)}
		</section>
	);
}
