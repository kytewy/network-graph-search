import Link from 'next/link';
import type { Metadata } from 'next';
import { NewWorkstreamDialog } from '@/components/workstreams/NewWorkstreamDialog';
import { dueLine } from '@/lib/workstreams/steps';
import { WorkstreamTable, type Row } from '@/components/workstreams/WorkstreamTable';
import { listWorkstreams } from '@/lib/workstreams/store';
import { formatAdded } from '@/lib/sources/list';
import { Notice, UndoArchive, WorkstreamMenu } from '@/components/workstreams/WorkstreamMenu';
import type { Workstream } from '@/lib/workstreams/store';

export const metadata: Metadata = { title: 'Workstreams · Lantern' };
export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<{ archived?: string; deleted?: string }> };

/** Every piece of research in one place: what it's for, where it is, what's in it. Archived ones fold away at the end */
export default async function WorkstreamsPage({ searchParams }: Props) {
	const all = await listWorkstreams().catch(() => null);
	const list = all?.filter((w) => !w.archivedAt) ?? null;
	const archived = all?.filter((w) => w.archivedAt) ?? [];
	const { archived: justArchived, deleted } = await searchParams;
	const archivedName = all?.find((w) => w.id === justArchived)?.name;
	return (
		<main className="h-screen overflow-y-auto bg-background">
			<div className="mx-auto max-w-5xl px-8 py-7 flex flex-col gap-5">
				<header className="flex flex-wrap items-center gap-3">
					<div className="flex-1">
						<h1 className="text-2xl font-semibold">Workstreams</h1>
						<p className="text-[13px] text-muted-foreground mt-0.5">Each one has a goal, the documents behind it, and the report it ends in</p>
					</div>
					<NewWorkstreamDialog />
				</header>
				{/* What just happened: archived (with Undo) or deleted */}
				{archivedName && (
					<Notice>
						<span className="flex-1">Archived “{archivedName}”</span>
						<UndoArchive id={justArchived!} />
					</Notice>
				)}
				{deleted && <Notice>Deleted “{deleted}”</Notice>}
				{list === null ? (
					<div role="alert" className="rounded-xl border border-border bg-card p-5 text-sm">
						<p className="font-medium">Can't reach the database</p>
						<p className="text-muted-foreground mt-1">Start it with <code>docker compose up db</code>, then refresh.</p>
					</div>
				) : list.length === 0 ? (
					<div className="rounded-xl border border-dashed border-border p-10 text-center text-sm">
						<p className="font-medium">No workstreams yet</p>
						<p className="text-muted-foreground mt-1">Start one for each question you're researching, like "Which AI rules bind our bank, and when?"</p>
					</div>
				) : (
					<WorkstreamTable rows={list.map(rowOf)} />
				)}
				{archived.length > 0 && (
					<details className="text-sm">
						<summary className="cursor-pointer text-[13px] text-muted-foreground">Archived ({archived.length})</summary>
						<ul className="mt-2 divide-y divide-border rounded-xl border border-border bg-card px-4">
							{archived.map((w) => (
								<li key={w.id} className="flex items-center gap-3 py-2">
									<Link href={`/workstreams/${w.id}`} className="min-w-0 flex-1 truncate text-muted-foreground hover:text-foreground">{w.name}</Link>
									<WorkstreamMenu ws={summaryOf(w)} />
								</li>
							))}
						</ul>
					</details>
				)}
			</div>
		</main>
	);
}

const DAY = 86_400_000;
/** One row of the table: its summary for the ⋯ menu, plus what the columns show */
function rowOf(w: Workstream): Row {
	const due = w.dueOn ? new Date(w.dueOn) : null;
	return {
		...summaryOf(w),
		goal: w.goal,
		answered: w.answered,
		due: dueLine(due)?.replace(/^Due /, '') ?? null,
		dueSoon: Boolean(due && due.getTime() - Date.now() < 7 * DAY),
		dueOn: due ? due.toISOString().slice(0, 10) : null,
		documents: w.documents,
		updated: formatAdded(new Date(w.updatedAt)),
		updatedAt: new Date(w.updatedAt).toISOString(),
	};
}

const summaryOf = (w: Workstream) => ({ id: w.id, name: w.name, archived: Boolean(w.archivedAt), questions: w.questions, chats: w.chats, saved: w.saved, searches: w.searches });
