import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { dueLine } from '@/lib/workstreams/steps';
import { getSession, getWorkstream } from '@/lib/workstreams/store';
import { summarise } from '@/lib/workstreams/summary';
import { questionsOf } from '@/lib/workstreams/questions';
import { savedAnswers } from '@/lib/workstreams/reports';
import { formatAdded } from '@/lib/sources/format';
import { EditWorkstreamDialog } from '@/components/workstreams/EditWorkstreamDialog';
import { WorkstreamMenu } from '@/components/workstreams/WorkstreamMenu';
import { BriefEditor } from '@/components/workstreams/BriefEditor';
import { SuggestQuestions } from '@/components/workstreams/SuggestQuestions';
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
 * One workstream's Brief (?tab=brief, the default: its questions and sources found for them) or Report
 * (?tab=report: saved answers by question). Explore is the graph page; the sidebar moves between the three.
 */
export default async function WorkstreamPage({ params, searchParams }: Props) {
	const w = await getWorkstream((await params).id);
	if (!w) notFound();
	const tab: 'brief' | 'report' = (await searchParams).tab === 'report' ? 'report' : 'brief';
	const due = dueLine(w.dueOn && new Date(w.dueOn));
	const session = (await getSession(w.id))?.session;
	const { searches } = summarise(session);
	// Its questions are chats in Explore; an older workstream's purpose shows as question 1
	const questions = questionsOf(session, w.goal);
	const editing = { name: w.name, questions, dueOn: w.dueOn ? new Date(w.dueOn).toISOString().slice(0, 10) : undefined };
	// Saved answers sit under their question; ones from a chat that isn't a question are listed after
	const saved = await savedAnswers(w.id).catch(() => []);
	const savedFor = (q: { id: string; text: string }) => saved.filter((a) => a.chatId === q.id || (!a.chatId && a.question === q.text));
	const loose = saved.filter((a) => !questions.some((q) => savedFor(q).includes(a)));
	const docsIn = (receipt: unknown) => (receipt && typeof receipt === 'object' && Array.isArray((receipt as { documents?: unknown[] }).documents) ? (receipt as { documents: unknown[] }).documents.length : 0);
	const found = await foundSources(w.id).catch(() => []);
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
				<header className="flex flex-wrap items-start gap-3">
					<div className="min-w-0 flex-1">
						<h1 className="text-2xl font-semibold">{w.name} <span className="font-normal text-muted-foreground">· {tab === 'report' ? 'Report' : 'Brief'}</span></h1>
						<p className="text-[13px] text-muted-foreground mt-1">
							{[due, `${questions.length} question${questions.length === 1 ? '' : 's'}`, `${questions.filter((q) => q.answers).length} answered`].filter(Boolean).join(' · ')}
						</p>
					</div>
					<EditWorkstreamDialog id={w.id} initial={editing} />
					<WorkstreamMenu onPage ws={{ id: w.id, name: w.name, archived: Boolean(w.archivedAt), questions: questions.length, chats: w.chats, saved: saved.length, searches: searches.length }} />
				</header>
				{w.archivedAt && (
					<p role="status" className="rounded-lg border border-border bg-muted px-4 py-2 text-[13px] text-muted-foreground">
						Archived: hidden from the list and from Explore’s switcher. Restore it from the ⋯ menu.
					</p>
				)}
				{/* Brief: the topic's questions, each a chat in Explore */}
				{tab === 'brief' && <BriefEditor id={w.id} initial={{ aim: w.aim, useCase: w.useCase, scope: w.scope }} />}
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
									{status(q)}
									<Link href={`/graph?ws=${w.id}`} className="shrink-0 text-[13px] text-primary hover:underline">Explore →</Link>
								</li>
							))}
						</ol>
						{addQuestion}
						<SuggestQuestions id={w.id} name={w.name} dueOn={editing.dueOn} questions={questions.map((q) => ({ id: q.id, text: q.text }))} />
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
				{/* Brief: sources found on the web for its questions (Exa), to add or dismiss */}
				{tab === 'brief' && <FoundSources id={w.id} questions={questions.map((q) => q.text).filter(Boolean)} initial={found} enabled={exaConfigured()} />}
			</div>
		</main>
	);
}

