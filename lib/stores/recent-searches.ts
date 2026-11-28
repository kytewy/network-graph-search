/**
 * Searches you've run, newest first, kept in the browser so they're there
 * next time. They're the search panel's tabs; closing a tab keeps the search in the ▾ list.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const MAX_RECENT = 12;

export interface RecentSearch {
	query: string;
	topK: number;
	at: number;
}

interface RecentSearchesState {
	recent: RecentSearch[];
	/** Searches whose tab you closed (lowercase): still in the ▾ list, not in the tabs */
	closed: string[];
	remember: (query: string, topK: number) => void;
	forget: (query: string) => void;
	closeTab: (query: string) => void;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export const useRecentSearches = create<RecentSearchesState>()(
	persist(
		(set) => ({
			recent: [],
			closed: [],
			// Searching again reopens its tab
			remember: (query, topK) =>
				set((s) => {
					const q = query.trim();
					if (!q) return s;
					return {
						recent: [{ query: q, topK, at: Date.now() }, ...s.recent.filter((r) => !same(r.query, q))].slice(0, MAX_RECENT),
						closed: (s.closed ?? []).filter((c) => !same(c, q)),
					};
				}),
			closeTab: (query) => set((s) => ({ closed: [...(s.closed ?? []).filter((c) => !same(c, query)), query.trim().toLowerCase()] })),
			forget: (query) => set((s) => ({ recent: s.recent.filter((r) => !same(r.query, query)) })),
		}),
		{ name: 'network-graph-search:recent-searches' }
	)
);

