import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepWorkstreamSaved, leaveWorkstream, openWorkstream, useCurrentWorkstream } from '@/lib/workstreams/current';
import { useWorkspaceGoal } from '@/lib/workspace/keep';
import { useContextStore } from '@/lib/stores/context-store';

const ID = '11111111-2222-3333-4444-555555555555';

describe('the open workstream', () => {
	let fetchMock: ReturnType<typeof vi.fn>;
	beforeEach(() => {
		vi.useFakeTimers();
		fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
			if (!init) return new Response(JSON.stringify({ name: 'Canada AI rules', goal: 'Brief the board', step: 'collect', session: null }));
			return new Response(JSON.stringify({ ok: true }));
		});
		vi.stubGlobal('fetch', fetchMock);
		leaveWorkstream();
	});
	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	it('opens with its name as the topic, and an old purpose as the first question', async () => {
		expect(await openWorkstream(ID)).toBe(true);
		expect(useCurrentWorkstream.getState().current).toEqual({ id: ID, name: 'Canada AI rules', step: 'collect' });
		expect(useWorkspaceGoal.getState().goal).toBe('Canada AI rules');
		expect(useContextStore.getState().chats[0].goal).toBe('Brief the board');
	});

	it('saves a moment after a change, and not again when nothing changed', async () => {
		await openWorkstream(ID);
		const stop = keepWorkstreamSaved(100);
		useWorkspaceGoal.getState().setGoal('Brief the board by Friday');
		await vi.advanceTimersByTimeAsync(150);
		const puts = () => fetchMock.mock.calls.filter(([, init]) => init?.method === 'PUT');
		expect(puts()).toHaveLength(1);
		expect(puts()[0][0]).toBe(`/api/workstreams/${ID}/session`);
		// The purpose is edited on the workstream page, so only the session (which carries it for the AI) is sent
		expect(JSON.parse(puts()[0][1].body)).toMatchObject({ session: { goal: 'Brief the board by Friday' } });
		expect(JSON.parse(puts()[0][1].body).goal).toBeUndefined();
		useWorkspaceGoal.getState().setGoal('Brief the board by Friday');
		await vi.advanceTimersByTimeAsync(150);
		expect(puts()).toHaveLength(1);
		expect(useCurrentWorkstream.getState().status).toBe('saved');
		stop();
	});

	it('saves nothing without an open workstream', async () => {
		const stop = keepWorkstreamSaved(100);
		useWorkspaceGoal.getState().setGoal('Just looking');
		await vi.advanceTimersByTimeAsync(150);
		expect(fetchMock).not.toHaveBeenCalled();
		stop();
	});
});
