'use client';

import { useAppStore } from '@/lib/stores/app-state';
import { ORIGINS, originOf } from '@/lib/config/filters';

/** Library or Web: tick one to see only those results. Shown once a search has web results in it */
export function SourceFilter() {
	const picked = useAppStore((s) => s.selectedOrigins);
	// Counts after the other filters, so they match what ticking would leave
	const counts = useAppStore((s) => {
		const nodes = s.facet('origins');
		return ORIGINS.map((o) => nodes.filter((n) => originOf(n) === o).length).join();
	}).split(',').map(Number);
	const toggle = (o: string) => {
		useAppStore.setState({ selectedOrigins: picked.includes(o) ? picked.filter((x) => x !== o) : [...picked, o] });
		useAppStore.getState().applyFilters();
	};
	return (
		<div className="flex flex-wrap gap-2">
			{ORIGINS.map((o, i) => {
				const on = picked.includes(o);
				return (
					<button key={o} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(o)}
						className={`rounded-full border px-2.5 py-0.5 text-xs ${on ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:bg-accent/50'} ${!on && counts[i] === 0 ? 'opacity-40' : ''}`}>
						{o} <span className="opacity-70">({counts[i]})</span>
					</button>
				);
			})}
		</div>
	);
}
