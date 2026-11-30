import Link from 'next/link';
import { Check } from 'lucide-react';
import { STEPS, type StepId } from '@/lib/workstreams/steps';

/**
 * The five steps across the top of a workstream, as tabs: each opens that step's view (?tab=), and each
 * shows how far the work is: ✓ done, a filled dot where it is now, an empty one still to do.
 */
export function StepBar({ id, step, open }: { id: string; step: StepId; open: StepId }) {
	const current = STEPS.findIndex((s) => s.id === step);
	return (
		<nav aria-label="Steps">
			<ol className="grid grid-cols-3 gap-2 sm:grid-cols-5">
				{STEPS.map((s, i) => {
					const state = i < current ? 'done' : i === current ? 'current' : 'todo';
					const on = s.id === open;
					return (
						<li key={s.id}>
							<Link href={`/workstreams/${id}?tab=${s.id}`} scroll={false} aria-current={on ? 'page' : undefined}
								title={state === 'current' ? 'The work is here' : state === 'done' ? 'Done' : 'To do'}
								className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-[13px] ${on ? 'border-primary bg-primary-soft font-medium text-secondary-foreground' : 'border-border bg-card hover:bg-accent/40'} ${state === 'todo' && !on ? 'text-muted-foreground' : ''}`}>
								<span className={`flex size-5 shrink-0 items-center justify-center rounded-full ${state === 'done' ? 'bg-ok text-white' : state === 'current' ? 'border-[5px] border-primary' : 'border border-border'}`}>
									{state === 'done' && <Check className="size-3" aria-label="done" />}
								</span>
								{s.label}
								{state === 'current' && <span className="sr-only">(the work is here)</span>}
							</Link>
						</li>
					);
				})}
			</ol>
		</nav>
	);
}
