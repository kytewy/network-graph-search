import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }) }));

import { WorkstreamTable, type Row } from '@/components/workstreams/WorkstreamTable';

const row = (id: string, name: string, updatedAt: string, dueOn: string | null, goal: string | null = null): Row => ({
	id, name, goal, archived: false, questions: 4, answered: 2, chats: 4, saved: 1, searches: 2,
	due: dueOn, dueSoon: false, dueOn, documents: 10, updated: 'today', updatedAt,
});
const ROWS = [row('a', 'Banking', '2026-11-29', null), row('b', 'AI in Education', '2026-11-30', '2026-12-12', 'K-12 teaching'), row('c', 'Copyright', '2026-11-01', '2026-12-01')];
const names = () => screen.getAllByRole('link').map((l) => l.textContent);

describe('WorkstreamTable', () => {
	it('lists the most recently updated first, with how many questions are answered', () => {
		render(<WorkstreamTable rows={ROWS} />);
		expect(names()).toEqual(['AI in Education', 'Banking', 'Copyright']);
		expect(screen.getAllByText('2 of 4')).toHaveLength(3);
	});

	it('sorts by due date (undated last) or by name', () => {
		render(<WorkstreamTable rows={ROWS} />);
		fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'due' } });
		expect(names()).toEqual(['Copyright', 'AI in Education', 'Banking']);
		fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'name' } });
		expect(names()).toEqual(['AI in Education', 'Banking', 'Copyright']);
	});

	it('searches names and goals, and says when nothing matches', () => {
		render(<WorkstreamTable rows={ROWS} />);
		fireEvent.change(screen.getByLabelText('Search workstreams'), { target: { value: 'k-12' } });
		expect(names()).toEqual(['AI in Education']);
		fireEvent.change(screen.getByLabelText('Search workstreams'), { target: { value: 'zzz' } });
		expect(screen.getByText(/No workstreams match/)).toBeTruthy();
	});
});
