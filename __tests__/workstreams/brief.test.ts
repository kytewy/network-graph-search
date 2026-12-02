import { describe, expect, it } from 'vitest';
import { BRIEF_LIMITS, READERS, briefSchema, cleanSuggestions, suggestPrompt, topicLine } from '@/lib/workstreams/brief';

describe('the Brief', () => {
	it('tells the AI the name, then what it is trying to answer and what for (when set)', () => {
		expect(topicLine('AI in Education', {})).toBe('AI in Education');
		expect(topicLine('AI in Education', { aim: 'How AI changes K-12 teaching', useCase: 'Whether to issue guidance' })).toBe(
			'AI in Education\nTrying to answer: How AI changes K-12 teaching\nTheir decision: Whether to issue guidance'
		);
	});

	it('tells the AI who reads it and what they will decide', () => {
		expect(topicLine('EU launch', { aim: 'What must we do?', reader: 'Executives', useCase: 'Whether to launch in Q3' })).toBe(
			'EU launch\nTrying to answer: What must we do?\nWritten for: Executives\nTheir decision: Whether to launch in Q3'
		);
		expect(topicLine('EU launch', { reader: 'A cloud account lead before university calls' })).toBe('EU launch\nWritten for: A cloud account lead before university calls');
		expect(topicLine('EU launch', { reader: 'Just me' })).toBe('EU launch\nWritten for: the researcher’s own use');
	});

	it('takes a reader from the list or written in, up to a short line', () => {
		expect(READERS).toContain('Legal & compliance');
		expect(briefSchema.safeParse({ reader: 'Legal & compliance' }).success).toBe(true);
		expect(briefSchema.safeParse({ reader: 'My friend at a cloud company' }).success).toBe(true);
		expect(briefSchema.safeParse({ reader: '' }).success).toBe(true);
		expect(briefSchema.safeParse({ reader: 'x'.repeat(BRIEF_LIMITS.reader + 1) }).success).toBe(false);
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
