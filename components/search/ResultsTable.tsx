'use client';

import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import type { Node } from '@/lib/config/types';
import { useAppStore } from '@/lib/stores/app-state';
import { useContextStore } from '@/lib/stores/context-store';
import { useHighlightOnHover } from '@/hooks/use-highlight-on-hover';
import { clusterDisplayName, namesFromSuggestions } from '@/lib/clustering/cluster-display';
import { contentPreview } from '@/lib/utils/text-preview';
import { foundByLabel, useFoundBy } from '@/hooks/use-found-by';
import { OverlapIcon } from './OverlapIcon';
import { LibraryMark, OriginTag, WebScore } from './OriginTag';
import { saveToLibrary } from '@/hooks/use-save-web-pages';
import { BookmarkPlus } from 'lucide-react';
import { originOf } from '@/lib/config/filters';
import { matchLine } from './Highlighted';
import { nextSort, sortRows, type ResultRow, type TableSortKey } from '@/lib/search/results-table';

interface ResultsTableProps {
	results: Node[];
	/** Wide shows every column; narrow shows score, title and context */
	wide: boolean;
	scoreColor: (score: number) => string;
	onToggleContext: (id: string) => void;
	onOpen: (node: Node) => void;
}

const summaryOf = (node: Node) => node.summary || contentPreview(node.content, 100);

/**
 * The search results as a table: one row per document, sortable by any column.
 * The ● in the last column (wide only) adds the document to the context or takes it out.
 */
