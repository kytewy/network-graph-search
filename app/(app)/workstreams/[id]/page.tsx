import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { StepBar } from '@/components/workstreams/StepBar';
import { STEPS, dueLine, type StepId } from '@/lib/workstreams/steps';
import { documentSources, getSession, getWorkstream } from '@/lib/workstreams/store';
import { summarise } from '@/lib/workstreams/summary';
import { questionsOf } from '@/lib/workstreams/questions';
import { savedAnswers } from '@/lib/workstreams/reports';
import { formatAdded } from '@/lib/sources/format';
import { EditWorkstreamDialog } from '@/components/workstreams/EditWorkstreamDialog';
import { WorkstreamMenu } from '@/components/workstreams/WorkstreamMenu';
import { SOURCE_LABELS, type Source } from '@/lib/sources/list';
import { FoundSources } from '@/components/workstreams/FoundSources';
import { foundSources } from '@/lib/workstreams/found';
import { exaConfigured } from '@/lib/exa/client';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const w = await getWorkstream((await params).id).catch(() => null);
	return { title: `${w?.name ?? 'Workstream'} · Lantern` };
}

/**
 * One workstream: its name (the topic) and the five steps as tabs. Each tab shows only its step: Brief (the
 * questions), Collect (sources and searches), Analyze (each question's chat), Report (saved answers), Monitor.
 * It opens on the step the work is at; ?tab= opens another.
 */
