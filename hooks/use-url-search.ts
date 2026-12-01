'use client';

import { useCallback, useEffect } from 'react';
import { parseAsString, useQueryState, useQueryStates } from 'nuqs';
import { clampTopK, searchUrlParams } from '@/lib/url/search-params';
import { useAppStore } from '@/lib/stores/app-state';
import { useContextStore } from '@/lib/stores/context-store';
import { keepSaving, readSnapshot, restoreSnapshot, snapshotMatches, useWorkspaceGoal } from '@/lib/workspace/keep';
import { keepWorkstreamSaved, openWorkstream, useCurrentWorkstream } from '@/lib/workstreams/current';

/**
 * Runs the search in the web address: when the page opens (a refresh or a
 * shared link) and when Back or Forward changes it. Repeats come from the
 * search memory, so they are instant. Use once, on the graph page.
 */
export function useSearchFromUrl() {
	const [{ q, k }] = useQueryStates(searchUrlParams);
	// ?ws=<id>: open that workstream (from its page's "Open in Explore", or the switcher)
	const [ws, setWs] = useQueryState('ws', parseAsString);
	// &chat=<id>: with it, that question's chat is the one open (a question clicked on the Brief or the Report)
	const [chat, setChat] = useQueryState('chat', parseAsString);

	// The workspace is saved as it changes: in this browser, and to the open workstream
	useEffect(() => keepSaving(), []);
	useEffect(() => keepWorkstreamSaved(), []);

	useEffect(() => {
		if (!ws) return;
		openWorkstream(ws)
			.then((ok) => {
				if (ok && chat && useContextStore.getState().chats.some((c) => c.id === chat)) useContextStore.getState().selectChat(chat);
			})
			.finally(() => {
				setWs(null);
				setChat(null);
			});
	}, [ws, setWs]); // eslint-disable-line react-hooks/exhaustive-deps

	useEffect(() => {
		const query = q?.trim();
		const topK = clampTopK(k);
		// The saved workspace started from this search (or there's none in the
		// address): bring it back instead of searching again, once per page open
		if (useAppStore.getState().rounds.length === 0 && !ws) {
			const saved = readSnapshot();
			if (snapshotMatches(saved, query, topK)) {
				restoreSnapshot(saved!);
				// Without a workstream there's no purpose to send (it's set on a workstream)
				if (!useCurrentWorkstream.getState().current) useWorkspaceGoal.setState({ goal: '' });
				return;
			}
		}
		if (!query) return;
		const { setQuery, setTopK, performSearch } = useAppStore.getState();
		setQuery(query);
		setTopK(topK);
		performSearch(query, topK);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [q, k]);
}

/** For the search box: a new search goes into the address (and Back undoes it). */
export function useUrlSearch() {
	const [url, setUrl] = useQueryStates(searchUrlParams, { history: 'push' });

	const submit = useCallback(
		async (query: string, topK: number) => {
			const trimmed = query.trim();
			if (!trimmed) return;
			if (trimmed === url.q && topK === url.k) {
				// Same address, so nothing would change: search again directly
				useAppStore.getState().performSearch(trimmed, topK);
				return;
			}
			await setUrl({ q: trimmed, k: topK }); // useSearchFromUrl runs it
		},
		[url.q, url.k, setUrl]
	);

	const clear = useCallback(() => setUrl({ q: null, k: null }), [setUrl]);

	return { submit, clear };
}
