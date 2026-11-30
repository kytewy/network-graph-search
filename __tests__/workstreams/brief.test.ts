import { describe, expect, it } from 'vitest';
import { briefSchema, cleanSuggestions, suggestPrompt, topicLine } from '@/lib/workstreams/brief';

describe('the Brief', () => {
	it('tells the AI the name, then what it is trying to answer and what for (when set)', () => {
		expect(topicLine('AI in Education', {})).toBe('AI in Education');
		expect(topicLine('AI in Education', { aim: 'How AI changes K-12 teaching', useCase: 'A ministry briefing' })).toBe(
			'AI in Education\nTrying to answer: How AI changes K-12 teaching\nIt is for: A ministry briefing'
		);
	});

	it('accepts scope as continents and a month range, and nothing else', () => {
		expect(briefSchema.safeParse({ scope: { continents: ['Europe'], published: ['2023-01', '2100-12'] } }).success).toBe(true);
		expect(briefSchema.safeParse({ scope: { published: ['2023'] } }).success).toBe(false);
		expect(briefSchema.safeParse({ aim: 'x'.repeat(401) }).success).toBe(false);
	});

	it('asks for new questions, listing the ones it has', () => {
		const prompt = suggestPrompt('AI in Education', { aim: 'Teaching', scope: { continents: ['North America'], published: [] } }, ['How does it affect teachers?']);
		expect(prompt).toContain('- How does it affect teachers?');
		expect(prompt).toContain('Places of interest: North America');
		expect(prompt).toContain('{"questions"');
	});

	it('keeps suggestions that are new, cleaned of bullets, at most five', () => {
		const raw = { questions: ['1. What training do teachers get?', 'How does it affect teachers?', '', 42, 'What training do teachers get?', 'a', 'b', 'c', 'd', 'e'] };
		expect(cleanSuggestions(raw, ['How does it affect teachers?'])).toEqual(['What training do teachers get?', 'a', 'b', 'c', 'd']);
		expect(cleanSuggestions(null, [])).toEqual([]);
	});
});