export function ResultsTable({ results, wide, scoreColor, onToggleContext, onOpen }: ResultsTableProps) {
	const [sort, setSort] = useState<{ key: TableSortKey; direction: 'asc' | 'desc' }>({ key: 'score', direction: 'desc' });
	const highlight = useHighlightOnHover();
	// After two or more searches: which searches found each document
	const found = useFoundBy();

	// Each document's cluster, named the same way as on the graph
	const aiClusters = useAppStore((s) => s.aiClusters);
	const clusterResults = useContextStore((s) => s.clusterResults);
	const clusterSuggestions = useContextStore((s) => s.clusterSuggestions);
	const contextNodes = useContextStore((s) => s.contextNodes);
	const addNodesToContext = useContextStore((s) => s.addNodesToContext);
	const removeNodeFromContext = useContextStore((s) => s.removeNodeFromContext);

	const rows = useMemo(() => {
		const names = namesFromSuggestions(clusterResults?.clusters ?? [], clusterSuggestions);
		const all: ResultRow[] = results.map((node) => ({
			node,
			cluster: aiClusters[node.id] ? clusterDisplayName(aiClusters[node.id], names) : null,
			inContext: contextNodes.some((n) => n.id === node.id),
		}));
		return sortRows(all, sort.key, sort.direction);
	}, [results, aiClusters, clusterResults, clusterSuggestions, contextNodes, sort]);

	// The header dot: every listed result in this chat, some, or none. Click to add all, or remove all
	const inCount = rows.filter((r) => r.inContext).length;
	const allIn = rows.length > 0 && inCount === rows.length;
	const toggleAll = () =>
		allIn ? rows.forEach((r) => removeNodeFromContext(r.node.id)) : addNodesToContext(rows.filter((r) => !r.inContext).map((r) => r.node));

	// The Lib column, once web pages are in the results: a bookmark per row, and "save all" in its header
	const hasWeb = results.some((n) => n.onWeb || n.fromWeb);
	const unsaved = rows.map((r) => r.node).filter((n) => n.onWeb && !n.webSaving);

	const header = (key: TableSortKey, label: string, className = '') => (
		<th
			className={`px-2 py-1.5 font-medium whitespace-nowrap ${className}`}
			aria-sort={sort.key === key ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
			<button type="button" onClick={() => setSort(nextSort(sort, key))} className="hover:text-foreground">
				{label}
				{sort.key === key && (sort.direction === 'asc' ? ' ↑' : ' ↓')}
			</button>
		</th>
	);

	// Fixed layout: the columns keep their widths and the title takes what is left (long titles cut off, not the Lib column)
	return (
		<table className="w-full table-fixed text-sm" data-testid="results-table">
			<thead className="sticky top-0 z-10 bg-card text-xs text-muted-foreground text-left shadow-[inset_0_-1px_0_var(--border)]">
				<tr>
					{header('score', 'Score', 'w-14')}
					{header('title', wide ? 'Title · summary' : 'Title')}
					{wide && found.collected && <th className="px-2 py-1.5 font-medium w-24 whitespace-nowrap">Found by</th>}
					{wide && <th className="px-2 py-1.5 font-medium w-28 whitespace-nowrap">Source</th>}
					{hasWeb && (
						<th className="px-1 py-1.5 font-medium whitespace-nowrap w-12 text-center">
							<span className="inline-flex items-center gap-1">
								Lib
								{unsaved.length > 0 && (
									<button type="button" onClick={() => void saveToLibrary(unsaved)} aria-label={`Save all ${unsaved.length} web pages to library`}
										title={`Save all ${unsaved.length} to library`} className="rounded p-0.5 hover:bg-accent hover:text-primary">
										<BookmarkPlus aria-hidden className="h-3.5 w-3.5" />
									</button>
								)}
							</span>
						</th>
					)}
					{wide && (
					<th className="px-2 py-1.5 font-medium whitespace-nowrap w-14 text-center" aria-sort={sort.key === 'context' ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
						<span className="inline-flex items-center gap-1.5">
							<button type="button" onClick={() => setSort(nextSort(sort, 'context'))} className="hover:text-foreground">
								Ctx{sort.key === 'context' && (sort.direction === 'asc' ? ' ↑' : ' ↓')}
							</button>
							<button
								type="button"
								role="checkbox"
								aria-checked={allIn ? true : inCount > 0 ? 'mixed' : false}
								aria-label={allIn ? 'Remove all from this chat' : 'Add all to this chat'}
								title={allIn ? 'Remove all from this chat' : 'Add all to this chat'}
								onClick={toggleAll}
								className={`inline-block h-3 w-3 rounded-full border-2 ${allIn ? 'border-lit bg-lit' : inCount > 0 ? 'border-lit bg-[linear-gradient(90deg,var(--lit)_50%,transparent_50%)]' : 'border-gray-400 hover:border-lit'}`}
							/>
						</span>
					</th>
					)}
				</tr>
			</thead>
			<tbody>
				{rows.map(({ node, cluster, inContext }) => (
					<tr
						key={node.id}
						data-result-row
						{...highlight(node.id)}
						// Narrow has no room for the extra columns, so they show on hover
						title={wide ? undefined : [node.tags?.join(', '), cluster].filter(Boolean).join('\n') || undefined}
						// Clicking anywhere on the row opens the document
						onClick={() => onOpen(node)}
						className="cursor-pointer border-b last:border-0 hover:bg-accent/50 align-top">
						<td className="px-2 py-2">
							{node.onWeb ? <WebScore score={node.score} /> : (
								<Badge className="text-xs font-semibold px-2 py-0.5 text-white border-none" style={{ backgroundColor: scoreColor(node.score) }}>
									{Math.round(node.score * 100)}
								</Badge>
							)}
						</td>
						<td className="px-2 py-2 min-w-0">
							<div className="flex items-start gap-1">
								{/* A real button so the keyboard can open it too */}
								<button type="button" onClick={(e) => (e.stopPropagation(), onOpen(node))} className="flex-1 text-left font-medium leading-tight line-clamp-1 hover:underline">
									{node.label}
								</button>
								{/* Narrow: the overlap icon when more than one search found it */}
								{!wide && (found.byDoc[node.id]?.length ?? 0) > 1 && <OverlapIcon label={`Found by ${foundByLabel(found.byDoc[node.id])}`} />}
							</div>
							<p className="text-xs text-muted-foreground line-clamp-1">
								<OriginTag node={node} />
								{node.onWeb && ' '}{summaryOf(node)}
							</p>
							{/* One quiet line about the passages that matched */}
							{node.passages?.[0] && <p className="text-[11.5px] text-muted-foreground/80 line-clamp-1" data-match-line>{matchLine(node.matches ?? 1, node.passages[0].heading, node.passages[0].text)}</p>}
						</td>
						{wide && found.collected && (
							<td className="px-2 py-2 text-xs whitespace-nowrap" data-found-by>
								<span className="inline-flex items-center gap-1">
									{foundByLabel(found.byDoc[node.id])}
									{(found.byDoc[node.id]?.length ?? 0) > 1 && <OverlapIcon />}
								</span>
							</td>
						)}
						{/* Where it came from (the cluster shows on the graph, and on hover in the small panel) */}
						{wide && <td className="px-2 py-2 text-xs" title={cluster ?? undefined}>{originOf(node)}</td>}
						{hasWeb && <td className="px-1 py-2 text-center"><LibraryMark node={node} inContext={inContext} onSave={() => void saveToLibrary([node])} /></td>}
						{/* The small panel has no room for Ctx: add to a chat from the graph, the selection bar or reading mode */}
						{wide && (
						<td className="px-2 py-2 text-center">
							<button
								type="button"
								role="switch"
								aria-checked={inContext}
								aria-label={`${inContext ? 'Remove' : 'Add'} ${node.label} ${inContext ? 'from' : 'to'} context`}
								onClick={(e) => {
									e.stopPropagation(); // the ● adds to context; it doesn't open the document
									onToggleContext(node.id);
								}}
								className={`inline-block h-3 w-3 rounded-full border-2 ${inContext ? 'bg-lit border-lit' : 'border-gray-400 hover:border-lit'}`}
							/>
						</td>
						)}
					</tr>
				))}
			</tbody>
		</table>
	);
}
