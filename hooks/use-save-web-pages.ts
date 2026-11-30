'use client';

import { useEffect, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { Node } from '@/lib/config/types';
import { useAppStore } from '@/lib/stores/app-state';
import { useContextStore } from '@/lib/stores/context-store';

/** Swaps a document for its new version in the chat and in the results (keeping its place and score there) */
function replace(id: string, next: (old: Node) => Node) {
	const swap = (list: Node[]) => list.map((n) => (n.id === id ? next(n) : n));
	useContextStore.setState((s) => ({ contextNodes: swap(s.contextNodes) }));
	useAppStore.setState((s) => ({ searchResults: swap(s.searchResults), filteredResults: swap(s.filteredResults) }));
}

/** Saves web pages to the library (the Lib bookmark, reading mode); each shows Saving… until done */
export async function saveToLibrary(pages: Node[]) {
	const todo = pages.filter((p) => p.onWeb && !p.webSaving && p.url);
	for (const p of todo) replace(p.id, (old) => ({ ...old, webSaving: true, webError: undefined }));
	await Promise.all(todo.map((p) => save(p)));
}

async function save(page: Node) {
	try {
		const res = await fetch('/api/sources/web', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: page.url, title: page.label }) });
		const body = await res.json().catch(() => null);
		if (!res.ok || !body?.node) throw new Error(body?.error ?? 'Couldn’t save that page');
		const saved = body.node as Node;
		replace(page.id, (old) => ({ ...old, ...saved, score: old.score, similarity: old.similarity, size: old.size, passages: old.passages, matches: old.matches, onWeb: undefined, webError: undefined, webSaving: undefined }));
	} catch (e) {
		// Not saved means the chat can't read it: out of the chat, and the result says why
		useContextStore.setState((s) => ({ contextNodes: s.contextNodes.filter((n) => n.id !== page.id) }));
		replace(page.id, (old) => ({ ...old, webSaving: undefined, webError: e instanceof Error ? e.message : 'Couldn’t save that page' }));
	}
}

/**
 * A web page put in the chat (by its ● , the lasso or the selection bar) is saved first, as unchecked, so the
 * chat can read and cite it. Mounted once, in the search panel.
 */
export function useSaveWebPages() {
	const waiting = useContextStore(useShallow((s) => s.contextNodes.filter((n) => n.onWeb && !n.webError && !n.webSaving).map((n) => n.id)));
	const busy = useRef(new Set<string>());
	useEffect(() => {
		for (const id of waiting) {
			if (busy.current.has(id)) continue;
			const page = useContextStore.getState().contextNodes.find((n) => n.id === id);
			if (!page?.url) continue;
			busy.current.add(id);
			void save(page).finally(() => busy.current.delete(id));
		}
	}, [waiting]);
}
