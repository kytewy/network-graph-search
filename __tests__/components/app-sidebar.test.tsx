import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

let pathname = '/graph';
let tab: string | null = null;
vi.mock('next/navigation', () => ({ usePathname: () => pathname, useSearchParams: () => ({ get: () => tab }) }));

import { AppSidebar } from '@/components/shell/AppSidebar';
import { PINNED_KEY, SIDEBAR_FOLDED_KEY, isActive, NAV_ITEMS, placeOf, sidebarWorkstreams } from '@/components/shell/nav';
import { useCurrentWorkstream } from '@/lib/workstreams/current';

const ws = (id: string, updatedAt: string) => ({ id, name: `WS ${id}`, updatedAt });
const LIST = [ws('a', '2026-11-30'), ws('b', '2026-11-29'), ws('c', '2026-11-28')];

describe('AppSidebar', () => {
	beforeEach(() => {
		localStorage.clear();
		pathname = '/graph';
		tab = null;
		useCurrentWorkstream.setState({ current: null });
		vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => LIST })));
	});

	it('shows the wordmark, Workstreams, the recent workstreams and the Library', async () => {
		render(<AppSidebar />);
		expect(screen.getByText('Lantern')).toBeTruthy();
		expect(screen.getByRole('link', { name: 'Workstreams' })).toBeTruthy();
		expect(screen.getByRole('link', { name: 'Library' })).toBeTruthy();
		await waitFor(() => expect(screen.getByRole('link', { name: 'WS a' })).toBeTruthy());
	});

	it('without an open workstream, Explore is there (not saved) and current on the graph page', async () => {
		render(<AppSidebar />);
		const explore = await screen.findByRole('link', { name: /Explore/ });
		expect(explore.getAttribute('aria-current')).toBe('page');
	});

	it('opens the workstream on its page into Brief, Explore and Report, with Report current on ?tab=report', async () => {
		pathname = '/workstreams/b';
		tab = 'report';
		render(<AppSidebar />);
		const report = await screen.findByRole('link', { name: 'Report' });
		expect(report.getAttribute('aria-current')).toBe('page');
		expect(screen.getByRole('link', { name: 'Explore' }).getAttribute('href')).toBe('/graph?ws=b');
		expect(screen.getByRole('link', { name: 'Brief' }).getAttribute('href')).toBe('/workstreams/b?tab=brief');
	});

	it('pins a workstream and remembers it', async () => {
		render(<AppSidebar />);
		fireEvent.click(await screen.findByRole('button', { name: 'Pin WS c' }));
		expect(JSON.parse(localStorage.getItem(PINNED_KEY)!)).toEqual(['c']);
		expect(screen.getByRole('button', { name: 'Unpin WS c' })).toBeTruthy();
	});

	it('folds to icons and remembers it', () => {
		render(<AppSidebar />);
		fireEvent.click(screen.getByRole('button', { name: 'Fold sidebar' }));
		expect(screen.queryByText('Lantern')).toBeNull();
		expect(localStorage.getItem(SIDEBAR_FOLDED_KEY)).toBe('1');
		expect(screen.getByRole('button', { name: 'Open sidebar' })).toBeTruthy();
	});

	it('treats pages under a section as that section', () => {
		const library = NAV_ITEMS.find((i) => i.href === '/sources')!;
		expect(isActive(library, '/sources/abc')).toBe(true);
		expect(isActive(library, '/sourcesx')).toBe(false);
	});
});

describe('which workstreams the sidebar lists', () => {
	const many = Array.from({ length: 8 }, (_, i) => ws(String(i), `2026-11-${String(20 + i).padStart(2, '0')}`));
	it('lists pinned ones first, then the most recent, at most five', () => {
		expect(sidebarWorkstreams(many, ['0'], null).map((w) => w.id)).toEqual(['0', '7', '6', '5', '4']);
	});
	it('always includes the open one', () => {
		expect(sidebarWorkstreams(many, [], '1').map((w) => w.id)).toEqual(['7', '6', '5', '4', '1']);
	});
});

describe('which place a page is', () => {
	it('knows Explore, Brief and Report', () => {
		expect(placeOf('/graph', null)).toBe('explore');
		expect(placeOf('/workstreams/x', null)).toBe('brief');
		expect(placeOf('/workstreams/x', 'report')).toBe('report');
		expect(placeOf('/workstreams', null)).toBeNull();
	});
});
