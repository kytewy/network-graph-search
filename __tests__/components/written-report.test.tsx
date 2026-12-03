import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { WrittenReport } from '@/components/workstreams/WrittenReport';
import type { SavedMemo } from '@/lib/workstreams/written-report';

const MARKDOWN = [
	'# Launch the chatbot, hold screening',
	'',
	'**Bottom line:** The AI Act applies once you sell in the EU. {{c1}}',
	'',
	'## Our products',
	'',
	'| Product | Risk |',
	'|---|---|',
	'| Screening | High {{c2}} |',
	'',
	'## Before launch',
	'',
	'- [ ] Keep the logs {{c2}}',
	'- [ ] See the [official text](https://evil.example)',
].join('\n');

const SAVED = {
	model: 'gpt-4o-mini',
	writtenAt: '2026-12-04T10:00:00Z',
	report: {
		format: 'memo', markdown: MARKDOWN, claims: 5, quoted: 3,
		cites: [{ key: 'c1', source: 'D1', quote: 'informed that they are interacting with an AI system' }, { key: 'c2', source: 'D2', quote: 'keep the logs automatically generated' }],
		sources: [{ key: 'D1', id: 'A50', title: 'Article 50: Transparency obligations', url: 'https://eur-lex.example/50' }, { key: 'D2', id: 'A16', title: 'Article 16: Obligations of providers', url: null }],
	},
} as unknown as SavedMemo;

const fetchMock = vi.fn();
beforeEach(() => {
	fetchMock.mockReset();
	vi.stubGlobal('fetch', fetchMock);
});
const show = (saved: SavedMemo | null, answered = 3, latestAnswerAt: string | null = null) =>
	render(<WrittenReport wsId="w1" initial={saved} answered={answered} latestAnswerAt={latestAnswerAt} reader="Executives" decision="Whether to launch in Q3" />);

describe('the report memo', () => {
	it('says who it is for and how many claims are cited, and renders the Markdown', () => {
		show(SAVED);
		expect(screen.getByText(/For: Executives · Whether to launch in Q3/)).toBeTruthy();
		expect(screen.getByText(/3 of 5 claims cited/)).toBeTruthy();
		expect(screen.getByRole('heading', { level: 1, name: 'Launch the chatbot, hold screening' })).toBeTruthy();
		expect(within(screen.getByRole('table')).getByRole('columnheader', { name: 'Risk' })).toBeTruthy();
		expect(screen.getAllByRole('checkbox')).toHaveLength(2);
	});

	it('opens the checked quote from a source chip, with a link to the document', () => {
		show(SAVED);
		fireEvent.click(screen.getByRole('button', { name: 'Article 50' }));
		expect(screen.getByText('“informed that they are interacting with an AI system”')).toBeTruthy();
		expect(screen.getAllByRole('link', { name: /Article 50: Transparency obligations/ })[0].getAttribute('href')).toBe('https://eur-lex.example/50');
		expect(screen.getAllByRole('button', { name: 'Article 16' })).toHaveLength(2);
	});

	it('shows a link the memo itself contains as plain text', () => {
		show(SAVED);
		expect(screen.getByText('official text')).toBeTruthy();
		expect(screen.queryByRole('link', { name: 'official text' })).toBeNull();
	});

	it('writes the report on request and shows it', async () => {
		fetchMock.mockResolvedValue(new Response(JSON.stringify({ saved: SAVED })));
		show(null);
		fireEvent.click(screen.getByRole('button', { name: /Write the report/ }));
		await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toBeTruthy());
		expect(fetchMock).toHaveBeenCalledWith('/api/workstreams/w1/written-report', { method: 'POST' });
	});

	it('shows the error when writing fails, and asks for answers first when there are none', async () => {
		fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: 'Couldn’t write the report' }), { status: 500 }));
		show(null);
		fireEvent.click(screen.getByRole('button', { name: /Write the report/ }));
		expect(await screen.findByRole('alert')).toBeTruthy();
		show(null, 0);
		expect(screen.getAllByRole('button', { name: /Write the report/ })[1].hasAttribute('disabled')).toBe(true);
		expect(screen.getByText(/Write at least one question’s answer below first/)).toBeTruthy();
	});

	it('edits the Markdown, marks and all, and saves it', async () => {
		const edited = { ...SAVED, report: { ...SAVED.report, markdown: '# Launch in Q3', edited: true } };
		fetchMock.mockResolvedValue(new Response(JSON.stringify({ saved: edited })));
		show(SAVED);
		fireEvent.click(screen.getByRole('button', { name: /Edit/ }));
		const box = screen.getByRole('textbox', { name: /The memo, in Markdown/ }) as HTMLTextAreaElement;
		expect(box.value).toBe(MARKDOWN);
		fireEvent.change(box, { target: { value: '# Launch in Q3' } });
		fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
		await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Launch in Q3' })).toBeTruthy());
		expect(fetchMock).toHaveBeenCalledWith('/api/workstreams/w1/written-report', { method: 'PUT', body: JSON.stringify({ markdown: '# Launch in Q3' }) });
		expect(screen.getByText(/· edited/)).toBeTruthy();
	});

	it('cancels an edit without saving', () => {
		show(SAVED);
		fireEvent.click(screen.getByRole('button', { name: /Edit/ }));
		fireEvent.change(screen.getByRole('textbox'), { target: { value: '# Changed' } });
		fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
		expect(screen.getByRole('heading', { level: 1, name: 'Launch the chatbot, hold screening' })).toBeTruthy();
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('copies and downloads the memo as Markdown with the quotes as footnotes', async () => {
		const writeText = vi.fn(() => Promise.resolve());
		Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
		const createObjectURL = vi.fn(() => 'blob:memo');
		Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
		show(SAVED);
		fireEvent.click(screen.getByRole('button', { name: 'Copy Markdown' }));
		await waitFor(() => expect(writeText).toHaveBeenCalled());
		expect((writeText.mock.calls[0] as unknown as string[])[0]).toContain('[^1]: “informed that they are interacting with an AI system”. Article 50: Transparency obligations, https://eur-lex.example/50');
		expect(await screen.findByText('Copied')).toBeTruthy();
		fireEvent.click(screen.getByRole('button', { name: 'Download .md' }));
		expect(createObjectURL).toHaveBeenCalled();
	});

	it('asks before a rewrite replaces hand edits', () => {
		const confirm = vi.fn(() => false);
		vi.stubGlobal('confirm', confirm);
		show({ ...SAVED, report: { ...SAVED.report, edited: true } } as SavedMemo);
		fireEvent.click(screen.getByRole('button', { name: /Rewrite/ }));
		expect(confirm).toHaveBeenCalled();
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('says when answers changed after the report was written', () => {
		show(SAVED, 3, '2026-12-05T09:00:00Z');
		expect(screen.getByText(/answers changed since this report was written/)).toBeTruthy();
	});
});
