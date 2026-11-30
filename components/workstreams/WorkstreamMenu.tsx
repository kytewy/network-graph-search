'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { requestJson } from '@/lib/api/http';
import { leaveWorkstream, useCurrentWorkstream } from '@/lib/workstreams/current';

export type WorkstreamSummary = { id: string; name: string; archived: boolean; questions: number; chats: number; saved: number; searches: number };

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** A workstream that's going away stops being the one Explore saves into */
function closeIfOpen(id: string) {
	if (useCurrentWorkstream.getState().current?.id === id) leaveWorkstream();
}

/** Archive (or restore) a workstream; true when it worked */
export async function setArchived(id: string, archived: boolean) {
	await requestJson(`/api/workstreams/${id}`, { method: 'PATCH', body: JSON.stringify({ archived }) }, archived ? 'Couldn’t archive it' : 'Couldn’t restore it');
	if (archived) closeIfOpen(id);
}

/**
 * "⋯" on a workstream: Archive (or Restore) at once, with Undo on the list; Delete… only after a confirmation
 * that says exactly what goes (and offers Archive instead). On its own page, both lead back to the list.
 */
export function WorkstreamMenu({ ws, onPage = false }: { ws: WorkstreamSummary; onPage?: boolean }) {
	const router = useRouter();
	const [confirming, setConfirming] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');

	async function archive(on: boolean) {
		setError('');
		try {
			await setArchived(ws.id, on);
			if (on) router.push(`/workstreams?archived=${ws.id}`);
			else router.refresh();
		} catch (e) {
			setError(e instanceof Error ? e.message : 'Something went wrong');
		}
	}

	async function remove() {
		setBusy(true);
		setError('');
		try {
			await requestJson(`/api/workstreams/${ws.id}`, { method: 'DELETE' }, 'Couldn’t delete it');
			closeIfOpen(ws.id);
			setConfirming(false);
			router.push(`/workstreams?deleted=${encodeURIComponent(ws.name)}`);
			router.refresh();
		} catch (e) {
			setError(e instanceof Error ? e.message : 'Something went wrong');
		} finally {
			setBusy(false);
		}
	}

	return (
		<>
			{/* Not modal: a modal menu that opens a dialog can leave the page unclickable after the dialog closes */}
			<DropdownMenu modal={false}>
				<DropdownMenuTrigger asChild>
					<Button variant={onPage ? 'outline' : 'ghost'} size="icon" aria-label={`More for ${ws.name}`} className={onPage ? '' : 'h-7 w-7'}>
						<MoreHorizontal className="h-4 w-4" aria-hidden />
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end" className="w-44">
					<DropdownMenuItem onSelect={() => void archive(!ws.archived)}>{ws.archived ? 'Restore' : 'Archive'}</DropdownMenuItem>
					<DropdownMenuItem onSelect={() => requestAnimationFrame(() => setConfirming(true))} className="text-destructive focus:text-destructive">Delete…</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
			{error && !confirming && <span role="alert" className="text-xs text-destructive">{error}</span>}
			<Dialog open={confirming} onOpenChange={setConfirming}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Delete “{ws.name}”?</DialogTitle>
						<DialogDescription>
							This removes its brief, {plural(ws.questions, 'question')}, {plural(ws.chats, 'chat')}, {plural(ws.saved, 'saved answer')} and{' '}
							{plural(ws.searches, 'search')}. Documents stay in your library.
						</DialogDescription>
					</DialogHeader>
					<p className="text-sm font-medium">This can’t be undone.</p>
					{error && <p role="alert" className="text-xs text-destructive">{error}</p>}
					<DialogFooter className="gap-2">
						<Button variant="outline" onClick={() => setConfirming(false)}>Cancel</Button>
						{!ws.archived && <Button variant="outline" onClick={() => { setConfirming(false); void archive(true); }}>Archive instead</Button>}
						<Button variant="destructive" disabled={busy} onClick={() => void remove()}>{busy ? 'Deleting…' : 'Delete'}</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</>
	);
}

/** "Undo" in the message after archiving: brings it straight back */
export function UndoArchive({ id }: { id: string }) {
	const router = useRouter();
	return (
		<button type="button" className="font-medium underline" onClick={async () => { await setArchived(id, false); router.replace('/workstreams'); router.refresh(); }}>
			Undo
		</button>
	);
}

/** The message after archiving or deleting: clears itself (and its ?archived= / ?deleted= from the address) */
export function useClearNoticeLater(ms = 6_000) {
	const router = useRouter();
	useEffect(() => {
		const t = setTimeout(() => router.replace('/workstreams', { scroll: false }), ms);
		return () => clearTimeout(t);
	}, [router, ms]);
}

export function Notice({ children }: { children: React.ReactNode }) {
	useClearNoticeLater();
	return <p role="status" className="flex gap-2 rounded-lg bg-foreground px-4 py-2 text-sm text-background">{children}</p>;
}
