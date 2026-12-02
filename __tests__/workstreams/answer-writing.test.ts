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

	it('keeps points with real source keys and a real quote, at most four, and drops unusable replies', () => {
		const s1 = { key: 'S1', quote: 'Use of AI tools in classrooms nearly doubled between 2023 and 2025.' };
		const quote = 'nearly doubled between 2023 and 2025';
		const raw = { short: ' Use nearly doubled. ', points: [{ text: 'A', source: 'S1', quote }, { text: 'B', source: 'S9', quote }, { text: '' }, 'x', { text: 'C' }, { text: 'D' }, { text: 'E' }], gap: 'rural schools' };
		expect(cleanAnswer(raw, [s1])).toEqual({
			short: 'Use nearly doubled.',
			points: [{ text: 'A', source: 'S1', quote }, { text: 'B', source: null, quote: null }, { text: 'C', source: null, quote: null }, { text: 'D', source: null, quote: null }],
			gap: 'rural schools',
		});
		expect(cleanAnswer({ points: [] }, [])).toBeNull();
	});
});

describe('every cited point quotes its passage word for word', () => {
	const passage = 'Providers of high-risk AI systems shall:\n(a) ensure that their  high-risk AI systems are compliant with the requirements set out in Section 2;';
	const point = (quote: unknown) => cleanAnswer({ short: 'S.', points: [{ text: 'Providers must comply.', source: 'S1', quote }] }, [{ key: 'S1', quote: passage }])!.points[0];

	it('asks the AI to copy the exact words each point rests on', () => {
		const prompt = answerPrompt('Q?', 'Topic', [], [src('S1', 'A')], []);
		expect(prompt).toContain('"quote"');
		expect(prompt).toMatch(/word for word/i);
	});

	it('says the saved answers are never quoted: they are the researcher’s notes, not sources', () => {
		const prompt = answerPrompt('Q?', 'Topic', ['FERPA requires consent.'], [src('S1', 'A')], []);
		expect(prompt).toMatch(/never quote the saved answers/i);
	});

	it('keeps a quote found in the passage, forgiving spacing, case, curly quotes and an ellipsis at the ends', () => {
		expect(point('ensure that their high-risk AI systems are compliant').quote).toBe('ensure that their high-risk AI systems are compliant');
		expect(point('…Ensure that their high‑risk AI systems are compliant with the requirements…').source).toBe('S1');
		expect(point('"providers of high-risk AI systems shall:"').source).toBe('S1');
	});

	it('forgives a full stop at the end where the passage goes on with a comma or semicolon', () => {
		expect(point('compliant with the requirements set out in Section 2.').quote).toBe('compliant with the requirements set out in Section 2');
		expect(point('ensure that their high-risk AI systems are compliant.').source).toBe('S1');
	});

	it('takes the citation away when the quote is not in the passage, is missing, or is too short to prove anything', () => {
		expect(point('providers must make sure their systems comply')).toMatchObject({ source: null, quote: null });
		expect(point(undefined)).toMatchObject({ source: null, quote: null });
		expect(point('high-risk AI')).toMatchObject({ source: null, quote: null });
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
