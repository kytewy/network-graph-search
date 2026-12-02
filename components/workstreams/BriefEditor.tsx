'use client';

import { useRef, useState } from 'react';
import { CONTROL } from '@/components/ui/control';
import { BRIEF_LIMITS, READERS, type Brief, type BriefScope } from '@/lib/workstreams/brief';

const CONTINENTS = ['North America', 'Europe', 'Asia', 'Africa', 'South America', 'Oceania'];
const year = new Date().getFullYear();
/** Published: quick ranges (from, to), "2100-12" meaning until now */
const SINCE: [string, string[]][] = [['Any time', []], [`Since ${year - 3}`, [`${year - 3}-01`, '2100-12']], [`Since ${year - 1}`, [`${year - 1}-01`, '2100-12']]];
const pill = (on: boolean) => `rounded-full border px-2.5 py-1 text-xs ${on ? 'border-primary bg-primary-soft text-primary' : 'border-border hover:bg-accent/50'}`;

/**
 * The Brief's own part: what we're trying to answer, who reads it, what they'll decide (boxes save when you
 * leave them), and the scope every search in Explore starts from. The AI reads the first three with every chat question.
 */
export function BriefEditor({ id, initial }: { id: string; initial: Brief }) {
	const [aim, setAim] = useState(initial.aim ?? '');
	const [reader, setReader] = useState(initial.reader ?? '');
	const listed = (READERS as readonly string[]).includes(reader);
	const [other, setOther] = useState(Boolean(reader) && !listed);
	const savedReader = useRef(initial.reader ?? '');
	const [useCase, setUseCase] = useState(initial.useCase ?? '');
	const [scope, setScope] = useState<BriefScope>(initial.scope ?? { continents: [], published: [] });
	const [status, setStatus] = useState('');

	/** One reader at a time: a listed one (tap again to clear), or Other with their own words */
	const changeReader = (next: string) => {
		setReader(next);
		if (next !== savedReader.current) { savedReader.current = next; void save({ reader: next }); }
	};
	const pick = (r: string) => { setOther(false); changeReader(reader === r ? '' : r); };
	const pickOther = () => {
		if (other || listed) changeReader('');
		setOther(!other);
	};

	async function save(part: Partial<{ aim: string; reader: string; useCase: string; scope: BriefScope }>) {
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
			<div className="space-y-1.5">
				<span id="brief-reader" className="text-xs font-medium text-muted-foreground">Who reads it?</span>
				<div role="group" aria-labelledby="brief-reader" className="flex flex-wrap gap-1.5">
					{READERS.map((r) => <button key={r} type="button" aria-pressed={reader === r} onClick={() => pick(r)} className={pill(reader === r)}>{r}</button>)}
					<button type="button" aria-pressed={other} onClick={pickOther} className={pill(other)}>Other</button>
				</div>
				{other && (
					<input autoFocus aria-label="Who reads it, in your words" value={reader} maxLength={BRIEF_LIMITS.reader} onChange={(e) => setReader(e.target.value)}
						onBlur={() => changeReader(reader.trim())} placeholder="A cloud account lead, before calls with university IT teams" className={`${CONTROL} w-full px-3`} />
				)}
			</div>
			<label className="block space-y-1">
				<span className="text-xs font-medium text-muted-foreground">What will they decide?</span>
				<textarea rows={2} value={useCase} maxLength={400} onChange={(e) => setUseCase(e.target.value)} onBlur={() => useCase !== (initial.useCase ?? '') && void save({ useCase })}
					placeholder="Whether the ministry issues AI guidance for teachers this school year" className={box} />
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
