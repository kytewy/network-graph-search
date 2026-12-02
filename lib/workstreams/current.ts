/**
 * The workstream open in Explore (WS1): its session saves to the database a moment after each change,
 * and opening it brings the session back. Without one, Explore works as before: kept in this browser only.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useAppStore } from '@/lib/stores/app-state';
import { useContextStore } from '@/lib/stores/context-store';
import { clearWorkspace, restoreSnapshot, takeSnapshot, useWorkspaceGoal, type Snapshot } from '@/lib/workspace/keep';
import { useRecentSearches } from '@/lib/stores/recent-searches';
import type { StepId } from './steps';
import { topicLine, type Brief } from './brief';

export type OpenWorkstream = { id: string; name: string; step: StepId };
type Status = 'idle' | 'saving' | 'saved' | 'error';

export const useCurrentWorkstream = create<{ current: OpenWorkstream | null; status: Status }>()(
	persist(() => ({ current: null as OpenWorkstream | null, status: 'idle' as Status }), {
		name: 'lantern:workstream',
		partialize: (s) => ({ current: s.current }),
	})
);

/** Whether Explore has work on it worth keeping: a search or a goal */
export const hasWork = () => useAppStore.getState().rounds.length > 0 || useWorkspaceGoal.getState().goal.trim() !== '';

// The last session sent, so an unchanged one isn't sent again
let lastSent = '';

async function send(id: string, snapshot: Snapshot): Promise<void> {
	// The purpose is edited on the workstream's page, so Explore never sends it back
	const body = JSON.stringify({ session: snapshot });
	if (body === lastSent) return;
	useCurrentWorkstream.setState({ status: 'saving' });
	try {
		const response = await fetch(`/api/workstreams/${id}/session`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body });
		if (!response.ok) throw new Error(String(response.status));
		lastSent = body;
		if (useCurrentWorkstream.getState().current?.id === id) useCurrentWorkstream.setState({ status: 'saved' });
	} catch {
		useCurrentWorkstream.setState({ status: 'error' });
	}
}

/** Saves the open workstream a moment after each change (searches, chats, goal); returns how to stop */
export function keepWorkstreamSaved(delayMs = 1_500): () => void {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const changed = () => {
		clearTimeout(timer);
		const id = useCurrentWorkstream.getState().current?.id;
		// Only if it's still the open one: switching mustn't save one workstream's work into another
		if (id) timer = setTimeout(() => useCurrentWorkstream.getState().current?.id === id && send(id, takeSnapshot()), delayMs);
	};
	const stops = [useAppStore.subscribe(changed), useContextStore.subscribe(changed), useWorkspaceGoal.subscribe(changed)];
	return () => {
		clearTimeout(timer);
		stops.forEach((stop) => stop());
	};
}

/** Opens a workstream: its saved session on screen, or a fresh start with its goal; false if it can't */
export async function openWorkstream(id: string): Promise<boolean> {
	const response = await fetch(`/api/workstreams/${id}/session`).catch(() => null);
	if (!response?.ok) return false;
	const { name, goal, step, session, ...brief } = (await response.json()) as { name: string; goal: string | null; step: StepId; session: Snapshot | null } & Brief;
	// Close the one that's open first, so clearing the screen isn't saved into it
	useCurrentWorkstream.setState({ current: null, status: 'idle' });
	clearWorkspace();
	// "This workstream" means the one being opened, so the choice starts over
	useAppStore.getState().setSearchScope('where', []);
	// Each workstream has its own search tabs
	useRecentSearches.setState({ recent: session?.tabs?.recent ?? [], closed: session?.tabs?.closed ?? [] });
	if (session?.v === 1 && Array.isArray(session.rounds) && session.rounds.length > 0) restoreSnapshot(session);
	else if (session?.chats?.length) {
		// No searches yet, but its questions are chats already (made on its page)
		const active = session.chats.find((c) => c.id === session.activeChatId) ?? session.chats[0];
		useContextStore.setState({ chats: session.chats, activeChatId: active.id, contextNodes: active.nodes ?? [] });
	}
	// An older workstream's purpose becomes its first question
	const { chats, activeChatId, setChatGoal } = useContextStore.getState();
	if (goal?.trim() && !chats.some((c) => c.goal)) setChatGoal(chats[0]?.id ?? activeChatId, goal);
	// The AI hears the topic (its name, and from the Brief what it's trying to answer, who reads it, what they'll decide) with every
	// question, and each chat's own question
	useWorkspaceGoal.setState({ goal: topicLine(name, brief) });
	// Searches start from the Brief's scope
	useAppStore.getState().setSearchScope('continents', brief.scope?.continents ?? []);
	useAppStore.getState().setSearchScope('published', brief.scope?.published ?? []);
	useCurrentWorkstream.setState({ current: { id, name, step }, status: 'saved' });
	lastSent = JSON.stringify({ session: takeSnapshot() });
	return true;
}

/**
 * Starts a workstream named `name`, with an optional first question: from the work on screen (the open
 * chat takes the question), or empty; then it's the open one.
 */
export async function createAndOpen(name: string, fromScreen: boolean, question = ''): Promise<boolean> {
	if (fromScreen) {
		// Its tabs start with the search on screen only, not every search from before
		const onScreen = useAppStore.getState().query.trim().toLowerCase();
		useRecentSearches.setState((s) => ({ recent: s.recent.filter((r) => r.query.trim().toLowerCase() === onScreen), closed: [] }));
		const { activeChatId, setChatGoal } = useContextStore.getState();
		if (question.trim()) setChatGoal(activeChatId, question);
		useWorkspaceGoal.setState({ goal: name });
	}
	const snapshot = takeSnapshot();
	const response = await fetch('/api/workstreams', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ name, ...(fromScreen ? { session: snapshot } : { questions: question.trim() ? [question.trim()] : [] }) }),
	}).catch(() => null);
	if (!response?.ok) return false;
	const { id } = (await response.json()) as { id: string };
	if (fromScreen) {
		useCurrentWorkstream.setState({ current: { id, name, step: question.trim() ? 'collect' : 'brief' }, status: 'saved' });
		lastSent = JSON.stringify({ session: snapshot });
		return true;
	}
	return openWorkstream(id);
}

/** Back to Explore without a workstream: an empty page, kept in this browser only */
export function leaveWorkstream() {
	useCurrentWorkstream.setState({ current: null, status: 'idle' });
	lastSent = '';
	clearWorkspace();
	useRecentSearches.setState({ recent: [], closed: [] });
	useAppStore.getState().setSearchScope('where', []);
}
