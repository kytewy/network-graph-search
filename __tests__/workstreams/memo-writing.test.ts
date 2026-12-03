import { describe, expect, it } from 'vitest';
import { applyMemoEdit, cleanMemo, isMemo, MEMO_LIMITS, memoPrompt, memoToMarkdownFile } from '@/lib/workstreams/memo-writing';
import { gatherReport } from '@/lib/workstreams/report-writing';

const A50 = 'the natural persons concerned are informed that they are interacting with an AI system';
const questions = [{ id: 'q1', text: 'What must we do before launch?' }, { id: 'q2', text: 'What must the chatbot tell people?' }];
const answers = [
	{ questionId: 'q1', short: 'Many duties.', gap: 'National rules', editedText: null,
		points: [{ text: 'Keep logs.', source: 'S2', quote: 'keep the logs automatically generated' }, { text: 'Uncited.', source: null }],
		sources: [{ key: 'S2', id: 'A16', title: 'Article 16: Providers', url: null }] },
	{ questionId: 'q2', short: 'Tell users it is an AI.', gap: null, editedText: null,
		points: [{ text: 'Users must be told.', source: 'S1', quote: 'informed that they are interacting with an AI system' }],
		sources: [{ key: 'S1', id: 'A50', title: 'Article 50: Transparency', url: 'https://x/50', quote: A50 }] },
];
const { inputs, cites } = gatherReport(questions, answers);

const MD = [
	'# Launch the chatbot in Q3',
	'',
	'**Bottom line:** Launch, after two checks [P1].',
	'',
	'## Before launch',
	'- [ ] Keep the logs [P1]',
	'- [ ] Tell users they are talking to an AI [P3]',
	'- [ ] Something uncited [P2]',
	'',
	'| Product | Risk |',
	'|---|---|',
	'| Chatbot | Limited [P3, P9] |',
	'',
	'See <script>alert(1)</script> the [official text](https://evil.example) {{c7}}.',
].join('\n');

describe('the memo prompt', () => {
	it('gives every answer as untrusted data with its point ids, and asks for a Markdown memo for the reader', () => {
		const prompt = memoPrompt('Europe launch\nWritten for: Executives', inputs);
		expect(prompt).toContain('Written for: Executives');
		expect(prompt).toContain('- [P1] Keep logs. (cited)');
		expect(prompt).toContain('- [P2] Uncited.');
		expect(prompt).toMatch(/Bottom line/);
		expect(prompt).toMatch(/\[P3\]/);
		expect(prompt).toMatch(/no HTML/i);
	});
});

describe('checking the memo the AI wrote', () => {
	const memo = cleanMemo({ markdown: MD }, cites)!;

	it('turns each cited point marker into a token that borrows the point’s checked quote', () => {
		expect(memo.markdown).toContain('Keep the logs {{c2}}');
		expect(memo.cites.find((c) => c.key === 'c2')).toEqual({ key: 'c2', source: 'D1', quote: 'keep the logs automatically generated' });
		expect(memo.sources.map((s) => s.id)).toEqual(['A16', 'A50']);
	});

	it('drops markers for points that are unknown or have no checked quote', () => {
		expect(memo.markdown).toContain('- [ ] Something uncited\n');
		expect(memo.markdown).not.toMatch(/\[P\d/);
		expect(memo.markdown).toMatch(/Limited \{\{c\d\}\} \|/);
	});

	it('removes HTML, links and tokens the model made up', () => {
		expect(memo.markdown).not.toContain('<script>');
		expect(memo.markdown).toContain('the official text');
		expect(memo.markdown).not.toContain('evil.example');
		expect(memo.markdown).not.toContain('{{c7}}');
	});

	it('counts the claims, and how many carry a checked quote', () => {
		// Bottom line, 3 checklist items, 1 table row, the last paragraph; headings and the table header don't count
		expect(memo.claims).toBe(6);
		expect(memo.quoted).toBe(4);
	});

	it('gives up without a heading, and caps the length', () => {
		expect(cleanMemo({ markdown: 'No heading here [P1]' }, cites)).toBeNull();
		expect(cleanMemo({}, cites)).toBeNull();
		expect(cleanMemo({ markdown: `# T\n${'x'.repeat(20_000)}` }, cites)!.markdown.length).toBeLessThanOrEqual(MEMO_LIMITS.chars);
	});

	it('tells a memo from an older report', () => {
		expect(isMemo(memo)).toBe(true);
		expect(isMemo({ summary: 'old', sections: [] })).toBe(false);
	});
});

describe('the researcher’s edit to the memo', () => {
	const memo = cleanMemo({ markdown: MD }, cites)!;

	it('keeps the tokens that already exist, drops invented ones, and recounts', () => {
		const edited = applyMemoEdit(memo, '# Go\n\nKeep the logs {{c2}}\n\nInvented claim {{c99}}\n\n<b>bold</b>');
		expect(edited.markdown).toBe('# Go\n\nKeep the logs {{c2}}\n\nInvented claim \n\nbold');
		expect(edited.cites.map((c) => c.key)).toEqual(['c2']);
		expect(edited.sources.map((s) => s.key)).toEqual(['D1']);
		expect([edited.claims, edited.quoted, edited.edited]).toEqual([3, 1, true]);
	});
});

describe('the memo as a Markdown file', () => {
	it('turns tokens into numbered footnotes that carry the quote and the document, one per quote', () => {
		const memo = cleanMemo({ markdown: '# T\n\nTell users [P3]. Keep logs [P1]. Again [P3].' }, cites)!;
		const file = memoToMarkdownFile(memo);
		expect(file).toContain('Tell users [^1]. Keep logs [^2]. Again [^1].');
		expect(file).toContain('[^1]: “informed that they are interacting with an AI system”. Article 50: Transparency, https://x/50');
		expect(file).toContain('[^2]: “keep the logs automatically generated”. Article 16: Providers');
		expect(file).not.toContain('{{');
		expect(file.match(/\[\^1\]:/g)).toHaveLength(1);
	});
});
