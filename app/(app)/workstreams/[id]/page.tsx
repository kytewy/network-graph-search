import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { StepBar } from '@/components/workstreams/StepBar';
import { dueLine } from '@/lib/workstreams/steps';
import { documentSources, getSession, getWorkstream } from '@/lib/workstreams/store';
import { summarise } from '@/lib/workstreams/summary';
import { questionsOf } from '@/lib/workstreams/questions';
import { savedAnswers } from '@/lib/workstreams/reports';
import { formatAdded } from '@/lib/sources/format';
import { EditWorkstreamDialog } from '@/components/workstreams/EditWorkstreamDialog';
import { SOURCE_LABELS, type Source } from '@/lib/sources/list';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const w = await getWorkstream((await params).id).catch(() => null);
	return { title: `${w?.name ?? 'Workstream'} · Lantern` };
}

/** One workstream: its name (the topic), its questions, what it has collected, and the five steps it moves through */
export default async function WorkstreamPage({ params }: Props) {
	const w = await getWorkstream((await params).id);
	if (!w) notFound();
	const due = dueLine(w.dueOn && new Date(w.dueOn));
	const session = (await getSession(w.id))?.session;
	const { searches, documents } = summarise(session);
	// Its questions are chats in Explore; an older workstream's purpose shows as question 1
	const questions = questionsOf(session, w.goal);
	const editing = { name: w.name, questions, dueOn: w.dueOn ? new Date(w.dueOn).toISOString().slice(0, 10) : undefined };
	// Saved answers, grouped under their question in the questions' order (others last)
	const saved = await savedAnswers(w.id).catch(() => []);
	const order = (q: string | null) => { const i = questions.findIndex((x) => x.text === q); return i < 0 ? questions.length : i; };
	const report = [...saved].sort((a, b) => order(a.question) - order(b.question));
	const docsIn = (receipt: unknown) => (receipt && typeof receipt === 'object' && Array.isArray((receipt as { documents?: unknown[] }).documents) ? (receipt as { documents: unknown[] }).documents.length : 0);
	const sources = await documentSources(documents.map((d) => d.id)).catch(() => new Map<string, string>());
	return (
		<main className="h-screen overflow-y-auto bg-background">
			<div className="mx-auto max-w-5xl px-8 py-7 flex flex-col gap-5">
				<Link href="/workstreams" className="text-[13px] text-muted-foreground hover:text-foreground">← Workstreams</Link>
				<header className="flex flex-wrap items-start gap-3">
					<div className="min-w-0 flex-1">
						<h1 className="text-2xl font-semibold">{w.name}</h1>
						<p className="text-[13px] text-muted-foreground mt-1">
							{[due, `${questions.length} question${questions.length === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}
						</p>
					</div>
					<EditWorkstreamDialog id={w.id} initial={editing} />
					{/* Its searches and chats come back in Explore, and save there as you work */}
					<Link href={`/graph?ws=${w.id}`} className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90">
						Open in Explore →
					</Link>
				</header>
				<StepBar step={w.step} />
				{/* The questions it's answering come first: each is a chat in Explore */}
				<section aria-label="Questions" className="rounded-xl border border-border bg-card p-4 text-sm">
					<h2 className="mb-1 flex items-baseline gap-2 font-medium">
						Questions
						<span className="ml-auto text-xs font-normal tabular-nums text-muted-foreground">{questions.length}</span>
					</h2>
					<ol className="divide-y divide-border">
						{questions.map((q, i) => (
							<li key={q.id} className="flex items-baseline gap-3 py-2">
								<span className="w-4 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{i + 1}</span>
								<span className="min-w-0 flex-1">{q.text}</span>
								<span className={`shrink-0 rounded px-1.5 text-[11px] ${q.answers ? 'bg-ok/10 text-ok' : 'bg-muted text-muted-foreground'}`}>
									{q.answers ? `answered · ${q.answers}` : 'open'}
								</span>
							</li>
						))}
					</ol>
					<EditWorkstreamDialog id={w.id} initial={{ ...editing, questions: [...questions, { text: '' }] }}
						trigger={<button type="button" className="mt-2 text-[13px] text-primary hover:underline">+ Add a question</button>} />
				</section>
				{/* Answers saved with "Save to report" in Explore, under their question */}
				<section aria-label="Report" className="rounded-xl border border-border bg-card p-4 text-sm">
					<h2 className="mb-1 flex items-baseline gap-2 font-medium">
						Report
						<span className="ml-auto text-xs font-normal tabular-nums text-muted-foreground">{report.length} saved</span>
					</h2>
					{report.length === 0 ? (
						<p className="py-1.5 text-xs text-muted-foreground">Answers you save with ☆ Save to report in Explore are kept here, by question, with what they were based on.</p>
					) : (
						<ul className="divide-y divide-border">
							{report.map((a) => {
								const i = order(a.question);
								return (
									<li key={a.turnId} className="py-2">
										<p className="text-xs text-muted-foreground">{a.question ? `${i < questions.length ? `${i + 1} · ` : ''}${a.question}` : 'No question'}</p>
										<p className="text-[13px] font-medium">{a.title}</p>
										<p className="line-clamp-2 text-[13px] text-muted-foreground">{a.body.replace(/[*#_`>]/g, "")}</p>
										<p className="mt-0.5 text-xs text-muted-foreground">{formatAdded(new Date(a.createdAt))} · {docsIn(a.receipt)} documents sent</p>
									</li>
								);
							})}
						</ul>
					)}
				</section>
				{/* What it has collected, from its saved session */}
				<div className="grid gap-4 md:grid-cols-2">
					<Card title="Searches" count={searches.length} empty="No searches yet">
						{searches.map((q) => (
							<li key={q.query} className="flex items-baseline gap-2 py-1.5">
								<span className="min-w-0 flex-1 truncate">⌕ {q.query}</span>
								<span className="text-xs tabular-nums text-muted-foreground">{q.topK}</span>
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
