/**
 * The one list of view modes: how nodes can be coloured, sized and
 * clustered, and the graph layouts. The controls, the graph, the legend and
 * the web address all read from here, so adding a mode means editing this
 * file only.
 */
import type { Node } from '@/lib/stores/app-state';
import {
	DOCUMENT_TYPES,
	PUBLISHERS,
	UNKNOWN_COLOR,
	documentTypeColor,
	legendEntries,
	publisherColor,
} from '@/lib/config/document-taxonomy';
import { originOf } from '@/lib/config/filters';

type LegendEntry = { label: string; color: string };
const fixed = (entries: LegendEntry[], other: string): LegendEntry[] => [...entries, { label: other, color: UNKNOWN_COLOR }];
const lookup = (entries: LegendEntry[]) => (value?: string) =>
	entries.find((e) => e.label === value)?.color ?? UNKNOWN_COLOR;

const CONTINENTS: LegendEntry[] = [
	{ label: 'North America', color: '#4f46e5' },
	{ label: 'Europe', color: '#10b981' },
	{ label: 'Asia', color: '#f59e0b' },
	{ label: 'Africa', color: '#ef4444' },
	{ label: 'South America', color: '#a855f7' },
];
const COUNTRIES: LegendEntry[] = [
	{ label: 'USA', color: '#1e40af' },
	{ label: 'Canada', color: '#ef4444' },
	{ label: 'European Union', color: '#60a5fa' },
];
/** Highest first; a score falls in the first bucket whose minimum it reaches. Labels are percentages (the legend's title says %). */
const SIMILARITY: (LegendEntry & { min: number })[] = [
	{ min: 81, label: '81–100', color: '#22c55e' },
	{ min: 61, label: '61–80', color: '#84cc16' },
	{ min: 41, label: '41–60', color: '#eab308' },
	{ min: 20, label: '20–40', color: '#f97316' },
	{ min: 0, label: '0–19', color: '#ef4444' },
];

/** Where a document came from: the library, or the web (found there or saved from there) */
const SOURCES: LegendEntry[] = [
	{ label: 'Library', color: '#475569' },
	{ label: 'Web', color: '#7c3aed' },
];

/** One colour per search in the workspace (#1, #2, …), and one for documents more than one found */
export const SEARCH_COLORS = ['#7c3aed', '#14b8a6', '#f97316', '#3b82f6', '#ec4899', '#84cc16', '#64748b'];
export const FOUND_BY_MANY_COLOR = '#eab308';
export const searchColor = (n: number) => SEARCH_COLORS[(n - 1) % SEARCH_COLORS.length];

const continentColor = lookup(CONTINENTS);
const countryColor = lookup(COUNTRIES);

interface ColorModeDef {
	id: string;
	label: string;
	colorOf: (node: Node) => string;
	/** Legend entries; `onScreen` lets a legend show only what's on the graph */
	legend: (onScreen: readonly Node[]) => LegendEntry[];
}

