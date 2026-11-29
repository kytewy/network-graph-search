import { describe, expect, it } from 'vitest';
import { useContextStore } from '@/lib/stores/context-store';
import { shelfIds } from '@/lib/workstreams/shelf';

const node = (id: string) => ({ id, label: id }) as never;

describe('a workstream’s shelf', () => {
	it('is every chat’s documents for the workstream, the open chat’s for the question', () => {
		useContextStore.setState({
			contextNodes: [node('a'), node('b')],
			activeChatId: 'q1',
			chats: [{ id: 'q1', name: 'Q1', createdAt: 0 }, { id: 'q2', name: 'Q2', createdAt: 1, nodes: [node('b'), node('c')] }],
		});
		expect(shelfIds('question').sort()).toEqual(['a', 'b']);
		expect(shelfIds('workstream').sort()).toEqual(['a', 'b', 'c']);
	});
});
