import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { WrittenReport } from '@/components/workstreams/WrittenReport';
import type { SavedReport } from '@/lib/workstreams/written-report';

const SAVED = {
	model: 'gpt-4o-mini',
	writtenAt: '2026-12-04T10:00:00Z',
	report: {
		summary: 'The AI Act applies once you sell in the EU.',
		sections: [
			{ heading: 'Our products', kind: 'table', columns: ['Product', 'Risk'], items: [
				{ text: 'Chatbot · Limited', cells: ['Chatbot', 'Limited'], source: 'D1', quote: 'informed that they are interacting with an AI system' },
				{ text: 'Screening · High', cells: ['Screening', 'High'], source: null, quote: null },
			] },
			{ heading: 'Before launch', kind: 'checklist', items: [{ text: 'Keep the logs', source: 'D2', quote: 'keep the logs automatically generated' }] },
			{ heading: 'When it applies', kind: 'timeline', items: [{ text: 'High-risk rules apply', date: '2 August 2026', source: null, quote: null }] },
			{ heading: 'Also', kind: 'points', items: [{ text: 'Fines can be large', source: null, quote: null }] },
		],
		gaps: ['No national enforcement sources'],
		next: ['How do we run a conformity assessment?'],
		sources: [{ key: 'D1', id: 'A50', title: 'Article 50: Transparency obligations', url: 'https://eur-lex.example/50' }, { key: 'D2', id: 'A16', title: 'Article 16: Obligations of providers', url: null }],
		claims: 5, quoted: 2,
	},
} as unknown as SavedReport;

const fetchMock = vi.fn();
beforeEach(() => {
	fetchMock.mockReset();
	vi.stubGlobal('fetch', fetchMock);
});
const show = (saved: SavedReport | null, answered = 3, latestAnswerAt: string | null = null) =>
	render(<WrittenReport wsId="w1" initial={saved} answered={answered} latestAnswerAt={latestAnswerAt} reader="Executives" decision="Whether to launch in Q3" />);

describe('the written report', () => {
	it('says who it is for, and how many claims are cited', () => {
		show(SAVED);
		expect(screen.getByText(/For: Executives · Whether to launch in Q3/)).toBeTruthy();
		expect(screen.getByText(/2 of 5 claims cited/)).toBeTruthy();
		expect(screen.getByText('The AI Act applies once you sell in the EU.')).toBeTruthy();
	});

	it('draws each section by its kind: a table, a checklist, a timeline, points', () => {
		show(SAVED);
		const table = screen.getByRole('table');
		expect(within(table).getByRole('columnheader', { name: 'Risk' })).toBeTruthy();
		expect(within(table).getByRole('cell', { name: 'Screening' })).toBeTruthy();
		expect(screen.getByRole('list', { name: 'Before launch' }).textContent).toContain('☐');
		expect(screen.getByText('2 August 2026')).toBeTruthy();
		expect(screen.getByText('Fines can be large')).toBeTruthy();
		expect(screen.getByText('No national enforcement sources')).toBeTruthy();
		expect(screen.getByText('How do we run a conformity assessment?')).toBeTruthy();
	});

	it('opens the checked quote from a source chip, with a link to the document', () => {
		show(SAVED);
		fireEvent.click(screen.getByRole('button', { name: 'Article 50' }));
		expect(screen.getByText('“informed that they are interacting with an AI system”')).toBeTruthy();
		expect(screen.getAllByRole('link', { name: /Article 50: Transparency obligations ↗/ })[0].getAttribute('href')).toBe('https://eur-lex.example/50');
	});

	it('writes the report on request and shows it', async () => {
		fetchMock.mockResolvedValue(new Response(JSON.stringify({ saved: SAVED })));
		show(null);
		fireEvent.click(screen.getByRole('button', { name: /Write the report/ }));
		await waitFor(() => expect(screen.getByText('The AI Act applies once you sell in the EU.')).toBeTruthy());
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

	it('edits the wording, removes lines, and saves only text and positions', async () => {
		const edited = { ...SAVED, report: { ...SAVED.report, summary: 'Launch in Q3, after the checks.', edited: true } };
		fetchMock.mockResolvedValue(new Response(JSON.stringify({ saved: edited })));
		show(SAVED);
		fireEvent.click(screen.getByRole('button', { name: /Edit/ }));
		fireEvent.change(screen.getByRole('textbox', { name: 'Summary' }), { target: { value: 'Launch in Q3, after the checks.' } });
		fireEvent.change(screen.getByDisplayValue('Screening'), { target: { value: 'Résumé screening' } });
		fireEvent.click(screen.getByRole('button', { name: 'Remove: Fines can be large' }));
		fireEvent.click(screen.getByRole('button', { name: 'Remove: No national enforcement sources' }));
		fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
		await waitFor(() => expect(screen.getByText('Launch in Q3, after the checks.')).toBeTruthy());
		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toBe('/api/workstreams/w1/written-report');
		expect(init.method).toBe('PUT');
		const body = JSON.parse(init.body);
		expect(body.summary).toBe('Launch in Q3, after the checks.');
		expect(body.sections[0].items[1]).toEqual({ at: 1, text: 'Screening · High', cells: ['Résumé screening', 'High'] });
		expect(body.sections[3].items).toEqual([]);
		expect(body.gaps).toEqual([]);
		expect(JSON.stringify(body)).not.toContain('quote');
		expect(screen.getByText(/· edited/)).toBeTruthy();
	});

	it('cancels an edit without saving', () => {
		show(SAVED);
		fireEvent.click(screen.getByRole('button', { name: /Edit/ }));
		fireEvent.change(screen.getByRole('textbox', { name: 'Summary' }), { target: { value: 'Changed' } });
		fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
		expect(screen.getByText('The AI Act applies once you sell in the EU.')).toBeTruthy();
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('asks before a rewrite replaces hand edits', () => {
		const confirm = vi.fn(() => false);
		vi.stubGlobal('confirm', confirm);
		show({ ...SAVED, report: { ...SAVED.report, edited: true } } as SavedReport);
		fireEvent.click(screen.getByRole('button', { name: /Rewrite/ }));
		expect(confirm).toHaveBeenCalled();
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('says when answers changed after the report was written', () => {
		show(SAVED, 3, '2026-12-05T09:00:00Z');
		expect(screen.getByText(/answers changed since this report was written/)).toBeTruthy();
	});
});
