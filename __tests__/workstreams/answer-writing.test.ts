import { describe, expect, it } from 'vitest';
import { answerPrompt, answerText, cleanAnswer, coverageNotes } from '@/lib/workstreams/answer-writing';

const src = (key: string, title: string) => ({ key, id: key.toLowerCase(), title, url: null, quote: `Passage from ${title}` });

describe('the gap: what Lantern can tell from the sources', () => {
	it('names places in the scope that no source covers', () => {
		const notes = coverageNotes([{ title: 'a', continent: 'North America', published: '2025-01-01' }], ['North America', 'Europe'], 2026);
		expect(notes).toContain('No source covers Europe, which the brief’s scope includes.'.replace('’', "'"));
	});
	it('says when the sources are old, or when there is only one', () => {
		const notes = coverageNotes([{ title: 'a', continent: null, published: '2022-05-01' }], [], 2026);
		expect(notes).toEqual(['The newest source is from 2022.', 'Everything rests on a single source.']);
		expect(coverageNotes([{ title: 'a', continent: null, published: '2026-01-01' }, { title: 'b', continent: null, published: null }], [], 2026)).toEqual([]);
	});
});

describe('writing an answer', () => {
	it('gives the AI the question, the passages by key and the coverage facts', () => {
		const prompt = answerPrompt('How does it affect teachers?', 'AI in Education\nIt is for: a briefing', ['Saved answer text'], [src('S1', 'EdWeek')], ['The newest source is from 2022.']);
		expect(prompt).toContain('Question: How does it affect teachers?');
		expect(prompt).toContain('<source id="S1" title="EdWeek">');
		expect(prompt).toContain('Coverage facts: The newest source is from 2022.');
		expect(prompt).toContain('{"short"');
	});

	it('keeps points with real source keys, at most four, and drops unusable replies', () => {
		const raw = { short: ' Use nearly doubled. ', points: [{ text: 'A', source: 'S1' }, { text: 'B', source: 'S9' }, { text: '' }, 'x', { text: 'C' }, { text: 'D' }, { text: 'E' }], gap: 'rural schools' };
		expect(cleanAnswer(raw, ['S1'])).toEqual({
			short: 'Use nearly doubled.',
			points: [{ text: 'A', source: 'S1' }, { text: 'B', source: null }, { text: 'C', source: null }, { text: 'D', source: null }],
			gap: 'rural schools',
		});
		expect(cleanAnswer({ points: [] }, [])).toBeNull();
	});

	it('turns an answer into text to edit', () => {
		const text = answerText({ short: 'In short.', points: [{ text: 'Point', source: 'S1' }, { text: 'Other', source: null }], gap: 'rural' }, [src('S1', 'EdWeek')]);
		expect(text).toBe('In short.\n\n- Point [EdWeek]\n- Other\n\nGap: rural');
	});
});

describe('the answer stays as narrow as its passage', () => {
	const prompt = answerPrompt('Q?', 'Topic', [], [{ key: 'S1', id: 'a', title: 'A', url: null, quote: 'text' }], []);

	it('asks to keep the passage’s conditions, scope words and figures', () => {
		expect(prompt).toMatch(/conditions/i);
		expect(prompt).toMatch(/do not widen/i);
	});

	it('asks for "should" where the passage only explains intent, and for the binding text over the explanation', () => {
		expect(prompt).toMatch(/should/);
		expect(prompt).toMatch(/recital/i);
	});
});
