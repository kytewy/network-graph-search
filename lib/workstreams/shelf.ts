/**
 * A workstream's shelf: the documents in its chats. Scope → "This workstream" searches only these, and
 * "This question" only the open chat's. Importing this file connects it to the search (setScopeResolver).
 */
import { setScopeResolver } from '@/lib/stores/app-state';
import { useContextStore } from '@/lib/stores/context-store';

export type Where = 'workstream' | 'question';

/** The document ids for "this workstream" (every chat) or "this question" (the open chat) */
export function shelfIds(where: Where): string[] {
	const { contextNodes, chats, activeChatId } = useContextStore.getState();
	const ids = new Set(contextNodes.map((n) => n.id));
	if (where === 'workstream') for (const c of chats) if (c.id !== activeChatId) (c.nodes ?? []).forEach((n) => ids.add(n.id));
	return [...ids];
}

setScopeResolver((scope) => {
	const { where, ...rest } = scope;
	const w = where?.[0];
	return w === 'workstream' || w === 'question' ? { ...rest, documents: shelfIds(w) } : rest;
});
