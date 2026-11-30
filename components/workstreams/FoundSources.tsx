'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CONTROL } from '@/components/ui/control';
import { AddLinkDialog } from '@/components/sources/AddLinkDialog';
import type { Node } from '@/lib/config/types';

export type Found = { url: string; title: string; publisher: string | null; published: string | null; why: string; question: string | null; inLibrary: boolean };
type Run = { startedAt: number; steps: number; stop: AbortController };

const clock = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };

/**
 * "Found sources": ask Exa's agent for sources on one of the workstream's questions; what it finds waits
 * here until you add it to the library or dismiss it. Each link only ever shows once per workstream.
 */
export function FoundSources({ id, questions, initial, enabled = true, defaultQuestion, onChat, onCount }: {
	id: string; questions: string[]; initial?: Found[]; enabled?: boolean;
	/** The question picked to start with (in Explore: the open chat's) */
	defaultQuestion?: string;
	/** In Explore: "+ Chat" saves the source as unchecked and puts it in the open chat */
	onChat?: (node: Node) => void;
	onCount?: (n: number) => void;
}) {
	const router = useRouter();
	const [found, setFound] = useState(initial ?? []);
	const [question, setQuestion] = useState(defaultQuestion && questions.includes(defaultQuestion) ? defaultQuestion : questions[0] ?? '');
	const [using, setUsing] = useState<string | null>(null);
	const [effort, setEffort] = useState<'quick' | 'deep'>('quick');
	const [run, setRun] = useState<Run | null>(null);
	const [now, setNow] = useState(Date.now());
	const [status, setStatus] = useState('');
	const live = useRef<Run | null>(null);

	useEffect(() => {
		if (!run) return;
		const t = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(t);
	}, [run]);
	// Leaving the page stops a run that's still going
	useEffect(() => () => live.current?.stop.abort(), []);
	// In Explore the inbox loads itself
	useEffect(() => { if (!initial) void reload(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
	useEffect(() => onCount?.(found.length), [found.length, onCount]);

	async function reload() {
		const r = await fetch(`/api/workstreams/${id}/found`, { cache: 'no-store' });
		if (r.ok) setFound((await r.json()).found);
	}

	async function start() {
		if (!question.trim() || run) return;
		const next: Run = { startedAt: Date.now(), steps: 0, stop: new AbortController() };
		live.current = next;
		setRun(next); setNow(Date.now()); setStatus('');
		try {
			const r = await fetch(`/api/workstreams/${id}/find-sources`, {
				method: 'POST', headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ question, effort }), signal: next.stop.signal,
			});
			if (!r.ok || !r.body) throw new Error((await r.json().catch(() => null))?.error ?? 'Couldn’t start the search');
			const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
			let buffer = '';
			for (;;) {
				const { value, done } = await reader.read();
				if (done) break;
				buffer += value;
				const lines = buffer.split('\n');
				buffer = lines.pop() ?? '';
				for (const line of lines.filter(Boolean)) {
					const e = JSON.parse(line);
					if (e.type === 'step') setRun((r) => r && { ...r, steps: r.steps + 1 });
					if (e.type === 'error') throw new Error(e.message);
					if (e.type === 'done') setStatus(e.found ? `Found ${e.found} · ${e.fresh} new` : 'Nothing found. Try Deep, or reword the question.');
				}
			}
			await reload();
		} catch (e) {
			setStatus(next.stop.signal.aborted ? 'Stopped' : e instanceof Error ? e.message : 'Something went wrong');
		} finally {
			live.current = null;
			setRun(null);
		}
	}

	async function settle(url: string, to: 'added' | 'dismissed') {
		setFound((all) => all.filter((f) => f.url !== url));
		await fetch(`/api/workstreams/${id}/found`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url, status: to }) });
		if (to === 'added') router.refresh();
	}

	/** "+ Chat": saved as unchecked (AI labels), then into the open chat */
	async function chat(f: Found) {
		setUsing(f.url); setStatus('');
		try {
			const r = await fetch(`/api/workstreams/${id}/found/use`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: f.url, title: f.title }) });
			const body = await r.json().catch(() => null);
			if (!r.ok) throw new Error(body?.error ?? 'Couldn’t add that source');
			onChat?.(body.node);
			setFound((all) => all.filter((x) => x.url !== f.url));
			setStatus(`Saved as unchecked and added to the chat: ${f.title}`);
		} catch (e) {
			setStatus(e instanceof Error ? e.message : 'Couldn’t add that source');
		} finally {
			setUsing(null);
		}
	}

	const number = (q: string | null) => (q ? questions.indexOf(q) + 1 : 0);
	return (
		<section aria-label="Found sources" className="rounded-xl border border-border bg-card p-4 text-sm">
			<h2 className="mb-2 flex items-baseline gap-2 font-medium">
				Found sources
				{found.length > 0 && <span className="rounded-full bg-primary px-2 text-[11px] font-normal text-primary-foreground">{found.length} new</span>}
				<span className="ml-auto text-xs font-normal text-muted-foreground">from the web, via Exa</span>
			</h2>

			{!enabled ? (
				<p className="text-xs text-muted-foreground">Add <code>EXA_API_KEY</code> to <code>.env</code> and restart Docker to find sources on the web.</p>
			) : questions.length === 0 ? (
				<p className="text-xs text-muted-foreground">Add a question first: Lantern looks for sources that help answer it.</p>
			) : (
				<div className="flex flex-wrap items-center gap-2">
					<select aria-label="Question" value={question} onChange={(e) => setQuestion(e.target.value)} disabled={!!run} className={`${CONTROL} min-w-0 flex-1 px-2`}>
						{questions.map((q, i) => <option key={q} value={q}>{i + 1}. {q}</option>)}
					</select>
					<div role="radiogroup" aria-label="How far to look" className="flex rounded-lg border border-border p-0.5">
						{(['quick', 'deep'] as const).map((e) => (
							<button key={e} type="button" role="radio" aria-checked={effort === e} disabled={!!run} onClick={() => setEffort(e)}
								className={`rounded-md px-2.5 py-1 text-xs capitalize ${effort === e ? 'bg-primary/10 text-primary' : 'text-muted-foreground'}`}>{e}</button>
						))}
					</div>
					{run ? (
						<>
							<span role="status" className="text-xs tabular-nums text-muted-foreground">Searching the web… {clock(now - run.startedAt)}{run.steps > 0 && ` · ${run.steps} steps`}</span>
							<Button size="sm" variant="outline" onClick={() => run.stop.abort()}>Stop</Button>
						</>
					) : (
						<Button size="sm" onClick={start}><Sparkles className="size-3.5" aria-hidden />Find sources</Button>
					)}
				</div>
			)}
			{status && <p role="status" className="mt-2 text-xs text-muted-foreground">{status}</p>}

			{found.length > 0 && (
				<ul className="mt-2 divide-y divide-border">
					{found.map((f) => (
						<li key={f.url} className="flex flex-wrap items-start gap-x-3 gap-y-1 py-2.5">
							<div className="min-w-0 flex-1">
								<a href={f.url} target="_blank" rel="noreferrer" className="font-medium hover:underline">{f.title}</a>
								<p className="text-xs text-muted-foreground">
									{[f.publisher ?? host(f.url), f.published, number(f.question) > 0 && `for question ${number(f.question)}`].filter(Boolean).join(' · ')}
								</p>
								{f.why && <p className="mt-0.5 text-[13px] text-muted-foreground">{f.why}</p>}
							</div>
							{onChat && (
								<Button size="sm" variant="outline" disabled={using !== null} onClick={() => chat(f)}>
									{using === f.url ? 'Saving…' : '+ Chat'}
								</Button>
							)}
							{f.inLibrary ? (
								<span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">In library</span>
							) : (
								<AddLinkDialog initialUrl={f.url} onAdded={() => settle(f.url, 'added')} trigger={<Button size="sm">Add</Button>} />
							)}
							<Button size="sm" variant="ghost" onClick={() => settle(f.url, 'dismissed')}>{f.inLibrary ? 'Clear' : 'Dismiss'}</Button>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}