export default async function WorkstreamPage({ params, searchParams }: Props) {
	const w = await getWorkstream((await params).id);
	if (!w) notFound();
	const asked = (await searchParams).tab;
	const tab: StepId = STEPS.some((s) => s.id === asked) ? (asked as StepId) : w.step;
	const due = dueLine(w.dueOn && new Date(w.dueOn));
	const session = (await getSession(w.id))?.session;
	const { searches, documents } = summarise(session);
	// Its questions are chats in Explore; an older workstream's purpose shows as question 1
	const questions = questionsOf(session, w.goal);
	const editing = { name: w.name, questions, dueOn: w.dueOn ? new Date(w.dueOn).toISOString().slice(0, 10) : undefined };
	// Saved answers sit under their question; ones from a chat that isn't a question are listed after
	const saved = await savedAnswers(w.id).catch(() => []);
	const savedFor = (q: { id: string; text: string }) => saved.filter((a) => a.chatId === q.id || (!a.chatId && a.question === q.text));
	const loose = saved.filter((a) => !questions.some((q) => savedFor(q).includes(a)));
	const docsIn = (receipt: unknown) => (receipt && typeof receipt === 'object' && Array.isArray((receipt as { documents?: unknown[] }).documents) ? (receipt as { documents: unknown[] }).documents.length : 0);
	const found = await foundSources(w.id).catch(() => []);
	const sources = await documentSources(documents.map((d) => d.id)).catch(() => new Map<string, string>());
	const fromWeb = documents.filter((d) => ['link', 'web'].includes(sources.get(d.id) ?? '')).length;
	const status = (q: { answers: number }) => (
		<span className={`shrink-0 rounded px-1.5 text-[11px] ${q.answers ? 'bg-ok/10 text-ok' : 'bg-muted text-muted-foreground'}`}>{q.answers ? `answered · ${q.answers}` : 'open'}</span>
	);
	const addQuestion = (
		<EditWorkstreamDialog id={w.id} initial={{ ...editing, questions: [...questions, { text: '' }] }}
			trigger={<button type="button" className="mt-2 text-[13px] text-primary hover:underline">+ Add a question</button>} />
	);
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
					<WorkstreamMenu onPage ws={{ id: w.id, name: w.name, archived: Boolean(w.archivedAt), questions: questions.length, chats: w.chats, saved: saved.length, searches: searches.length }} />
					{/* Its searches and chats come back in Explore, and save there as you work */}
					<Link href={`/graph?ws=${w.id}`} className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90">
						Open in Explore →
					</Link>
				</header>
				{w.archivedAt && (
					<p role="status" className="rounded-lg border border-border bg-muted px-4 py-2 text-[13px] text-muted-foreground">
						Archived: hidden from the list and from Explore’s switcher. Restore it from the ⋯ menu.
					</p>
				)}
				<StepBar id={w.id} step={w.step} open={tab} />
				{/* Brief: the topic's questions, each a chat in Explore */}
				{tab === 'brief' && (
					<section aria-label="Questions" className="rounded-xl border border-border bg-card p-4 text-sm">
						<h2 className="mb-1 flex items-baseline gap-2 font-medium">
							Questions
							<span className="ml-auto text-xs font-normal text-muted-foreground">{due ?? 'No due date'}</span>
						</h2>
						<ol className="divide-y divide-border">
							{questions.map((q, i) => (
								<li key={q.id} className="flex items-baseline gap-3 py-2">
									<span className="w-4 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{i + 1}</span>
									<span className="min-w-0 flex-1">{q.text}</span>
								</li>
							))}
						</ol>
						{addQuestion}
					</section>
				)}
				{/* Analyze: each question's chat, and how much came from the web */}
				{tab === 'analyze' && (
					<section aria-label="Analyze" className="rounded-xl border border-border bg-card p-4 text-sm">
						<h2 className="mb-1 flex items-baseline gap-2 font-medium">
							Questions and their chats
							<span className="ml-auto text-xs font-normal text-muted-foreground">{documents.length} documents in chats · {fromWeb} from the web</span>
						</h2>
						<ol className="divide-y divide-border">
							{questions.map((q, i) => (
								<li key={q.id} className="flex items-baseline gap-3 py-2">
									<span className="w-4 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{i + 1}</span>
									<span className="min-w-0 flex-1">{q.text}</span>
									{status(q)}
									<Link href={`/graph?ws=${w.id}`} className="shrink-0 text-[13px] text-primary hover:underline">Open →</Link>
								</li>
							))}
						</ol>
					</section>
				)}
				{/* Report: saved answers under their question */}
				{tab === 'report' && (
				<section aria-label="Saved answers" className="rounded-xl border border-border bg-card p-4 text-sm">
					<h2 className="mb-1 flex items-baseline gap-2 font-medium">
						Saved answers
						<span className="ml-auto text-xs font-normal tabular-nums text-muted-foreground">
							{saved.length} saved, by question
						</span>
					</h2>
					<ol className="divide-y divide-border">
						{questions.map((q, i) => {
							const kept = savedFor(q);
							const row = (
								<>
									<span className="w-4 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{i + 1}</span>
									<span className="min-w-0 flex-1">{q.text}</span>
									{kept.length > 0 && <span className="shrink-0 rounded bg-lit-soft px-1.5 text-[11px] text-lit-foreground">★ {kept.length} saved</span>}
									{status(q)}
								</>
							);
							return (
								<li key={q.id} className="py-2">
									{kept.length === 0 ? (
										<div className="flex items-baseline gap-3">{row}</div>
									) : (
										// Its saved answers fold out underneath, with the amber edge of what's kept
										<details>
											<summary className="flex cursor-pointer list-none items-baseline gap-3 [&::-webkit-details-marker]:hidden">{row}</summary>
											<ul className="ml-7 mt-2 space-y-2 border-l-2 border-lit pl-3">
												{kept.map((a) => (
													<li key={a.turnId}>
														<p className="text-[13px] font-medium">{a.title}</p>
														<p className="line-clamp-2 text-[13px] text-muted-foreground">{a.body.replace(/[*#_`>]/g, '')}</p>
														<p className="text-xs text-muted-foreground">{formatAdded(new Date(a.createdAt))} · {docsIn(a.receipt)} documents sent</p>
													</li>
												))}
											</ul>
										</details>
									)}
								</li>
							);
						})}
					</ol>
					{loose.length > 0 && (
						<details className="border-t border-border py-2">
							<summary className="cursor-pointer text-[13px] text-muted-foreground">★ {loose.length} saved from chats that aren’t questions</summary>
							<ul className="ml-7 mt-2 space-y-2 border-l-2 border-lit pl-3">
								{loose.map((a) => (
									<li key={a.turnId}>
										<p className="text-[13px] font-medium">{a.title}</p>
										<p className="line-clamp-2 text-[13px] text-muted-foreground">{a.body.replace(/[*#_`>]/g, '')}</p>
									</li>
								))}
							</ul>
						</details>
					)}
				</section>
				)}
				{/* The written report: drafted from the saved answers above */}
				{tab === 'report' && (
					<section aria-label="Report" className="flex flex-wrap items-baseline gap-2 rounded-xl border border-dashed border-border px-4 py-3 text-sm">
						<span className="font-medium">Report draft</span>
						<span className="text-muted-foreground">Write it up from your saved answers</span>
						<span className="ml-auto text-xs text-muted-foreground">coming next</span>
					</section>
				)}
				{/* Collect: sources from the web (Exa), then its searches and documents */}
				{tab === 'collect' && <FoundSources id={w.id} questions={questions.map((q) => q.text).filter(Boolean)} initial={found} enabled={exaConfigured()} />}
				{/* Monitor: the pages its answers cite, checked for changes (page versions, coming) */}
				{tab === 'monitor' && (
					<section aria-label="Monitor" className="space-y-1 rounded-xl border border-dashed border-border px-4 py-3 text-sm">
						<p><span className="font-medium">Cited pages</span> <span className="text-muted-foreground">· check the pages your answers cite for changes</span></p>
						<p><span className="font-medium">Watch the web</span> <span className="text-muted-foreground">· new sources for your questions, on a schedule</span></p>
						<p className="text-xs text-muted-foreground">Coming with page versions</p>
					</section>
				)}
				{tab === 'collect' && (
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
				)}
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
