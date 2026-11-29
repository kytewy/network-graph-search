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
		if (id) timer = setTimeout(() => send(id, takeSnapshot()), delayMs);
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
	const { name, goal, step, session } = (await response.json()) as { name: string; goal: string | null; step: StepId; session: Snapshot | null };
	clearWorkspace();
	// Each workstream has its own search tabs
	useRecentSearches.setState({ recent: session?.tabs?.recent ?? [], closed: session?.tabs?.closed ?? [] });
	if (session?.v === 1 && Array.isArray(session.rounds) && session.rounds.length > 0) restoreSnapshot(session);
	// The workstream's purpose (from its page) is what goes to the AI, whatever the session saved
	useWorkspaceGoal.setState({ goal: goal ?? '' });
	useCurrentWorkstream.setState({ current: { id, name, step }, status: 'saved' });
	lastSent = JSON.stringify({ session: takeSnapshot() });
	return true;
}

/** Starts a workstream named `name` with an optional purpose: from the work on screen, or empty; then it's open */
export async function createAndOpen(name: string, fromScreen: boolean, purpose = ''): Promise<boolean> {
	if (fromScreen) useWorkspaceGoal.setState({ goal: purpose });
	const snapshot = takeSnapshot();
	const response = await fetch('/api/workstreams', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ name, goal: purpose.trim() || undefined, ...(fromScreen ? { session: snapshot } : {}) }),
	}).catch(() => null);
	if (!response?.ok) return false;
	const { id } = (await response.json()) as { id: string };
	if (fromScreen) {
		useCurrentWorkstream.setState({ current: { id, name, step: purpose.trim() ? 'collect' : 'brief' }, status: 'saved' });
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
}
