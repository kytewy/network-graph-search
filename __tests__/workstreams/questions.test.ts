import { describe, expect, it } from 'vitest';
import { applyQuestions, emptySession, questionsOf } from '@/lib/workstreams/questions';

describe('a workstream’s questions', () => {
	it('starts a new workstream with a chat per question, the first one open', () => {
		const s = emptySession(['Which AI rules apply to schools?', '  ', 'How are other provinces handling it?']);
		expect(questionsOf(s).map((q) => q.text)).toEqual(['Which AI rules apply to schools?', 'How are other provinces handling it?']);
		expect(s.activeChatId).toBe((s.chats as { id: string }[])[0].id);
		expect((s.chats as { name: string }[])[0].name).toBe('Which AI rules apply to schools');
	});

	it('shows an older workstream’s purpose as question 1, with its answers', () => {
		const old = { chats: [{ id: 'main', name: 'New chat' }], chat: [{ prompt: 'q', status: 'done' }] };
		expect(questionsOf(old, 'Which AI rules bind our bank?')).toEqual([{ id: 'main', text: 'Which AI rules bind our bank?', answers: 1 }]);
	});

	it('edits keep each question’s chat, reorder them, add new ones, and keep removed chats without a goal', () => {
		const s = {
			chats: [{ id: 'a', name: 'A', goal: 'First?', autoName: true }, { id: 'b', name: 'B', goal: 'Second?' }, { id: 'c', name: 'Free chat' }],
			chat: [{ chatId: 'b', prompt: 'x', status: 'done' }],
			activeChatId: 'a',
		};
		const next = applyQuestions(s, [{ id: 'b', text: 'Second, reworded?' }, { text: 'Third?' }]);
		expect(questionsOf(next)).toMatchObject([{ id: 'b', text: 'Second, reworded?', answers: 1 }, { text: 'Third?', answers: 0 }]);
		const chats = next.chats as { id: string; name: string; goal?: string }[];
		// "a" lost its question but keeps its chat; "b" has answers so keeps its name
		expect(chats.find((c) => c.id === 'a')?.goal).toBeUndefined();
		expect(chats.find((c) => c.id === 'b')?.name).toBe('B');
		expect(chats.find((c) => c.id === 'c')).toBeTruthy();
		expect(next.activeChatId).toBe('a');
	});
});

describe('keepPageQuestions', () => {
	it('keeps questions added on the Brief that Explore’s copy doesn’t have', async () => {
		const { keepPageQuestions } = await import('@/lib/workstreams/questions');
		const saved = { chats: [{ id: 'a', goal: 'Q1' }, { id: 'b', goal: 'Added on the Brief' }, { id: 'c' }] };
		const fromExplore = { chats: [{ id: 'a', goal: 'Q1 (edited in Explore)' }], rounds: [] };
		expect(keepPageQuestions(saved, fromExplore)).toEqual({ chats: [{ id: 'a', goal: 'Q1 (edited in Explore)' }, { id: 'b', goal: 'Added on the Brief' }], rounds: [] });
		expect(keepPageQuestions(null, fromExplore)).toBe(fromExplore);
	});
});
