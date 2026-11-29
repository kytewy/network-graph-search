'use client';

import { useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CONTROL } from '@/components/ui/control';

/** One question as edited: an id keeps an existing question's chat (and answers) */
export type EditedQuestion = { id?: string; text: string; answers?: number };
export type WorkstreamFields = { name: string; questions: EditedQuestion[]; dueOn?: string };

/**
 * A workstream: its name (the topic), the questions it's answering (each becomes a chat in Explore), and
 * an optional due date. Questions with answers can be reworded or moved, not removed.
 */
export function WorkstreamForm({ initial, submitLabel, busyLabel, onSubmit }: {
	initial?: Partial<WorkstreamFields>;
	submitLabel: string;
	busyLabel: string;
	onSubmit: (fields: WorkstreamFields) => Promise<void>;
}) {
	const [name, setName] = useState(initial?.name ?? '');
	const [questions, setQuestions] = useState<EditedQuestion[]>(initial?.questions?.length ? initial.questions : [{ text: '' }]);
	const [dueOn, setDueOn] = useState(initial?.dueOn ?? '');
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	const change = (i: number, q: Partial<EditedQuestion>) => setQuestions((list) => list.map((x, j) => (j === i ? { ...x, ...q } : x)));
	const move = (i: number, by: number) =>
		setQuestions((list) => {
			const next = [...list];
			[next[i], next[i + by]] = [next[i + by], next[i]];
			return next;
		});

	async function submit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		if (!name.trim()) return setError('Give it a name');
		setBusy(true);
		setError('');
		try {
			await onSubmit({ name: name.trim(), questions: questions.filter((q) => q.text.trim()).map(({ id, text }) => ({ id, text: text.trim() })), dueOn: dueOn || undefined });
		} catch (err) {
			setError(err instanceof Error ? err.message : 'Something went wrong');
			setBusy(false);
		}
	}

	return (
		<form onSubmit={submit} className="space-y-4 text-sm">
			<label className="block space-y-1">
				<span className="text-xs font-medium">Name</span>
				<input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder="AI in education" className={`${CONTROL} w-full px-3`} />
			</label>
			<fieldset className="space-y-1.5">
				<legend className="mb-1 text-xs font-medium">What questions are you answering? <span className="font-normal text-muted-foreground">· optional</span></legend>
				{questions.map((q, i) => (
					<div key={q.id ?? `new-${i}`} className="flex items-center gap-1.5">
						<span className="w-4 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{i + 1}</span>
						<input value={q.text} onChange={(e) => change(i, { text: e.target.value })} maxLength={500} aria-label={`Question ${i + 1}`}
							placeholder={i === 0 ? 'Which AI rules apply to schools?' : 'Another question'} className={`${CONTROL} min-w-0 flex-1 px-3`} />
						<button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move question ${i + 1} up`} className="rounded p-1 text-muted-foreground hover:text-foreground disabled:opacity-30">
							<ArrowUp className="h-3.5 w-3.5" />
						</button>
						<button type="button" onClick={() => move(i, 1)} disabled={i === questions.length - 1} aria-label={`Move question ${i + 1} down`} className="rounded p-1 text-muted-foreground hover:text-foreground disabled:opacity-30">
							<ArrowDown className="h-3.5 w-3.5" />
						</button>
						{q.answers ? (
							<span className="w-16 shrink-0 text-right text-[11px] text-ok">{q.answers} answer{q.answers === 1 ? '' : 's'}</span>
						) : (
							<button type="button" onClick={() => setQuestions((list) => list.filter((_, j) => j !== i))} aria-label={`Remove question ${i + 1}`} className="w-16 shrink-0 text-right text-muted-foreground hover:text-foreground">
								<X className="ml-auto h-3.5 w-3.5" />
							</button>
						)}
					</div>
				))}
				<button type="button" onClick={() => setQuestions((list) => [...list, { text: '' }])} className="ml-5 text-xs text-primary hover:underline">+ Add a question</button>
				<p className="ml-5 text-xs text-muted-foreground">Each becomes a chat in Explore, and the AI aims that chat’s answers at it.</p>
			</fieldset>
			<label className="block space-y-1">
				<span className="text-xs font-medium">Due <span className="font-normal text-muted-foreground">· optional</span></span>
				<input type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} className={`${CONTROL} w-full px-3`} />
			</label>
			{error && <p role="alert" className="text-xs text-destructive">{error}</p>}
			<div className="flex justify-end"><Button type="submit" disabled={busy}>{busy ? busyLabel : submitLabel}</Button></div>
		</form>
	);
}
