import { describe, expect, it } from 'vitest';
import { MAX_FOUND, findSourcesInput, parseSources } from '@/lib/exa/find-sources';

const src = (over: Record<string, unknown> = {}) => ({ title: 'AI Act', url: 'https://eur-lex.europa.eu/eli/reg/2024/1689', publisher: 'EUR-Lex', published: '2024-07-12', why: 'The law itself', ...over });
const reply = (sources: unknown[]) => JSON.stringify({ sources });

describe('parseSources', () => {
	it('keeps well-formed sources', () => {
		expect(parseSources(reply([src()]))).toEqual([{ title: 'AI Act', url: 'https://eur-lex.europa.eu/eli/reg/2024/1689', publisher: 'EUR-Lex', published: '2024-07-12', why: 'The law itself' }]);
	});

	it('drops links that are not http(s) or not links at all', () => {
		expect(parseSources(reply([src({ url: 'javascript:alert(1)' }), src({ url: 'not a url' }), src({ url: 'ftp://x.org/a' })]))).toEqual([]);
	});

	it('lists each page once, ignoring #fragments, trailing slashes and case', () => {
		const out = parseSources(reply([src({ url: 'https://ex.org/a' }), src({ url: 'https://EX.org/a/#part' })]));
		expect(out).toHaveLength(1);
	});

	it('keeps a date only when it looks like one', () => {
		expect(parseSources(reply([src({ published: 'July 2024' })]))[0].published).toBeNull();
		expect(parseSources(reply([src({ published: '2024-07' })]))[0].published).toBe('2024-07');
	});

	it('copes with missing fields, fenced JSON and broken replies', () => {
		expect(parseSources(`\`\`\`json\n${reply([{ title: 'T', url: 'https://a.org' }])}\n\`\`\``)).toEqual([{ title: 'T', url: 'https://a.org/', publisher: null, published: null, why: '' }]);
		expect(parseSources('{"sources": [')).toEqual([]);
		expect(parseSources(null)).toEqual([]);
		expect(parseSources(reply([{ url: 'https://a.org' }]))).toEqual([]);
	});

	it(`stops at ${MAX_FOUND}`, () => {
		const many = Array.from({ length: 30 }, (_, i) => src({ url: `https://ex.org/${i}` }));
		expect(parseSources(reply(many))).toHaveLength(MAX_FOUND);
	});
});

describe('findSourcesInput', () => {
	it('names the topic and the question', () => {
		const input = findSourcesInput('AI in Canadian schools', 'Which provinces have rules?');
		expect(input).toContain('Research topic: AI in Canadian schools');
		expect(input).toContain('Question: Which provinces have rules?');
	});
});
