'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ChevronDown, Diamond } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { createAndOpen, hasWork, leaveWorkstream, openWorkstream, useCurrentWorkstream } from '@/lib/workstreams/current';
import { nameFromPurpose, stepLine, type StepId } from '@/lib/workstreams/steps';
import { useAppStore } from '@/lib/stores/app-state';
import { useContextStore } from '@/lib/stores/context-store';
import { useWorkspaceGoal } from '@/lib/workspace/keep';
import { formatAdded } from '@/lib/sources/format';

type Item = { id: string; name: string; step: StepId; updatedAt: string; searches: number; chats: number };

/**
 * The line under the goal: which workstream Explore saves to, and switching. Leaving work that isn't in a
 * workstream asks first, with "Save it first" as the easy way out.
 */
export function WorkstreamSwitcher({ onStartOver }: { onStartOver: () => void }) {
	const { current, status } = useCurrentWorkstream();
	// Re-draw as work appears or goes (a search run, a goal typed)
	const rounds = useAppStore((s) => s.rounds.length);
	const inContext = useContextStore((s) => s.contextNodes.length);
	const searched = rounds > 0;
	const hasGoal = useWorkspaceGoal((s) => s.goal.trim() !== '');
	const work = searched || hasGoal;
	const [list, setList] = useState<Item[] | null>(null);
	// Asking before leaving unsaved work: where to go next ('none' = start over)
	const [leaving, setLeaving] = useState<string | 'none' | null>(null);
	// Naming a new workstream: from the work on screen, or empty
	const [naming, setNaming] = useState<'save' | 'new' | null>(null);
	const [name, setName] = useState('');
	const [purpose, setPurpose] = useState('');
	// The name follows the purpose (or, saving, the search on screen) until you type one
	const [ownName, setOwnName] = useState(false);
	const query = useAppStore((s) => s.query);
	const shownName = ownName ? name : nameFromPurpose(purpose) || (naming === 'save' ? query.trim() : '');
	const [failed, setFailed] = useState(false);

	const load = () => fetch('/api/workstreams').then((r) => (r.ok ? r.json() : [])).then(setList).catch(() => setList([]));
	const go = async (to: string | 'none') => {
		setLeaving(null);
		if (to === 'none') return current ? leaveWorkstream() : onStartOver();
		setFailed(!(await openWorkstream(to)));
	};
	const pick = (to: string | 'none') => (!current && hasWork() ? setLeaving(to) : go(to));
	const create = async () => {
		if (!shownName.trim()) return;
		const ok = await createAndOpen(shownName.trim(), naming === 'save', purpose);
		setFailed(!ok);
		if (ok) {
			setNaming(null);
			setName('');
			setPurpose('');
			setOwnName(false);
			if (leaving) setLeaving(null);
		}
	};

	if (naming) {
		return (
			<form className="space-y-1.5 px-1 text-xs" onSubmit={(e) => { e.preventDefault(); create(); }}>
				<p className="text-muted-foreground">{naming === 'save' ? 'Save this as a workstream' : 'New workstream'}</p>
				<input autoFocus value={purpose} onChange={(e) => setPurpose(e.target.value)} maxLength={500} aria-label="Workstream purpose"
					placeholder="What are you trying to answer? (optional)"
					className="h-7 w-full rounded-md border border-border bg-card px-2 text-xs focus:border-primary focus:outline-none" />
				<div className="flex items-center gap-2">
					<input value={shownName} onChange={(e) => { setOwnName(true); setName(e.target.value); }} maxLength={120} aria-label="Workstream name"
						placeholder="Name"
						className="h-7 min-w-0 flex-1 rounded-md border border-border bg-card px-2 text-xs focus:border-primary focus:outline-none" />
					<button type="submit" className="font-medium text-primary hover:underline">{naming === 'save' ? 'Save' : 'Create'}</button>
					<button type="button" onClick={() => setNaming(null)} className="text-muted-foreground hover:underline">Cancel</button>
				</div>
			</form>
		);
	}

	if (leaving) {
		return (
			<div className="flex items-center gap-2 whitespace-nowrap px-1 text-xs" role="group" aria-label="Leave unsaved work">
				<span className="min-w-0 truncate text-muted-foreground">This work isn’t in a workstream.</span>
				<button type="button" onClick={() => setNaming('save')} className="ml-auto font-medium text-primary hover:underline">Save it first</button>
				<button type="button" onClick={() => go(leaving)} className="text-destructive hover:underline">{leaving === 'none' ? 'Clear it' : 'Leave it'}</button>
				<button type="button" onClick={() => setLeaving(null)} className="text-muted-foreground hover:underline">Cancel</button>
			</div>
		);
	}

	const state = current
		? { saving: 'Saving…', saved: 'Saved', error: 'Not saved: retrying', idle: 'Saved' }[status]
		: work ? 'Only in this browser' : '';
	return (
		<div className="flex items-center gap-2 whitespace-nowrap px-1 text-xs text-muted-foreground" data-testid="workstream-bar">
			<DropdownMenu onOpenChange={(open) => open && load()}>
				<DropdownMenuTrigger className="flex min-w-0 items-center gap-1.5 rounded-md py-0.5 hover:text-foreground" aria-label={`Workstream: ${current?.name ?? 'none'}`}>
					<Diamond aria-hidden className={`h-3 w-3 shrink-0 ${current ? 'fill-primary text-primary' : ''}`} />
					<span className={`min-w-0 truncate ${current ? 'font-medium text-foreground' : ''}`}>{current?.name ?? 'Not in a workstream'}</span>
					<ChevronDown aria-hidden className="h-3 w-3 shrink-0" />
				</DropdownMenuTrigger>
				<DropdownMenuContent align="start" className="w-72 text-xs">
					{list === null && <DropdownMenuItem disabled className="text-xs">Loading…</DropdownMenuItem>}
					{list?.map((w) => (
						<DropdownMenuItem key={w.id} onSelect={() => w.id !== current?.id && pick(w.id)} className={`flex-col items-start gap-0 text-xs ${w.id === current?.id ? 'bg-primary-soft' : ''}`}>
							<span className="font-medium">{w.name}</span>
							<span className="text-muted-foreground">{stepLine(w.step)} · updated {formatAdded(new Date(w.updatedAt)).toLowerCase()}</span>
						</DropdownMenuItem>
					))}
					<DropdownMenuSeparator />
					{!current && work ? (
						<DropdownMenuItem onSelect={() => setNaming('save')} className="text-xs text-primary">Save this as a workstream…</DropdownMenuItem>
					) : (
						<DropdownMenuItem onSelect={() => setNaming('new')} className="text-xs text-primary">+ New workstream…</DropdownMenuItem>
					)}
					{current ? (
						<DropdownMenuItem onSelect={() => pick('none')} className="text-xs">No workstream (kept in this browser only)</DropdownMenuItem>
					) : work && (
						<DropdownMenuItem onSelect={() => pick('none')} className="text-xs">Start over</DropdownMenuItem>
					)}
					<DropdownMenuItem asChild className="text-xs"><Link href="/workstreams">All workstreams →</Link></DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
			<span className={`ml-auto ${status === 'error' && current ? 'text-destructive' : ''}`} data-testid="workspace-status" title={`${rounds} ${rounds === 1 ? 'search' : 'searches'} · ${inContext} in context`}>{failed ? 'Couldn’t open or create it' : state}</span>
		</div>
	);
}
