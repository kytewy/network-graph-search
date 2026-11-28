'use client';

import { CONTROL, CONTROL_ICON } from '@/components/ui/control';
import { SearchError } from './SearchError';
import { SearchTabs } from './SearchTabs';
import { SearchScope } from './SearchScope';
import { RecentSearches } from './RecentSearches';
import { useRecentSearches } from '@/lib/stores/recent-searches';
import { useSearch } from '@/hooks/use-search';
import { useUrlSearch } from '@/hooks/use-url-search';
import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { useAppStore } from '@/lib/stores/app-state';
import { SEARCH_CONFIG, SearchConfigHelpers } from '@/lib/config/search-config';
import { Search, Loader2, X, Plus, Minus } from 'lucide-react';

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
/** A small step label in the wide panel */
const STEP = 'text-xs font-medium text-muted-foreground';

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
	const wide = useAppStore((state) => state.searchPanelExpanded);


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
			<SearchTabs onOpen={(q, k) => pick(q, k, true)} />
			{/* When wide, numbered steps: 1 · Your question, 2 · Scope your search (3 · Filter results is the left column) */}
			{wide && <p className={STEP}>1 · Your question</p>}
			{/* Full-width search input */}
			<div className="relative">
				<Input
					placeholder={SearchConfigHelpers.getSearchPlaceholder()}
					value={query}
					onChange={(e) => setQuery(e.target.value)}
					onKeyDown={(e) => {
						if (e.key === 'Enter') handleSearch();
					}}
					className={`${CONTROL} w-full px-3 pr-9 shadow-none md:text-[13px]`}
				/>
				{query.length > 0 && !isLoading && (
					<button
						type="button"
						aria-label="Clear search text"
						onClick={handleClear}
						className="absolute top-1/2 -translate-y-1/2 right-3 h-5 w-5 rounded-full bg-muted-foreground/80 hover:bg-muted-foreground text-white flex items-center justify-center transition-colors"
						title="Clear search text">
						<X className="h-3 w-3" />
					</button>
				)}
			</div>

			{wide && <p className={STEP}>2 · Scope your search</p>}
			{/* One row under the box: what to search within, then how many results, then search */}
			<div className="flex flex-wrap items-center gap-2">
				<SearchScope />

				<div className="ml-auto flex items-center gap-2">
					<div
						className={`${CONTROL} flex items-center gap-0.5 px-1`}
						title={SEARCH_CONFIG.RESULTS_TO_FETCH_LABEL}
						aria-label={SEARCH_CONFIG.RESULTS_TO_FETCH_LABEL}>
						<Button
							variant="ghost"
							size="icon"
							onClick={() =>
								setTopK(SearchConfigHelpers.getNextTopK(topK, false))
							}
							disabled={topK <= SEARCH_CONFIG.MIN_TOP_K}
							className="h-7 w-7">
							<Minus className="h-3 w-3" />
						</Button>
						<span className="min-w-[2rem] text-center text-sm font-medium">
							{topK}
						</span>
						<Button
							variant="ghost"
							size="icon"
							onClick={() =>
								setTopK(SearchConfigHelpers.getNextTopK(topK, true))
							}
							disabled={topK >= SEARCH_CONFIG.MAX_TOP_K}
							className="h-7 w-7">
							<Plus className="h-3 w-3" />
						</Button>
					</div>
					<Button
						onClick={handleSearch}
						disabled={isLoading}
						size="icon"
						title="Search (Enter): starts over with these results"
						aria-label="Search"
						className={CONTROL_ICON}>
						{isLoading ? (
							<Loader2 className="h-4 w-4 animate-spin" />
						) : (
							<Search className="h-4 w-4" />
						)}
					</Button>
				</div>
			</div>

			{/* Why the last search failed, with Try again */}
			<SearchError />
			{/* Before the first search: recent ones to run again (after that, the tabs have them) */}
			{!hasResults && <RecentSearches onPick={(q, k) => pick(q, k)} />}
		</div>
	);
}
