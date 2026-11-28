'use client';

import { ChevronDown, Search, X } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useAppStore } from '@/lib/stores/app-state';
import { useRecentSearches } from '@/lib/stores/recent-searches';

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * One tab per search you've run (newest first): click to bring its results back (instant when it ran
 * recently), × to close the tab, ▾ for every past search, closed ones included.
 */
export function SearchTabs({ onOpen }: { onOpen: (query: string, topK: number) => void }) {
	const { recent, closed = [], closeTab } = useRecentSearches();
	const current = useAppStore((s) => s.query);
	const hasResults = useAppStore((s) => s.searchResults.length > 0);
	const isOpen = (q: string) => hasResults && same(q, current);
	// The search on screen always has a tab
	const tabs = recent.filter((r) => isOpen(r.query) || !closed.includes(r.query.toLowerCase()));
	if (recent.length === 0) return null;

	const close = (query: string) => {
		const at = tabs.findIndex((t) => same(t.query, query));
		closeTab(query);
		// Closing the open tab moves to its neighbour, like a browser
		if (isOpen(query)) {
			const next = tabs[at + 1] ?? tabs[at - 1];
			if (next) onOpen(next.query, next.topK);
		}
	};

	// Picking a closed search from ▾ gives it its tab back
	const reopen = (query: string, topK: number) => {
		useRecentSearches.setState((s) => ({ closed: (s.closed ?? []).filter((c) => !same(c, query)) }));
		onOpen(query, topK);
	};

	return (
		<div className="-mx-4 flex items-end gap-1 border-b border-border/70 px-2 text-xs" data-testid="search-tabs">
			<div role="tablist" aria-label="Searches" className="flex min-w-0 flex-1 items-end gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
				{tabs.map((t) => {
					const on = isOpen(t.query);
					return (
						<div
							key={t.query}
							className={`group -mb-px flex max-w-[11rem] shrink-0 items-center gap-1.5 rounded-t-lg border border-b-0 pl-2.5 pr-1 ${
								on ? 'border-border/70 bg-card text-foreground' : 'border-transparent text-muted-foreground hover:bg-accent/40 hover:text-foreground'
							}`}>
							{on && <Search aria-hidden className="h-3 w-3 shrink-0 text-primary" />}
							<button type="button" role="tab" aria-selected={on} title={`${t.query} · ${t.topK} results`} onClick={() => onOpen(t.query, t.topK)} className="min-w-0 truncate py-2 text-left">
								{t.query}
							</button>
							<span className="shrink-0 tabular-nums text-muted-foreground/70">{t.topK}</span>
							{tabs.length > 1 && (
								<button
									type="button"
									aria-label={`Close ${t.query}`}
									onClick={() => close(t.query)}
									className={`rounded p-0.5 hover:bg-accent ${on ? '' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'}`}>
									<X aria-hidden className="h-3 w-3" />
								</button>
							)}
						</div>
					);
				})}
			</div>
			<DropdownMenu>
				<DropdownMenuTrigger aria-label="All searches" title="All searches" className="mb-1 rounded-md p-1.5 text-muted-foreground hover:bg-accent/50 hover:text-foreground">
					<ChevronDown aria-hidden className="h-3.5 w-3.5" />
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end" className="w-64 text-xs">
					{recent.map((r) => (
						<DropdownMenuItem key={r.query} onSelect={() => reopen(r.query, r.topK)} className={`gap-2 text-xs ${isOpen(r.query) ? 'bg-accent/60 font-medium' : ''}`}>
							<span className="min-w-0 flex-1 truncate">{r.query}</span>
							<span className="shrink-0 text-muted-foreground">{r.topK}</span>
						</DropdownMenuItem>
					))}
				</DropdownMenuContent>
			</DropdownMenu>
		</div>
	);
}