export const COLOR_MODES = [
	{
		id: 'continent',
		label: 'Continent',
		colorOf: (n) => continentColor(n.continent),
		legend: () => fixed(CONTINENTS, 'Unknown'),
	},
	{
		id: 'country',
		label: 'Country',
		colorOf: (n) => countryColor(n.country),
		legend: () => fixed(COUNTRIES, 'Other'),
	},
	{
		id: 'publisher',
		label: 'Publisher',
		colorOf: (n) => publisherColor(n.publisher),
		legend: (onScreen) => legendEntries(PUBLISHERS, onScreen.map((n) => n.publisher)),
	},
	{
		id: 'documentType',
		label: 'Document type',
		colorOf: (n) => documentTypeColor(n.documentType),
		legend: (onScreen) => legendEntries(DOCUMENT_TYPES, onScreen.map((n) => n.documentType)),
	},
	{
		id: 'similarityRange',
		label: 'Similarity',
		colorOf: (n) => {
			if (n.score === undefined) return UNKNOWN_COLOR;
			const percent = Math.round(n.score * 100);
			return (SIMILARITY.find((b) => percent >= b.min) ?? SIMILARITY[SIMILARITY.length - 1]).color;
		},
		legend: () => SIMILARITY.map(({ label, color }) => ({ label, color })),
	},
	{
		id: 'source',
		label: 'Source',
		colorOf: (n) => lookup(SOURCES)(originOf(n)),
		legend: () => SOURCES,
	},
	{
		id: 'search',
		label: 'Search',
		colorOf: (n) => {
			const by = n.foundBy ?? [];
			if (by.length > 1) return FOUND_BY_MANY_COLOR;
			return by.length ? searchColor(by[0]) : UNKNOWN_COLOR;
		},
		legend: (onScreen) => {
			const firsts = [...new Set(onScreen.filter((n) => n.foundBy?.length === 1).map((n) => n.foundBy![0]))].sort((a, b) => a - b);
			const many = onScreen.some((n) => (n.foundBy?.length ?? 0) > 1);
			return [
				...firsts.map((n) => ({ label: `Search #${n}`, color: searchColor(n) })),
				...(many ? [{ label: 'Found by 2+ searches', color: FOUND_BY_MANY_COLOR }] : []),
				...(onScreen.some((n) => !n.foundBy?.length) ? [{ label: 'Other', color: UNKNOWN_COLOR }] : []),
			];
		},
	},
] as const satisfies readonly ColorModeDef[];

/** `inControls: false`: supported (e.g. in a link) but not offered in the menu. */
export const SIZE_MODES = [
	{ id: 'none', label: 'None', inControls: true },
	{ id: 'similarity', label: 'Similarity', inControls: true },
	{ id: 'contentLength', label: 'Content length', inControls: true },
	{ id: 'summaryLength', label: 'Summary length', inControls: false },
] as const;

/** `needsAiClusters`: offered only after clustering has run. */
export const CLUSTER_MODES = [
	{ id: 'none', label: 'None', needsAiClusters: false },
	{ id: 'documentType', label: 'Document type', needsAiClusters: false },
	{ id: 'continent', label: 'Continent', needsAiClusters: false },
	{ id: 'country', label: 'Country', needsAiClusters: false },
	{ id: 'publisher', label: 'Publisher', needsAiClusters: false },
	{ id: 'ai_clusters', label: 'AI clusters', needsAiClusters: true },
	// Offered once the workspace has two or more searches
	{ id: 'search', label: 'Search', needsAiClusters: false, needsSearches: true },
] as const;

/** Layout ids as the network store keeps them. */
export const LAYOUT_IDS = ['forceDirected2d', 'circular2d', 'treeTd2d', 'treeLr2d', 'radialOut2d', 'forceatlas2'] as const;

export type ColorMode = (typeof COLOR_MODES)[number]['id'];
export type NodeSizeMode = (typeof SIZE_MODES)[number]['id'];
export type ClusterMode = (typeof CLUSTER_MODES)[number]['id'];
export type NetworkLayout = (typeof LAYOUT_IDS)[number];

export const ids = <T extends { id: string }>(modes: readonly T[]) => modes.map((m) => m.id) as T['id'][];

export function modeLabel<T extends { id: string; label: string }>(modes: readonly T[], id: T['id']): string {
	return modes.find((m) => m.id === id)?.label ?? '';
}

export function colorOfNode(node: Node, mode: ColorMode): string {
	const def: ColorModeDef = COLOR_MODES.find((m) => m.id === mode) ?? COLOR_MODES[0];
	return def.colorOf(node);
}

export function colorLegend(mode: ColorMode, onScreen: readonly Node[]): LegendEntry[] {
	const def: ColorModeDef = COLOR_MODES.find((m) => m.id === mode) ?? COLOR_MODES[0];
	return def.legend(onScreen);
}
