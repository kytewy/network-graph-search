'use client';

import { useState, type ReactNode } from 'react';
import { CalendarRange, ChevronDown, Building2, Diamond, Globe, SlidersHorizontal, Target, X, type LucideIcon } from 'lucide-react';
import { useContextStore } from '@/lib/stores/context-store';
import { useCurrentWorkstream } from '@/lib/workstreams/current';
import { shelfIds } from '@/lib/workstreams/shelf';
import { Button } from '@/components/ui/button';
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
			<PopoverContent className="max-h-[80vh] w-80 space-y-2 overflow-y-auto p-3" align="start">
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

/** One scope's choices as pills: tap to pick, tap again to remove (all visible, no scrolling) */
function Pills({ options, picked, onChange }: { options: { value: string; label: string }[]; picked: string[]; onChange: (next: string[]) => void }) {
	return (
		<div className="flex flex-wrap gap-1.5">
			{options.map((o) => {
				const on = picked.includes(o.value);
				return (
					<button key={o.value} type="button" aria-pressed={on} onClick={() => onChange(on ? picked.filter((v) => v !== o.value) : [...picked, o.value])}
						className={`rounded-full border px-2.5 py-1 text-xs ${on ? 'border-primary bg-primary-soft text-primary' : 'border-border hover:bg-accent/50'}`}>
						{o.label}
					</button>
				);
			})}
		</div>
	);
}

const summary = (picked: string[]) => (picked.length <= 1 ? (picked[0] ?? '') : `${picked[0]} +${picked.length - 1}`);

/** Minimum scores offered; each keeps the Similarity filter's bands from there up, so the two always agree */
const SCORE_FLOORS = [40, 60, 80] as const;
const bandsFrom = (floor: number) => SEARCH_CONFIG.SIMILARITY_RANGES.filter((r) => r.min >= floor - 1).map((r) => r.range);

/** The minimum score picked: its floor (40, 60, 80), a label, and a setter that narrows the results now */
function useScoreFloor() {
	const picked = useAppStore((s) => s.selectedSimilarityRanges);
	const set = (ranges: string[]) => {
		useAppStore.setState({ selectedSimilarityRanges: ranges });
		useAppStore.getState().applyFilters();
	};
	const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));
	const floor = SCORE_FLOORS.find((f) => same(picked, bandsFrom(f)));
	const label = picked.length === 0 ? '' : floor ? `${floor}%+` : 'some scores';
	return { picked, set, floor, label };
}

/** A minimum score: narrows the results on screen (scores only exist once a search has run) */
function ScoreButton() {
	const { set, label } = useScoreFloor();
	return (
		<ScopeButton icon={Target} label="Similarity" picked={label && `Similarity ${label}`} onClear={() => set([])} note="Narrows these results now.">
			<ScoreChoices />
		</ScopeButton>
	);
}

function ScoreChoices() {
	const { picked, set, floor } = useScoreFloor();
	return (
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
	);
}

const SOURCES = [['library', 'Library'], ['web', 'Web'], ['both', 'Both']] as const;
/** Search in: your library (default), the web (via Exa), or both mixed by score. Decided before you search */
function SourceSwitch() {
	const picked = useAppStore((s) => s.searchScope.source?.[0] ?? 'library');
	const setScope = useAppStore((s) => s.setSearchScope);
	return (
		<div role="radiogroup" aria-label="Search in" className="flex h-9 items-center rounded-lg border border-border p-0.5">
			{SOURCES.map(([id, label]) => (
				<button key={id} type="button" role="radio" aria-checked={picked === id} onClick={() => setScope('source', id === 'library' ? [] : [id])}
					title={id === 'library' ? 'Your saved documents' : id === 'web' ? 'The web, via Exa' : 'Your library and the web, mixed by score'}
					className={`h-full rounded-md px-2 text-xs ${picked === id ? 'bg-primary-soft text-primary' : 'text-muted-foreground hover:text-foreground'}`}>
					{label}
				</button>
			))}
		</div>
	);
}

