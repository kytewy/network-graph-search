import { MAX_RECENT, useRecentSearches } from '@/lib/stores/recent-searches';

describe('recent searches', () => {
	beforeEach(() => useRecentSearches.setState({ recent: [], closed: [] }));

	it('keeps the newest first, once each (ignoring case), and at most a dozen', () => {
		const { remember } = useRecentSearches.getState();
		remember('AI regulation', 50);
		remember('compliance', 20);
		remember('ai REGULATION ', 30);
		expect(useRecentSearches.getState().recent.map((r) => [r.query, r.topK])).toEqual([['ai REGULATION', 30], ['compliance', 20]]);
		for (let i = 0; i < 20; i++) remember(`q${i}`, 10);
		expect(useRecentSearches.getState().recent).toHaveLength(MAX_RECENT);
	});

	it('closing a tab keeps the search, and searching it again reopens the tab', () => {
		const { remember, closeTab, forget } = useRecentSearches.getState();
		remember('compliance', 20);
		remember('AI regulation', 50);
		closeTab('Compliance');
		expect(useRecentSearches.getState().closed).toEqual(['compliance']);
		expect(useRecentSearches.getState().recent).toHaveLength(2);
		remember('compliance', 20);
		expect(useRecentSearches.getState().closed).toEqual([]);
		forget('compliance');
		expect(useRecentSearches.getState().recent.map((r) => r.query)).toEqual(['AI regulation']);
	});
});
