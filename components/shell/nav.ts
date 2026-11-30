/** The sidebar's pages. `soon` items show but don't link yet. */
export type NavItem = { label: string; href: string; icon: 'workstreams' | 'explore' | 'sources'; soon?: boolean };

export const NAV_ITEMS: readonly NavItem[] = [
	{ label: 'Workstreams', href: '/workstreams', icon: 'workstreams' },
	{ label: 'Explore', href: '/graph', icon: 'explore' },
	{ label: 'Library', href: '/sources', icon: 'sources' },
];

/** Whether a nav item is the page being shown (its own path or one under it). */
export function isActive(item: NavItem, pathname: string): boolean {
	return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/** Remembers whether the sidebar is folded to icons. */
export const SIDEBAR_FOLDED_KEY = 'lantern:sidebar-folded';
/** The workstreams pinned to the top of the sidebar (ids), in this browser */
export const PINNED_KEY = 'lantern:pinned-workstreams';
/** How many workstreams the sidebar lists; the rest are under "See all" */
export const SIDEBAR_WORKSTREAMS = 5;

export type SidebarWorkstream = { id: string; name: string; updatedAt: string };

/**
 * The workstreams the sidebar lists: pinned ones first, then the most recently changed, at most `max`;
 * the open one is always there (it takes the last place if it wouldn't make the cut).
 */
export function sidebarWorkstreams<T extends SidebarWorkstream>(all: readonly T[], pinned: readonly string[], openId: string | null, max = SIDEBAR_WORKSTREAMS): T[] {
	const recent = [...all].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
	const ordered = [...recent.filter((w) => pinned.includes(w.id)), ...recent.filter((w) => !pinned.includes(w.id))];
	const shown = ordered.slice(0, max);
	const open = openId ? ordered.find((w) => w.id === openId) : undefined;
	if (open && !shown.includes(open)) shown[Math.max(0, shown.length - 1)] = open;
	return shown;
}

/** The open workstream's three places, and which one a page is */
export type Place = 'brief' | 'explore' | 'report';
export const placeHref = (id: string, place: Place) => (place === 'explore' ? `/graph?ws=${id}` : `/workstreams/${id}?tab=${place}`);
export function placeOf(pathname: string, tab: string | null): Place | null {
	if (pathname === '/graph' || pathname.startsWith('/graph/')) return 'explore';
	if (/^\/workstreams\/[^/]+$/.test(pathname)) return tab === 'report' ? 'report' : 'brief';
	return null;
}
