'use client';

import { Clock, X } from 'lucide-react';
import { useRecentSearches } from '@/lib/stores/recent-searches';

interface RecentSearchesProps {
	/** Runs a search again */
	onPick: (query: string, topK: number) => void;
}

/** Before the first search: your recent searches, to run one again */
export function RecentSearches({ onPick }: RecentSearchesProps) {
	const { recent, forget } = useRecentSearches();
	if (recent.length === 0) return null;
	return (
		<section aria-label="Recent searches" className="rounded-lg border border-primary/30 bg-card p-2 text-sm" data-testid="recent-searches">
			<h3 className="px-2 pb-1 text-xs font-medium text-muted-foreground">Recent</h3>
			<ul>
				{recent.map((r) => (
					<li key={r.query} className="group flex items-center gap-1 rounded-md hover:bg-accent/40">
						<button type="button" onClick={() => onPick(r.query, r.topK)} className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left">
							<Clock aria-hidden className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
							<span className="truncate">{r.query}</span>
						</button>
						<button
							type="button"
							onClick={() => forget(r.query)}
							aria-label={`Forget "${r.query}"`}
							className="mr-1 rounded p-1 text-muted-foreground opacity-0 hover:text-foreground group-hover:opacity-100 focus-visible:opacity-100">
							<X className="h-3 w-3" />
						</button>
					</li>
				))}
			</ul>
		</section>
	);
}
