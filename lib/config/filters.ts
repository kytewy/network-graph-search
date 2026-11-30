/**
 * The one list of filters. The filter panel's narrowing (filterNodes), the
 * Pinecone search filter (buildPineconeFilter) and the web address all read
 * from here, so adding a filter means editing this file (plus its panel UI).
 *
 * Filters in the same `group` are combined with OR (a document in a ticked
 * continent OR a ticked country); different groups combine with AND.
 */
import type { Node } from '@/lib/config/types';
import { PUBLISHERS } from '@/lib/config/document-taxonomy';
import { SEARCH_CONFIG } from '@/lib/config/search-config';
import { inDateRange, monthNumber } from '@/lib/filters/date-range';
import { CONTINENT_COUNTRY_MAP, COUNTRY_CONTINENT_MAP } from '@/lib/stores/country_map';

interface FilterDef {
	/** Name in filter selections and in the search request */
	id: string;
	/** Name in the web address */
	urlKey: string;
	/** Where the app store keeps the ticked values */
	storeKey: string;
	group: string;
	matches: (node: Node, selected: readonly string[]) => boolean;
	/** Can Pinecone apply this before searching? Then: the metadata field */
	inPinecone: boolean;
	pineconeField?: string;
	/** Pinecone's condition when it isn't "field is one of the ticked values" */
	pinecone?: (selected: readonly string[]) => Record<string, unknown>;
	/** Values a link may contain; anything else is dropped (none = free text) */
	knownValues?: () => readonly string[];
	/** false: not kept in the web address (the workspace's searches aren't in it yet) */
	inUrl?: boolean;
}

/** The "found by 2+ searches" choice in the searches filter */
export const FOUND_BY_MANY = '2+';

const percentOf = (node: Node) => Math.round((node.score || 0) * 100);

/** Where a result came from: the web (found there, or saved from there) or the library */
export const ORIGINS = ['Library', 'Web'] as const;
export const originOf = (node: Node) => (node.onWeb || node.fromWeb ? 'Web' : 'Library');

export const FILTERS = [
	{
		id: 'continents',
		urlKey: 'continent',
		storeKey: 'selectedContinents',
		group: 'location',
		matches: (n, s) => s.includes(n.continent ?? ''),
		inPinecone: true,
		pineconeField: 'continent',
		knownValues: () => Object.keys(CONTINENT_COUNTRY_MAP),
	},
	{
		id: 'countries',
		urlKey: 'country',
		storeKey: 'selectedCountries',
		group: 'location',
		matches: (n, s) => s.includes(n.country ?? ''),
		inPinecone: true,
		pineconeField: 'country',
		knownValues: () => Object.keys(COUNTRY_CONTINENT_MAP),
	},
	{
		id: 'tags',
		urlKey: 'tag',
		storeKey: 'selectedTags',
		group: 'tags',
		matches: (n, s) => (n.tags ?? []).some((tag) => s.includes(tag)),
		inPinecone: true,
		pineconeField: 'tags',
	},
	{
		id: 'publishers',
		urlKey: 'publisher',
		storeKey: 'selectedPublishers',
		group: 'publishers',
		matches: (n, s) => s.includes(n.publisher),
		inPinecone: true,
		pineconeField: 'publisher',
		knownValues: () => PUBLISHERS.map((p) => p.value),
	},
	{
		// The score is worked out per search, so only the page can filter by it
		id: 'similarityRanges',
		urlKey: 'similarity',
		storeKey: 'selectedSimilarityRanges',
		group: 'similarity',
		matches: (n, s) =>
			SEARCH_CONFIG.SIMILARITY_RANGES.some((r) => s.includes(r.range) && percentOf(n) >= r.min && percentOf(n) <= r.max),
		inPinecone: false,
		knownValues: () => SEARCH_CONFIG.SIMILARITY_RANGES.map((r) => r.range),
	},
	{
		// A range of months [from, to], YYYY-MM: on the Published timeline, or to search within
		// (Pinecone keeps it as a number, published_month, set by scripts/index-dates.mjs)
		id: 'published',
		urlKey: 'published',
		storeKey: 'selectedPublished',
		group: 'published',
		matches: (n, s) => inDateRange(n.published, s),
		inPinecone: true,
		pineconeField: 'published_month',
		pinecone: (s) => ({ published_month: { $gte: monthNumber(s[0]), $lte: monthNumber(s[1] ?? s[0]) } }),
	},
	{
		// When it was added to Lantern, [from, to] as YYYY-MM-DD or YYYY-MM; only the page has the dates
		id: 'added',
		urlKey: 'added',
		storeKey: 'selectedAdded',
		group: 'added',
		matches: (n, s) => inDateRange(n.added, s),
		inPinecone: false,
	},
	{
		// Library or Web: only the page knows (web pages aren't in Pinecone until saved)
		id: 'origins',
		urlKey: 'source',
		storeKey: 'selectedOrigins',
		group: 'origins',
		matches: (n, s) => s.includes(originOf(n)),
		inPinecone: false,
		knownValues: () => ORIGINS,
		inUrl: false,
	},
	{
		// Which searches in the workspace found it; "2+" = found by more than one
		id: 'searches',
		urlKey: 'search',
		storeKey: 'selectedSearches',
		group: 'searches',
		matches: (n, s) => s.some((v) => (v === FOUND_BY_MANY ? (n.foundBy?.length ?? 0) > 1 : (n.foundBy ?? []).includes(Number(v)))),
		inPinecone: false,
		inUrl: false,
	},
] as const satisfies readonly FilterDef[];

/** Filters the web address keeps (not the workspace's searches, which aren't in it yet) */
type UrlFilter = Exclude<(typeof FILTERS)[number], { inUrl: false }>;
export const URL_FILTERS = FILTERS.filter((f): f is UrlFilter => !('inUrl' in f) || f.inUrl !== false);

export type FilterId = (typeof FILTERS)[number]['id'];
export type FilterSelections = Record<FilterId, string[]>;

export function emptySelections(): FilterSelections {
	return Object.fromEntries(FILTERS.map((f) => [f.id, []])) as unknown as FilterSelections;
}

export function selectionsFromStore(state: object): FilterSelections {
	const store = state as Record<string, unknown>;
	return Object.fromEntries(
		FILTERS.map((f) => [f.id, Array.isArray(store[f.storeKey]) ? (store[f.storeKey] as string[]) : []])
	) as unknown as FilterSelections;
}

/** Keeps only lists of text for known filters (e.g. from a search request). */
export function cleanSelections(input: Record<string, unknown> = {}): FilterSelections {
	return Object.fromEntries(
		FILTERS.map((f) => {
			const value = input[f.id];
			return [f.id, Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []];
		})
	) as unknown as FilterSelections;
}

/** Groups of ticked filters: within a group OR, between groups AND. */
export function activeGroups(selections: Partial<FilterSelections>, only?: (f: FilterDef) => boolean) {
	const groups = new Map<string, { def: FilterDef; selected: string[] }[]>();
	for (const def of FILTERS as readonly FilterDef[]) {
		const selected = selections[def.id as FilterId] ?? [];
		if (selected.length === 0 || (only && !only(def))) continue;
		groups.set(def.group, [...(groups.get(def.group) ?? []), { def, selected }]);
	}
	return [...groups.values()];
}
