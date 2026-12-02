'use client';

import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CONTROL } from '@/components/ui/control';
import { answerText, type AnswerPoint, type AnswerSource } from '@/lib/workstreams/answer-writing';

export type Answer = { short: string; points: AnswerPoint[]; gap: string | null; sources: AnswerSource[]; editedText: string | null };
type Props = { wsId: string; questionId: string; question: string; number: number; savedCount: number; initial: Answer | null; exploreHref: string; children?: React.ReactNode };

const chip = (tone: 'draft' | 'edited' | 'open') =>
	`shrink-0 rounded-full px-2 text-[11px] ${tone === 'draft' ? 'bg-primary-soft text-primary' : tone === 'edited' ? 'bg-ok/10 text-ok' : 'bg-muted text-muted-foreground'}`;

/** Edited text as written: paragraphs, "- " lines as points, "[Source]" as a tag */
function EditedText({ text }: { text: string }) {
	return (
		<div className="space-y-2 leading-relaxed">
			{text.split(/\n{2,}/).map((block, i) => {
				const lines = block.split('\n');
				if (lines.every((l) => l.startsWith('- '))) return <ul key={i} className="ml-5 list-disc">{lines.map((l, j) => <li key={j}>{l.slice(2)}</li>)}</ul>;
				return <p key={i} className={block.startsWith('Gap:') ? 'text-xs text-warn' : ''}>{block}</p>;
			})}
		</div>
	);
}

/**
 * One question in the Report: its written answer (In short, key points tagged with their source, the gap),
 * written by the AI from the sources behind its saved answers, and editable by hand.
 */
export function ReportAnswer({ wsId, questionId, question, number, savedCount, initial, exploreHref, children }: Props) {
	const [answer, setAnswer] = useState(initial);
	const [busy, setBusy] = useState(false);
	const [editing, setEditing] = useState<string | null>(null);
	/** The point whose passage is open */
	const [open, setOpen] = useState<number | null>(null);
	const [confirm, setConfirm] = useState(false);
	const [error, setError] = useState('');

	async function write() {
		setBusy(true); setError(''); setConfirm(false);
		const r = await fetch(`/api/workstreams/${wsId}/answers`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ questionId }) }).catch(() => null);
		const body = await r?.json().catch(() => null);
		setBusy(false);
		if (!r?.ok) return setError(body?.error ?? 'Couldn’t write the answer');
		setAnswer(body);
	}
	async function saveEdit() {
		if (editing === null || !answer) return;
		const r = await fetch(`/api/workstreams/${wsId}/answers`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ questionId, text: editing }) }).catch(() => null);
		if (!r?.ok) return setError('Couldn’t save the edit');
		setAnswer({ ...answer, editedText: editing });
		setEditing(null);
	}

	const state = !savedCount && !answer ? 'none' : !answer ? 'ready' : answer.editedText ? 'edited' : 'draft';
	const label = { none: 'No answer yet', ready: 'Not written', draft: 'AI draft', edited: 'Edited' }[state];
	const tone = state === 'draft' ? 'draft' : state === 'edited' ? 'edited' : 'open';
	const source = (key: string | null) => answer?.sources.find((s) => s.key === key);
	const point = open === null ? undefined : answer?.points[open];
	const shown = point && source(point.source);

	return (
		<section aria-label={question} className="rounded-xl border border-border bg-card p-4 text-sm">
			<h2 className="flex items-baseline gap-2 font-medium">
				<span className="flex-1">{number}. {question}</span>
				<span className={chip(tone)}>{label}</span>
			</h2>
			{state === 'none' && <p className="mt-1.5 text-[13px] text-muted-foreground">Nothing saved for this question yet. Ask it in Explore and ★ save an answer, then write it up here.</p>}
			{state === 'ready' && <p className="mt-1.5 text-[13px] text-muted-foreground">{savedCount} saved answer{savedCount === 1 ? '' : 's'} to write it from.</p>}
			{answer && editing === null && (answer.editedText ? <div className="mt-2"><EditedText text={answer.editedText} /></div> : (
				<div className="mt-2 space-y-2 leading-relaxed">
					<p><span className="font-medium">In short:</span> {answer.short}</p>
					<ul className="ml-5 list-disc space-y-1">
						{answer.points.map((p, i) => (
							<li key={i}>
								{p.text}{' '}
								{source(p.source) && (
									<button type="button" onClick={() => setOpen(open === i ? null : i)} title="Show the passage"
										className="rounded bg-muted px-1.5 text-[11px] text-muted-foreground hover:text-primary">{source(p.source)!.title.slice(0, 40)}</button>
								)}
							</li>
						))}
					</ul>
					{shown && (
						<blockquote className="border-l-2 border-primary/40 pl-3 text-[13px] text-muted-foreground">
							{point?.quote ? `“${point.quote}”` : `${shown.quote.slice(0, 400)}…`} {shown.url && <a href={shown.url} target="_blank" rel="noreferrer" className="text-primary hover:underline">{shown.title.slice(0, 50)} ↗</a>}
						</blockquote>
					)}
					{answer.gap && <p className="text-xs text-warn">Gap: {answer.gap} · <a href={exploreHref} className="underline">search for this →</a></p>}
				</div>
			))}
			{editing !== null && <textarea value={editing} onChange={(e) => setEditing(e.target.value)} rows={8} aria-label="Edit the answer" className={`${CONTROL} mt-2 h-auto w-full resize-y px-3 py-2 leading-relaxed`} />}
			{error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
			<div className="mt-3 flex flex-wrap items-center gap-2">
				{state === 'none' && <Button asChild variant="outline" size="sm"><a href={exploreHref}>Ask it in Explore →</a></Button>}
				{state === 'ready' && <Button size="sm" onClick={() => void write()} disabled={busy}><Sparkles className="size-3.5" aria-hidden />{busy ? 'Writing… reading the sources' : 'Write the answer'}</Button>}
				{answer && editing === null && (
					<>
						<Button variant="outline" size="sm" onClick={() => setEditing(answer.editedText ?? answerText(answer, answer.sources))}>Edit</Button>
						{confirm ? (
							<span className="text-xs text-warn">This replaces your edits. <button type="button" className="underline" onClick={() => void write()}>Rewrite anyway</button></span>
						) : (
							<Button variant="outline" size="sm" disabled={busy} onClick={() => (answer.editedText ? setConfirm(true) : void write())}>{busy ? 'Rewriting…' : '↻ Rewrite'}</Button>
						)}
					</>
				)}
				{editing !== null && <><Button size="sm" onClick={() => void saveEdit()}>Save</Button><Button variant="ghost" size="sm" onClick={() => setEditing(null)}>Cancel</Button></>}
				{state !== 'none' && <a href={exploreHref} className="text-[13px] text-primary hover:underline">Open the chat →</a>}
				{answer && <span className="ml-auto text-xs text-muted-foreground">{answer.sources.length} sources</span>}
			</div>
			{/* Its saved answers, folded in */}
			{children}
		</section>
	);
}
