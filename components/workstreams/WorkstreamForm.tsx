'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { CONTROL } from '@/components/ui/control';
import { nameFromPurpose } from '@/lib/workstreams/steps';

export type WorkstreamFields = { name: string; goal?: string; dueOn?: string };

/**
 * A workstream's purpose, name and due date. The purpose comes first; the name fills in from it
 * (marked "from your purpose") until you type a name yourself.
 */
export function WorkstreamForm({ initial, submitLabel, busyLabel, onSubmit }: {
	initial?: Partial<WorkstreamFields>;
	submitLabel: string;
	busyLabel: string;
	onSubmit: (fields: WorkstreamFields) => Promise<void>;
}) {
	const [purpose, setPurpose] = useState(initial?.goal ?? '');
	const [name, setName] = useState(initial?.name ?? '');
	// The name follows the purpose until you change it
	const [ownName, setOwnName] = useState(Boolean(initial?.name));
	const [dueOn, setDueOn] = useState(initial?.dueOn ?? '');
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');
	const shownName = ownName ? name : nameFromPurpose(purpose) || name;

	async function submit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		if (!shownName.trim()) return setError('Give it a name, or write a purpose to name it from');
		setBusy(true);
		setError('');
		try {
			await onSubmit({ name: shownName.trim(), goal: purpose.trim() || undefined, dueOn: dueOn || undefined });
		} catch (err) {
			setError(err instanceof Error ? err.message : 'Something went wrong');
			setBusy(false);
		}
	}

	return (
		<form onSubmit={submit} className="space-y-3 text-sm">
			<label className="block space-y-1">
				<span className="text-xs font-medium">What are you trying to answer? <span className="font-normal text-muted-foreground">· optional</span></span>
				<textarea autoFocus value={purpose} onChange={(e) => setPurpose(e.target.value)} maxLength={500} rows={3}
					placeholder="Which AI rules bind our bank, and when, so I can brief the board on Friday"
					className="w-full rounded-lg border border-border bg-card px-3 py-2 text-[13px] outline-none focus:border-primary" />
				<span className="block text-xs text-muted-foreground">Try “What…? …so I can…”. The AI keeps every answer aimed at this.</span>
			</label>
			<label className="block space-y-1">
				<span className="text-xs font-medium">
					Name
					{!ownName && purpose.trim() && <span className="ml-1.5 rounded bg-primary-soft px-1.5 py-px text-[10px] font-normal text-primary">from your purpose</span>}
				</span>
				<input value={shownName} onChange={(e) => { setOwnName(true); setName(e.target.value); }} maxLength={120}
					placeholder="EU vs Canada: AI rules in banking" className={`${CONTROL} w-full px-3`} />
			</label>
			<label className="block space-y-1">
				<span className="text-xs font-medium">Due <span className="font-normal text-muted-foreground">· optional</span></span>
				<input type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} className={`${CONTROL} w-full px-3`} />
			</label>
			{error && <p role="alert" className="text-xs text-destructive">{error}</p>}
			<div className="flex justify-end"><Button type="submit" disabled={busy}>{busy ? busyLabel : submitLabel}</Button></div>
		</form>
	);
}
