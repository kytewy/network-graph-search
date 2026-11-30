'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Star } from 'lucide-react';
import { CONTROL } from '@/components/ui/control';
import { PINNED_KEY } from '@/components/shell/nav';
import { WorkstreamMenu, type WorkstreamSummary } from './WorkstreamMenu';

export type Row = WorkstreamSummary & { goal: string | null; answered: number; due: string | null; dueSoon: boolean; documents: number; updated: string; updatedAt: string; dueOn: string | null };
type Sort = 'updated' | 'due' | 'name';

/** Every workstream as rows to scan and compare: search by name, sort by updated, due date or name */
export function WorkstreamTable({ rows }: { rows: Row[] }) {
	const [query, setQuery] = useState('');
	const [sort, setSort] = useState<Sort>('updated');
	const [pins, setPins] = useState<string[]>([]);
	useEffect(() => { try { setPins(JSON.parse(localStorage.getItem(PINNED_KEY) ?? '[]')); } catch {} }, []);

	const shown = useMemo(() => {
		const q = query.trim().toLowerCase();
		const hit = rows.filter((r) => !q || r.name.toLowerCase().includes(q) || (r.goal ?? '').toLowerCase().includes(q));
		const by: Record<Sort, (a: Row, b: Row) => number> = {
			updated: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
			// Undated last
			due: (a, b) => (a.dueOn ?? '9999').localeCompare(b.dueOn ?? '9999'),
			name: (a, b) => a.name.localeCompare(b.name),
		};
		return [...hit].sort(by[sort]);
	}, [rows, query, sort]);

	return (
		<div className="space-y-3">
			<div className="flex flex-wrap gap-2">
				<input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search workstreams" aria-label="Search workstreams" className={`${CONTROL} min-w-56 flex-1 px-3`} />
				<select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort by" className={`${CONTROL} px-2`}>
					<option value="updated">Recently updated</option>
					<option value="due">Due date</option>
					<option value="name">Name</option>
				</select>
			</div>
			<table className="w-full overflow-hidden rounded-xl border border-border bg-card text-sm">
				<thead className="bg-muted/40 text-left text-xs text-muted-foreground">
					<tr>
						<th className="w-8 px-3 py-2"><span className="sr-only">Pinned</span></th>
						<th className="px-3 py-2 font-medium">Name</th>
						<th className="px-3 py-2 font-medium">Answered</th>
						<th className="px-3 py-2 font-medium">Due</th>
						<th className="px-3 py-2 font-medium">Docs</th>
						<th className="px-3 py-2 font-medium">Updated</th>
						<th className="w-10 px-2 py-2"><span className="sr-only">More</span></th>
					</tr>
				</thead>
				<tbody>
					{shown.map((r) => (
						<tr key={r.id} className="border-t border-border hover:bg-accent/30">
							<td className="px-3 py-2.5">{pins.includes(r.id) && <Star aria-label="Pinned" className="size-3.5 fill-primary text-primary" />}</td>
							<td className="px-3 py-2.5">
								<Link href={`/workstreams/${r.id}`} className="font-medium hover:underline">{r.name}</Link>
								{r.goal && <p className="line-clamp-1 text-xs text-muted-foreground">{r.goal}</p>}
							</td>
							<td className="px-3 py-2.5 whitespace-nowrap">
								<span aria-hidden className="mr-2 inline-block h-1.5 w-16 overflow-hidden rounded bg-muted align-middle">
									<span className="block h-full bg-ok" style={{ width: `${r.questions ? Math.round((r.answered / r.questions) * 100) : 0}%` }} />
								</span>
								<span className="text-xs text-muted-foreground">{r.answered} of {r.questions}</span>
							</td>
							<td className={`px-3 py-2.5 text-xs whitespace-nowrap ${r.dueSoon ? 'text-warn' : 'text-muted-foreground'}`}>{r.due ?? '—'}</td>
							<td className="px-3 py-2.5 text-xs tabular-nums text-muted-foreground">{r.documents}</td>
							<td className="px-3 py-2.5 text-xs whitespace-nowrap text-muted-foreground">{r.updated}</td>
							<td className="px-2 py-2.5"><WorkstreamMenu ws={r} /></td>
						</tr>
					))}
					{shown.length === 0 && <tr><td colSpan={7} className="px-3 py-4 text-center text-xs text-muted-foreground">No workstreams match “{query}”</td></tr>}
				</tbody>
			</table>
		</div>
	);
}
