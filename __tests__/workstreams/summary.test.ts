import { describe, expect, it } from 'vitest';
import { summarise } from '@/lib/workstreams/summary';

describe('summarise a workstream’s session', () => {
	const session = {
		tabs: { recent: [{ query: 'E-23', topK: 20 }, { query: 'residual model risk', topK: 50 }], closed: [] },
		rounds: [{ query: 'E-23', topK: 20 }],
		activeChatId: 'c2',
		context: [{ id: 'art9', label: 'Article 9: Risk Management System' }],
		chats: [
			{ id: 'main', name: 'E-23 vs Article 9', nodes: [{ id: 'e23', label: 'Guideline E-23' }, { id: 'art9', label: 'Article 9: Risk Management System' }] },
			{ id: 'c2', name: 'Residual risk', goal: 'What counts as acceptable residual risk?' },
			{ id: 'c4', name: '2027 changes', goal: 'What changes in 2027, so I can plan the budget' },
			{ id: 'c3', name: 'Empty chat', nodes: [{ id: 'dk', label: 'State of AI in Denmark' }] },
		],
		chat: [
			{ prompt: 'How does E-23 compare?', response: 'Both ask for it [Guideline E-23] [Article 9: Risk Management System].', status: 'done' },
			{ prompt: 'And acceptance?', response: 'See [Article 9: Risk Management System].', status: 'done', chatId: 'c2' },
			{ prompt: 'Broken one', response: '', status: 'failed', chatId: 'c2' },
		],
	};

	it('lists the tabs as its searches', () => {
		expect(summarise(session).searches).toEqual([{ query: 'E-23', topK: 20 }, { query: 'residual model risk', topK: 50 }]);
	});

	it('lists chats with questions or a goal as its questions, and skips failed turns and empty chats', () => {
		expect(summarise(session).chats).toEqual([
			{ id: 'main', name: 'E-23 vs Article 9', questions: 1, last: 'How does E-23 compare?' },
			{ id: 'c2', name: 'Residual risk', goal: 'What counts as acceptable residual risk?', questions: 1, last: 'And acceptance?' },
			{ id: 'c4', name: '2027 changes', goal: 'What changes in 2027, so I can plan the budget', questions: 0 },
		]);
	});

	it('gathers every chat’s documents once, most cited first', () => {
		expect(summarise(session).documents).toEqual([
			{ id: 'art9', title: 'Article 9: Risk Management System', cited: 2 },
			{ id: 'e23', title: 'Guideline E-23', cited: 1 },
			{ id: 'dk', title: 'State of AI in Denmark', cited: 0 },
		]);
	});

	it('copes with nothing saved yet', () => {
		expect(summarise(null)).toEqual({ searches: [], chats: [], documents: [] });
	});
});
