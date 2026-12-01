'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { X } from 'lucide-react';

type Props = { id: string; name: string; dueOn?: string; questions: { id: string; text: string }[]; remove: string };

/** × on a question with nothing in it yet (no answers, nothing saved): takes it off the list */
export function RemoveQuestion({ id, name, dueOn, questions, remove }: Props) {
	const router = useRouter();
	const [busy, setBusy] = useState(false);
	const text = questions.find((q) => q.id === remove)?.text ?? '';
	async function go() {
		setBusy(true);
		const r = await fetch(`/api/workstreams/${id}`, {
			method: 'PATCH', headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ name, ...(dueOn && { dueOn }), questions: questions.filter((q) => q.id !== remove).map((q) => ({ id: q.id, text: q.text })) }),
		}).catch(() => null);
		setBusy(false);
		if (r?.ok) router.refresh();
	}
	return (
		<button type="button" onClick={() => void go()} disabled={busy} aria-label={`Remove “${text}”`} title="Remove this question (it has no answers yet)"
			className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50">
			<X className="size-3.5" aria-hidden />
		</button>
	);
}
