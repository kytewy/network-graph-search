'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Diamond, FileText, Network, NotebookPen, Star } from 'lucide-react';
import { useCurrentWorkstream } from '@/lib/workstreams/current';
import { PINNED_KEY, placeHref, placeOf, sidebarWorkstreams, type Place, type SidebarWorkstream } from './nav';

const PLACES: { id: Place; label: string; Icon: typeof FileText }[] = [
	{ id: 'brief', label: 'Brief', Icon: NotebookPen },
	{ id: 'explore', label: 'Explore', Icon: Network },
	{ id: 'report', label: 'Report', Icon: FileText },
];

const readPins = (): string[] => { try { return JSON.parse(localStorage.getItem(PINNED_KEY) ?? '[]'); } catch { return []; } };

/**
 * The sidebar's workstreams: pinned ones, then the most recent (up to 5), "See all" for the rest. The open one
 * (on its page, or open in Explore) expands to its three places: Brief, Explore and Report.
 */
export function SidebarWorkstreams({ folded }: { folded: boolean }) {
	const pathname = usePathname() ?? '';
	const tab = useSearchParams()?.get('tab') ?? null;
	const inExplore = useCurrentWorkstream((s) => s.current?.id ?? null);
	const onPage = pathname.match(/^\/workstreams\/([^/]+)$/)?.[1] ?? null;
	const openId = onPage ?? inExplore;
	const [all, setAll] = useState<SidebarWorkstream[]>([]);
	const [pins, setPins] = useState<string[]>([]);

	// Reloaded on each page change, so new, renamed, archived and deleted ones show
	useEffect(() => {
		setPins(readPins());
		fetch('/api/workstreams').then((r) => (r.ok ? r.json() : [])).then(setAll).catch(() => setAll([]));
	}, [pathname]);

	const togglePin = (id: string) => {
		const next = pins.includes(id) ? pins.filter((p) => p !== id) : [...pins, id];
		setPins(next);
		try { localStorage.setItem(PINNED_KEY, JSON.stringify(next)); } catch {}
	};

	const shown = sidebarWorkstreams(all, pins, openId);
	const place = placeOf(pathname, tab);
	const row = `flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] ${folded ? 'justify-center' : ''}`;
	const idle = 'text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground';
	const on = 'bg-sidebar-accent font-medium text-sidebar-accent-foreground';

	return (
		<div className="flex flex-col gap-0.5" data-testid="sidebar-workstreams">
			{shown.map((w) => {
				const open = w.id === openId;
				const pinned = pins.includes(w.id);
				return (
					<div key={w.id}>
						<div className="group relative">
							<Link href={`/workstreams/${w.id}`} title={folded ? w.name : undefined}
								className={`${row} ${open ? 'font-semibold text-sidebar-foreground' : idle}`}>
								<Diamond className={`size-3.5 shrink-0 ${open ? 'fill-primary text-primary' : ''}`} aria-hidden />
								{!folded && <span className="min-w-0 flex-1 truncate pr-5">{w.name}</span>}
							</Link>
							{!folded && (
								<button type="button" onClick={() => togglePin(w.id)} aria-pressed={pinned}
									aria-label={`${pinned ? 'Unpin' : 'Pin'} ${w.name}`} title={pinned ? 'Unpin' : 'Pin to the top'}
									className={`absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 hover:bg-sidebar-accent ${pinned ? 'text-primary' : 'text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100'}`}>
									<Star className={`size-3 ${pinned ? 'fill-primary' : ''}`} aria-hidden />
								</button>
							)}
						</div>
						{/* The open workstream's three places */}
						{open && (
							<div className={folded ? '' : 'ml-[17px] border-l border-sidebar-border pl-1.5'}>
								{PLACES.map(({ id, label, Icon }) => (
									<Link key={id} href={placeHref(w.id, id)} aria-current={place === id ? 'page' : undefined} title={folded ? label : undefined}
										className={`${row} ${place === id ? on : idle}`}>
										<Icon className="size-4 shrink-0" aria-hidden />
										{!folded && label}
									</Link>
								))}
							</div>
						)}
					</div>
				);
			})}
			{/* No workstream open: Explore still works, kept in this browser only */}
			{!openId && (
				<Link href="/graph" aria-current={place === 'explore' ? 'page' : undefined} title={folded ? 'Explore (not saved)' : undefined}
					className={`${row} ${place === 'explore' ? on : idle}`}>
					<Network className="size-4 shrink-0" aria-hidden />
					{!folded && <span>Explore <span className="text-[11px] font-normal text-muted-foreground">(not saved)</span></span>}
				</Link>
			)}
			{!folded && all.length > shown.length && (
				<Link href="/workstreams" className="px-2.5 py-1 text-[12.5px] text-primary hover:underline">See all ({all.length}) →</Link>
			)}
		</div>
	);
}