/** A scope that's set, shown as a chip you can remove (small panel) */
function Chip({ label, onRemove }: { label: string; onRemove: () => void }) {
	return (
		<span className="inline-flex h-7 max-w-[10rem] items-center gap-1 rounded-lg border border-primary bg-primary-soft pl-2 pr-1 text-xs text-primary">
			<span className="truncate">{label}</span>
			<button type="button" aria-label={`Remove ${label}`} onClick={onRemove} className="rounded p-0.5 hover:bg-primary/10">
				<X aria-hidden className="h-3 w-3" />
			</button>
		</span>
	);
}

/**
 * The row under the search box: Library / Web / Both first. Wide: Geography, Publisher, Published, Similarity.
 * Small: "Scope ▾" holds where, location, publisher, dates and (last) Similarity; whatever is set shows as a chip.
 */
export function SearchScope() {
	const scope = useAppStore((s) => s.searchScope);
	const setScope = useAppStore((s) => s.setSearchScope);
	const wide = useAppStore((s) => s.searchPanelExpanded);
	const { label: scoreLabel, set: setScore } = useScoreFloor();
	const [customDates, setCustomDates] = useState(false);
	const continents = scope.continents ?? [];
	const publishers = scope.publishers ?? [];
	const [from = '', to = ''] = scope.published ?? [];
	// Where: everything, or (in a workstream) only its documents, or only the open question's
	const inWorkstream = useCurrentWorkstream((s) => s.current !== null);
	useContextStore((s) => s.contextNodes.length + s.chats.length + s.activeChatId);
	const where = inWorkstream ? scope.where?.[0] : undefined;
	const whereOptions = [
		{ id: '', label: 'Everything' },
		{ id: 'workstream', label: `This workstream · ${shelfIds('workstream').length}` },
		{ id: 'question', label: `This question · ${shelfIds('question').length}` },
	];
	const whereLabel = where === 'workstream' ? 'This workstream' : where === 'question' ? 'This question' : '';
	const whereBody = (
		<div className="flex flex-wrap gap-1.5">
			{whereOptions.map((o) => {
				const on = (where ?? '') === o.id;
				return (
					<button key={o.id} type="button" aria-pressed={on} onClick={() => setScope('where', o.id ? [o.id] : [])}
						className={`rounded-full border px-2.5 py-1 text-xs ${on ? 'border-primary bg-primary-soft text-primary' : 'border-border hover:bg-accent/50'}`}>
						{o.label}
					</button>
				);
			})}
		</div>
	);
	const setDates = (a: string, b: string) => setScope('published', a || b ? [a || '1900-01', b || '2100-12'] : []);
	const datesLabel = from || to ? `${from && from !== '1900-01' ? periodLabel(from) : 'Any'} – ${to && to !== '2100-12' ? periodLabel(to) : 'now'}` : '';

	const geo = <Pills options={CONTINENTS.map((c) => ({ value: c, label: c }))} picked={continents} onChange={(v) => setScope('continents', v)} />;
	const pubs = <Pills options={PUBLISHERS.map((p) => ({ value: p.value, label: p.value }))} picked={publishers} onChange={(v) => setScope('publishers', v)} />;
	// Published: quick ranges as pills; "Custom…" shows the From and To months
	const lastYear = (() => { const d = new Date(); return `${d.getFullYear() - 1}-${String(d.getMonth() + 1).padStart(2, '0')}`; })();
	const presets: [string, string[]][] = [['Any time', []], ['Last year', [lastYear, '2100-12']], ['Since 2023', ['2023-01', '2100-12']]];
	const current = scope.published ?? [];
	const preset = presets.find(([, v]) => v.join() === current.join())?.[0];
	const showMonths = customDates || (current.length > 0 && !preset);
	const dates = (
		<>
			<div className="flex flex-wrap gap-1.5">
				{presets.map(([label, value]) => (
					<button key={label} type="button" aria-pressed={preset === label && !customDates} onClick={() => { setCustomDates(false); setScope('published', value); }}
						className={`rounded-full border px-2.5 py-1 text-xs ${preset === label && !customDates ? 'border-primary bg-primary-soft text-primary' : 'border-border hover:bg-accent/50'}`}>
						{label}
					</button>
				))}
				<button type="button" aria-pressed={showMonths} onClick={() => setCustomDates(true)}
					className={`rounded-full border px-2.5 py-1 text-xs ${showMonths ? 'border-primary bg-primary-soft text-primary' : 'border-border hover:bg-accent/50'}`}>
					Custom…
				</button>
			</div>
			{showMonths && <div className="grid grid-cols-2 gap-2 text-xs">
				<label className="space-y-1">
					<span className="text-muted-foreground">From</span>
					<input type="month" value={from === '1900-01' ? '' : from} onChange={(e) => setDates(e.target.value, to)} className={`${CONTROL} w-full px-2`} />
				</label>
				<label className="space-y-1">
					<span className="text-muted-foreground">To</span>
					<input type="month" value={to === '2100-12' ? '' : to} onChange={(e) => setDates(from, e.target.value)} className={`${CONTROL} w-full px-2`} />
				</label>
			</div>}
			{current.length > 0 && <p className="text-xs text-muted-foreground">Undated documents are left out once you set dates.</p>}
		</>
	);

	if (!wide) {
		const set = continents.length + publishers.length + (datesLabel ? 1 : 0) + (where ? 1 : 0) + (scoreLabel ? 1 : 0);
		return (
			<div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Search within">
				<SourceSwitch />
				<ScopeButton icon={SlidersHorizontal} label="Scope" picked={set ? `Scope · ${set}` : ''} onClear={() => { setScope('continents', []); setScope('publishers', []); setScope('published', []); setScope('where', []); setScore([]); }}>
					<div className="space-y-3">
						{inWorkstream && <section aria-label="Where"><h5 className="mb-1.5 text-xs font-medium">Where</h5>{whereBody}</section>}
						<section aria-label="Geography"><h5 className="mb-1.5 text-xs font-medium">Geography</h5>{geo}</section>
						<section aria-label="Publisher"><h5 className="mb-1.5 text-xs font-medium">Publisher</h5>{pubs}</section>
						<section aria-label="Published" className="space-y-1.5"><h5 className="text-xs font-medium">Published</h5>{dates}</section>
						{/* Last: it narrows the results now, the rest shape the next search */}
						<section aria-label="Similarity"><h5 className="mb-1 text-xs font-medium">Similarity</h5><ScoreChoices /></section>
					</div>
				</ScopeButton>
				{whereLabel && <Chip label={`◆ ${whereLabel}`} onRemove={() => setScope('where', [])} />}
				{continents.map((c) => <Chip key={c} label={c} onRemove={() => setScope('continents', continents.filter((x) => x !== c))} />)}
				{publishers.map((p) => <Chip key={p} label={p} onRemove={() => setScope('publishers', publishers.filter((x) => x !== p))} />)}
				{datesLabel && <Chip label={datesLabel} onRemove={() => setScope('published', [])} />}
				{scoreLabel && <Chip label={`Similarity ${scoreLabel}`} onRemove={() => setScore([])} />}
			</div>
		);
	}

	return (
		<div className="flex flex-wrap items-center gap-2" role="group" aria-label="Search within">
			<SourceSwitch />
			{/* Shapes the next search (the Filter results column narrows what's already found) */}
			<span className="text-xs text-muted-foreground">Scope</span>
			{inWorkstream && (
				<ScopeButton icon={Diamond} label="Where" picked={whereLabel} onClear={() => setScope('where', [])}>{whereBody}</ScopeButton>
			)}
			<ScopeButton icon={Globe} label="Geography" picked={summary(continents)} onClear={() => setScope('continents', [])}>{geo}</ScopeButton>
			<ScopeButton icon={Building2} label="Publisher" picked={summary(publishers)} onClear={() => setScope('publishers', [])}>{pubs}</ScopeButton>
			<ScopeButton icon={CalendarRange} label="Published" picked={datesLabel} onClear={() => setScope('published', [])}>{dates}</ScopeButton>
			{/* Last: the scopes shape the next search; Similarity narrows what's found */}
			<ScoreButton />
		</div>
	);
}
