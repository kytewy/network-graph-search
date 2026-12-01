'use client';

import { CONTROL, CONTROL_ICON } from '@/components/ui/control';
import { SearchError } from './SearchError';
import { SearchTabs } from './SearchTabs';
import { SearchScope } from './SearchScope';
import { RecentSearches } from './RecentSearches';
import { useRecentSearches } from '@/lib/stores/recent-searches';
import { useSearch } from '@/hooks/use-search';
import { useUrlSearch } from '@/hooks/use-url-search';
import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useAppStore } from '@/lib/stores/app-state';
import { SEARCH_CONFIG, SearchConfigHelpers } from '@/lib/config/search-config';
import { Search, Loader2, X, ChevronDown } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

/**
 * SearchInput - Main search interface component
 *
 * Provides:
 * - Search query input field
 * - Search button with loading state
 * - Result count control (topK parameter)
 *
 * Uses app store for state management
 */
/** Result counts offered in the box's menu (the current one is added if it isn't here) */
const RESULT_COUNTS = [5, 10, 20, 50, 100];

export function SearchInput() {
	const [isClient, setIsClient] = useState(false);

	// Get state and actions from app store - MUST be called before conditional returns
	const query = useAppStore((state) => state.query);
	const setQuery = useAppStore((state) => state.setQuery);
	const topK = useAppStore((state) => state.topK);
	const setTopK = useAppStore((state) => state.setTopK);
	// Remembered searches, retries and cancelling: see hooks/use-search.ts
	const { isLoading } = useSearch();
	// A search goes into the web address, which then runs it
	const { submit } = useUrlSearch();
	const hasResults = useAppStore((state) => state.searchResults.length > 0);
	const box = useRef<HTMLInputElement>(null);


	useEffect(() => {
		setIsClient(true);
	}, []);

	if (!isClient) {
		return (
			<Card className="p-4">
				<div className="text-sm text-gray-500">Loading search...</div>
			</Card>
		);
	}

	// Handle search
	const handleSearch = () => {
		if (!query.trim()) return;
		useRecentSearches.getState().remember(query, topK);
		submit(query, topK);
	};

	// A search picked from the list or a tab: run it again (a tab doesn't move to the front)
	const pick = (q: string, k: number, fromTab = false) => {
		setQuery(q);
		if (!fromTab) useRecentSearches.getState().remember(q, k);
		submit(q, k);
	};

	// + : a blank search, like a new browser tab; the other tabs keep their results
	const startNew = () => {
		setQuery('');
		useAppStore.getState().setSearchResults([]);
		box.current?.focus({ preventScroll: true });
	};

	// Handle clear search
	// Clears only the text, so you can type a new query; the results and the
	// graph stay until the next search replaces them
	const handleClear = (event: React.MouseEvent<HTMLButtonElement>) => {
		setQuery('');
		// Keep the cursor in the box, ready for the next query
		event.currentTarget.parentElement?.querySelector('input')?.focus({ preventScroll: true });
	};


	return (
		<div className="relative space-y-2">
			{/* Your past searches as tabs */}
			<SearchTabs onOpen={(q, k) => pick(q, k, true)} onNew={startNew} />
			{/* The box, full width */}
			<div>
				<div className={`${CONTROL} flex min-w-0 flex-1 items-center gap-1 pl-3 pr-1 focus-within:border-primary`}>
					<input
						ref={box}
						placeholder={SearchConfigHelpers.getSearchPlaceholder()}
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						onKeyDown={(e) => {
							if (e.key === 'Enter') handleSearch();
						}}
						aria-label="Search"
						className="h-full min-w-0 flex-1 bg-transparent text-[13px] placeholder:text-muted-foreground focus:outline-none"
					/>
					{query.length > 0 && !isLoading && (
						<button
							type="button"
							aria-label="Clear search text"
							onClick={handleClear}
							className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted-foreground/80 text-white transition-colors hover:bg-muted-foreground"
							title="Clear search text">
							<X className="h-3 w-3" />
						</button>
					)}
				</div>
			</div>

			{/* Under the box: what the next search looks within, Similarity, then how many results and search */}
			<div className="flex items-start gap-2">
				<div className="min-w-0 flex-1">
					<SearchScope />
				</div>
				<DropdownMenu>
					<DropdownMenuTrigger
						title={SEARCH_CONFIG.RESULTS_TO_FETCH_LABEL}
						aria-label={`${SEARCH_CONFIG.RESULTS_TO_FETCH_LABEL}: ${topK}`}
						className={`${CONTROL} flex shrink-0 items-center gap-1 px-2.5 text-xs tabular-nums hover:bg-accent/30`}>
						{topK}
						<ChevronDown aria-hidden className="h-3 w-3" />
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end" className="w-[var(--radix-dropdown-menu-trigger-width)] min-w-0 p-0.5 text-xs">
						{[...new Set([...RESULT_COUNTS, topK])].sort((x, y) => x - y).map((k) => (
							<DropdownMenuItem key={k} onSelect={() => setTopK(k)} className={`justify-center px-1 text-xs tabular-nums ${k === topK ? 'bg-accent/60 font-medium' : ''}`}>
								{k}
							</DropdownMenuItem>
						))}
					</DropdownMenuContent>
				</DropdownMenu>
				<Button onClick={handleSearch} disabled={isLoading} size="icon" title="Search (Enter)" aria-label="Run search" className={CONTROL_ICON}>
					{isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
				</Button>
			</div>

			{/* Why the last search failed, with Try again */}
			<SearchError />
			{/* Before the first search: recent ones to run again (after that, the tabs have them) */}
			{!hasResults && <RecentSearches onPick={(q, k) => pick(q, k)} />}
		</div>
	);
}
