'use client';

import type { ReactNode } from 'react';
import { CalendarRange, ChevronDown, Building2, Globe, Target, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { CONTROL } from '@/components/ui/control';
import { PUBLISHERS } from '@/lib/config/document-taxonomy';
import { periodLabel } from '@/lib/filters/date-range';
import { useAppStore } from '@/lib/stores/app-state';
import { SEARCH_CONFIG } from '@/lib/config/search-config';

const CONTINENTS = ['North America', 'Europe', 'Asia', 'Africa', 'South America', 'Oceania'];

/** One thing to search within: purple with what's picked once set, its choices below */
function ScopeButton({ icon: Icon, label, picked, onClear, note = 'Applies when you search.', children }: {
	icon: LucideIcon;
	label: string;
	/** When the choice takes effect */
	note?: string;
	/** What's picked, in words; empty when nothing is */
	picked: string;
	onClear: () => void;
	children: ReactNode;
}) {
	return (
		<Popover>
			<PopoverTrigger asChild>
				<Button
					variant="outline"
					size="sm"
					aria-label={picked ? `${label}: ${picked}` : label}
					className={`h-9 max-w-[14rem] gap-1 rounded-lg text-xs ${picked ? 'border-primary bg-primary-soft text-primary hover:bg-primary-soft' : ''}`}>
					<Icon className="h-3 w-3 shrink-0" />
					<span className="truncate">{picked || label}</span>
					<ChevronDown className="h-3 w-3 shrink-0" />
				</Button>
			</PopoverTrigger>
			<PopoverContent className="w-64 space-y-2 p-3" align="start">
				<div className="flex items-center justify-between">
					<h4 className="text-sm font-semibold">{label}</h4>
					{picked && (
						<Button variant="ghost" size="sm" onClick={onClear} className="h-6 px-2 text-xs">
							Clear
						</Button>
					)}
				</div>
				<p className="text-xs text-muted-foreground">{note}</p>
				{children}
			</PopoverContent>
		</Popover>
	);
}

/** A list of ticks for one scope */
function Ticks({ options, picked, onChange }: { options: { value: string; label: string }[]; picked: string[]; onChange: (next: string[]) => void }) {
	return (
		<div className="max-h-64 space-y-0.5 overflow-y-auto">
			{options.map((o) => (
				<label key={o.value} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent/50">
					<Checkbox
						checked={picked.includes(o.value)}
						onCheckedChange={() => onChange(picked.includes(o.value) ? picked.filter((v) => v !== o.value) : [...picked, o.value])}
					/>
					{o.label}
				</label>
			))}
		</div>
	);
}

const summary = (picked: string[]) => (picked.length <= 1 ? (picked[0] ?? '') : `${picked[0]} +${picked.length - 1}`);

/** Minimum scores offered; each keeps the Similarity filter's bands from there up, so the two always agree */
const SCORE_FLOORS = [40, 60, 80] as const;
const bandsFrom = (floor: number) => SEARCH_CONFIG.SIMILARITY_RANGES.filter((r) => r.min >= floor - 1).map((r) => r.range);

/** A minimum score: narrows the results on screen (scores only exist once a search has run) */
function ScoreButton() {
	const picked = useAppStore((s) => s.selectedSimilarityRanges);
	const set = (ranges: string[]) => {
		useAppStore.setState({ selectedSimilarityRanges: ranges });
		useAppStore.getState().applyFilters();
	};
	const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));
	const floor = SCORE_FLOORS.find((f) => same(picked, bandsFrom(f)));
	const label = picked.length === 0 ? '' : floor ? `${floor}% and up` : 'Some scores';
	return (
		<ScopeButton icon={Target} label="Score" picked={label} onClear={() => set([])} note="Narrows these results now.">
			<div role="radiogroup" aria-label="Minimum score" className="space-y-0.5">
				{[0, ...SCORE_FLOORS].map((f) => {
					const on = f === 0 ? picked.length === 0 : floor === f;
					return (
						<button key={f} type="button" role="radio" aria-checked={on} onClick={() => set(f === 0 ? [] : bandsFrom(f))}
							className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent/50 ${on ? 'text-primary' : ''}`}>
							<span aria-hidden className={`h-3.5 w-3.5 rounded-full border ${on ? 'border-[4px] border-primary' : 'border-border'}`} />
							{f === 0 ? 'Any' : `${f}% and up`}
						</button>
					);
				})}
				{picked.length > 0 && !floor && <p className="px-2 pt-1 text-xs text-muted-foreground">Set in the Similarity filter.</p>}
			</div>
		</ScopeButton>
	);
}

/** The row under the search box: location, score, publisher and (wide) dates */
export function SearchScope() {
	const scope = useAppStore((s) => s.searchScope);
	const setScope = useAppStore((s) => s.setSearchScope);
	// Dates only in the wide panel (the narrow one has no room); still shown there if some are picked
	const wide = useAppStore((s) => s.searchPanelExpanded);
	const continents = scope.continents ?? [];
	const publishers = scope.publishers ?? [];
	const [from = '', to = ''] = scope.published ?? [];
	const setDates = (a: string, b: string) => setScope('published', a || b ? [a || '1900-01', b || '2100-12'] : []);
	const datesLabel = from || to ? `${from && from !== '1900-01' ? periodLabel(from) : 'Any'} – ${to && to !== '2100-12' ? periodLabel(to) : 'now'}` : '';

	return (
		<div className="flex flex-wrap items-center gap-2" role="group" aria-label="Search within">
			{/* Shapes the next search (the Filter results column narrows what's already found) */}
			<span className="text-xs text-muted-foreground">Scope</span>
			<ScopeButton icon={Globe} label="Geography" picked={summary(continents)} onClear={() => setScope('continents', [])}>
				<Ticks options={CONTINENTS.map((c) => ({ value: c, label: c }))} picked={continents} onChange={(v) => setScope('continents', v)} />
			</ScopeButton>
			<ScoreButton />
			{/* Like dates: only in the wide panel, unless some are picked */}
			{(wide || publishers.length > 0) && (
				<ScopeButton icon={Building2} label="Publisher" picked={summary(publishers)} onClear={() => setScope('publishers', [])}>
					<Ticks options={PUBLISHERS.map((p) => ({ value: p.value, label: p.value }))} picked={publishers} onChange={(v) => setScope('publishers', v)} />
				</ScopeButton>
			)}
			{(wide || datesLabel) && (
			<ScopeButton icon={CalendarRange} label="Published" picked={datesLabel} onClear={() => setScope('published', [])}>
				<div className="grid grid-cols-2 gap-2 text-xs">
					<label className="space-y-1">
						<span className="text-muted-foreground">From</span>
						<input type="month" value={from === '1900-01' ? '' : from} onChange={(e) => setDates(e.target.value, to)} className={`${CONTROL} w-full px-2`} />
					</label>
					<label className="space-y-1">
						<span className="text-muted-foreground">To</span>
						<input type="month" value={to === '2100-12' ? '' : to} onChange={(e) => setDates(from, e.target.value)} className={`${CONTROL} w-full px-2`} />
					</label>
				</div>
				<p className="text-xs text-muted-foreground">Undated documents are left out once you set dates.</p>
			</ScopeButton>
			)}
		</div>
	);
}
