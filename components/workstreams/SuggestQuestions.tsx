'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';

type Props = { id: string; name: string; dueOn?: string; questions: { id: string; text: string }[] };

/** "✦ Suggest questions": a few new ones from the Brief; Add puts one at the end of the list */
export function SuggestQuestions({ id, name, dueOn, questions }: Props) {
	const router = useRouter();
	const [ideas, setIdeas] = useState<string[] | null>(null);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');

	async function suggest() {
		setBusy(true); setError('');
		const r = await fetch(`/api/workstreams/${id}/suggest`, { method: 'POST' }).catch(() => null);
		const body = await r?.json().catch(() => null);
		setBusy(false);
		if (!r?.ok) return setError(body?.error ?? 'Couldn’t suggest questions');
		setIdeas(body.questions);
		if (!body.questions.length) setError('No new questions to suggest. Try adding more to the Brief.');
	}

	async function add(text: string) {
		setIdeas((all) => all?.filter((q) => q !== text) ?? null);
		const r = await fetch(`/api/workstreams/${id}`, {
			method: 'PATCH', headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ name, ...(dueOn && { dueOn }), questions: [...questions.map((q) => ({ id: q.id, text: q.text })), { text }] }),
		}).catch(() => null);
		if (r?.ok) router.refresh(); else setError('Couldn’t add the question');
	}

	return (
		<div className="mt-2 space-y-1.5">
			<Button variant="outline" size="sm" onClick={() => void suggest()} disabled={busy}>
				<Sparkles className="size-3.5" aria-hidden />{busy ? 'Thinking…' : ideas ? 'Suggest more' : 'Suggest questions'}
			</Button>
			{error && <p role="status" className="text-xs text-muted-foreground">{error}</p>}
			{ideas?.map((q) => (
				<div key={q} className="flex items-center gap-2 rounded-lg border border-dashed border-primary/40 bg-primary-soft/40 px-3 py-1.5">
					<span className="flex-1 text-[13px]">{q}</span>
					<Button size="sm" variant="outline" onClick={() => void add(q)}>Add</Button>
				</div>
			))}
		</div>
	);
}
