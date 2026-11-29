import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { StepBar } from '@/components/workstreams/StepBar';
import { dueLine } from '@/lib/workstreams/steps';
import { documentSources, getSession, getWorkstream } from '@/lib/workstreams/store';
import { summarise } from '@/lib/workstreams/summary';
import { EditWorkstreamDialog } from '@/components/workstreams/EditWorkstreamDialog';
import { SOURCE_LABELS, type Source } from '@/lib/sources/list';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const w = await getWorkstream((await params).id).catch(() => null);
	return { title: `${w?.name ?? 'Workstream'} · Lantern` };
}

/** One workstream: its name, goal and due date, and the five steps it moves through */
export default async function WorkstreamPage({ params }: Props) {
	const w = await getWorkstream((await params).id);
	if (!w) notFound();
	const due = dueLine(w.dueOn && new Date(w.dueOn));
	const { searches, chats, documents } = summarise((await getSession(w.id))?.session);
	const sources = await documentSources(documents.map((d) => d.id)).catch(() => new Map<string, string>());
	return (
		<main className="h-screen overflow-y-auto bg-background">
			<div className="mx-auto max-w-5xl px-8 py-7 flex flex-col gap-5">
				<Link href="/workstreams" className="text-[13px] text-muted-foreground hover:text-foreground">← Workstreams</Link>
				<header className="flex flex-wrap items-start gap-3">
					<div className="min-w-0 flex-1">
						<h1 className="text-2xl font-semibold">{w.name}</h1>
						<p className="text-[13px] text-muted-foreground mt-1">
							{w.goal ? `Purpose: ${w.goal}` : 'No purpose yet: add one so the AI knows what you’re answering'}
							{due && ` · ${due}`}
						</p>
					</div>
					<EditWorkstreamDialog
						id={w.id}
						label={w.goal ? 'Edit' : 'Add a purpose'}
						initial={{ name: w.name, goal: w.goal ?? undefined, dueOn: w.dueOn ? new Date(w.dueOn).toISOString().slice(0, 10) : undefined }}
					/>
					{/* Its searches and chats come back in Explore, and save there as you work */}
					<Link href={`/graph?ws=${w.id}`} className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90">
						Open in Explore →
					</Link>
				</header>
				<StepBar step={w.step} />
				{/* What it holds, from its saved session; open it in Explore to add to it */}
				<div className="grid gap-4 md:grid-cols-[1fr_1fr_1.2fr]">
					<Card title="Searches" count={searches.length} empty="No searches yet">
						{searches.map((q) => (
							<li key={q.query} className="flex items-baseline gap-2 py-1.5">
								<span className="min-w-0 flex-1 truncate">⌕ {q.query}</span>
								<span className="text-xs tabular-nums text-muted-foreground">{q.topK}</span>
							</li>
						))}
					</Card>
					{/* Each chat is one question the workstream is answering: its goal, or its first question */}
					<Card title="Questions" count={chats.length} empty="Each chat is a question: give one a goal in Explore">
						{chats.map((c) => (
							<li key={c.id} className="py-1.5">
								<div className="flex items-baseline gap-2">
									<span className="min-w-0 flex-1 truncate font-medium">{c.name}</span>
									<span className={`rounded px-1.5 text-[11px] ${c.questions ? 'bg-ok/10 text-ok' : 'bg-muted text-muted-foreground'}`}>
										{c.questions ? `answered · ${c.questions}` : 'open'}
									</span>
								</div>
								{(c.goal || c.last) && <p className="line-clamp-2 text-xs text-muted-foreground">{c.goal ?? `“${c.last}”`}</p>}
							</li>
						))}
					</Card>
					<Card title="Documents" count={documents.length} empty="Documents you add to a chat appear here">
						{documents.map((d) => (
							<li key={d.id} className="flex items-baseline gap-2 py-1.5">
								<span aria-hidden className={`h-2.5 w-2.5 shrink-0 translate-y-0.5 rounded-full border ${d.cited ? 'border-lit bg-lit' : 'border-muted-foreground/50'}`} />
								<span className="min-w-0 flex-1 truncate">{d.title}</span>
								<span className="whitespace-nowrap text-xs text-muted-foreground">
									{SOURCE_LABELS[sources.get(d.id) as Source] ?? ''}
									{d.cited > 0 && ` · cited ${d.cited}×`}
								</span>
							</li>
						))}
					</Card>
				</div>
			</div>
		</main>
	);
}

/** One of the three lists: a title with its count, its rows, or a line saying what will go there */
function Card({ title, count, empty, children }: { title: string; count: number; empty: string; children: React.ReactNode }) {
	return (
		<section aria-label={title} className="rounded-xl border border-border bg-card p-4 text-sm">
			<h2 className="mb-1 flex items-baseline gap-2 font-medium">
				{title}
				<span className="ml-auto text-xs font-normal tabular-nums text-muted-foreground">{count}</span>
			</h2>
			{count === 0 ? <p className="py-1.5 text-xs text-muted-foreground">{empty}</p> : <ul className="max-h-96 divide-y divide-border overflow-y-auto">{children}</ul>}
		</section>
	);
}
