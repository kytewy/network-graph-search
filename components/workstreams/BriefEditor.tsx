'use client';

import { useState } from 'react';
import { CONTROL } from '@/components/ui/control';
import type { Brief, BriefScope } from '@/lib/workstreams/brief';

const CONTINENTS = ['North America', 'Europe', 'Asia', 'Africa', 'South America', 'Oceania'];
const year = new Date().getFullYear();
/** Published: quick ranges (from, to), "2100-12" meaning until now */
const SINCE: [string, string[]][] = [['Any time', []], [`Since ${year - 3}`, [`${year - 3}-01`, '2100-12']], [`Since ${year - 1}`, [`${year - 1}-01`, '2100-12']]];
const pill = (on: boolean) => `rounded-full border px-2.5 py-1 text-xs ${on ? 'border-primary bg-primary-soft text-primary' : 'border-border hover:bg-accent/50'}`;

/**
 * The Brief's own part: what we're trying to answer, what it's for (both saved when you leave the box), and
 * the scope every search in Explore starts from. The AI reads the first two with every chat question.
 */
export function BriefEditor({ id, initial }: { id: string; initial: Brief }) {
	const [aim, setAim] = useState(initial.aim ?? '');
	const [useCase, setUseCase] = useState(initial.useCase ?? '');
	const [scope, setScope] = useState<BriefScope>(initial.scope ?? { continents: [], published: [] });
	const [status, setStatus] = useState('');

	async function save(part: Partial<{ aim: string; useCase: string; scope: BriefScope }>) {
		setStatus('Saving…');
		const r = await fetch(`/api/workstreams/${id}/brief`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(part) }).catch(() => null);
		setStatus(r?.ok ? 'Saved' : 'Couldn’t save. Try again');
	}
	const changeScope = (next: BriefScope) => { setScope(next); void save({ scope: next }); };
	const toggle = (c: string) => changeScope({ ...scope, continents: scope.continents.includes(c) ? scope.continents.filter((x) => x !== c) : [...scope.continents, c] });

	const box = `${CONTROL} h-auto w-full resize-y px-3 py-2 leading-relaxed`;
	return (
		<section aria-label="Brief" className="space-y-4 rounded-xl border border-border bg-card p-4 text-sm">
			<div className="flex items-baseline gap-2">
				<h2 className="font-medium">Brief</h2>
				<span className="text-xs text-muted-foreground">The AI reads this with every chat, so answers stay aimed at it</span>
				<span role="status" className="ml-auto text-xs text-muted-foreground">{status}</span>
			</div>
			<label className="block space-y-1">
				<span className="text-xs font-medium text-muted-foreground">What are we trying to answer?</span>
				<textarea rows={2} value={aim} maxLength={400} onChange={(e) => setAim(e.target.value)} onBlur={() => aim !== (initial.aim ?? '') && void save({ aim })}
					placeholder="How AI is changing K-12 teaching, and how Canada’s response compares with the US" className={box} />
			</label>
			<label className="block space-y-1">
				<span className="text-xs font-medium text-muted-foreground">What is it for?</span>
				<textarea rows={2} value={useCase} maxLength={400} onChange={(e) => setUseCase(e.target.value)} onBlur={() => useCase !== (initial.useCase ?? '') && void save({ useCase })}
					placeholder="A briefing for a ministry deciding whether to issue AI guidance for teachers" className={box} />
			</label>
			<div className="space-y-1.5">
				<span className="text-xs font-medium text-muted-foreground">Scope <span className="font-normal">· every search in Explore starts here</span></span>
				<div className="flex flex-wrap gap-1.5">
					{CONTINENTS.map((c) => <button key={c} type="button" aria-pressed={scope.continents.includes(c)} onClick={() => toggle(c)} className={pill(scope.continents.includes(c))}>{c}</button>)}
				</div>
				<div className="flex flex-wrap gap-1.5">
					{SINCE.map(([label, value]) => {
						const on = value.join() === scope.published.join();
						return <button key={label} type="button" aria-pressed={on} onClick={() => changeScope({ ...scope, published: value })} className={pill(on)}>{label}</button>;
					})}
				</div>
			</div>
		</section>
	);
}
