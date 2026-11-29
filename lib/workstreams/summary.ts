/**
 * What a workstream holds, read from its saved session (WS2): its searches (the tabs), its chats, and its
 * documents (everything in its chats), each with how often an answer cited it. Safe to import anywhere.
 */
import { findCitations, matchCitation } from '@/lib/chat/citations';

export interface WorkstreamSummary {
	searches: { query: string; topK: number }[];
	/** Each chat as a question: its goal (if set), how many questions were answered, and the latest */
	chats: { id: string; name: string; goal?: string; questions: number; last?: string }[];
	documents: { id: string; title: string; cited: number }[];
}

type Doc = { id?: unknown; label?: unknown };
type Turn = { prompt?: unknown; response?: unknown; status?: unknown; chatId?: unknown };
type Session = {
	tabs?: { recent?: { query?: unknown; topK?: unknown }[] };
	rounds?: { query?: unknown; topK?: unknown }[];
	chats?: { id?: unknown; name?: unknown; nodes?: Doc[]; goal?: unknown }[];
	activeChatId?: unknown;
	context?: Doc[];
	chat?: Turn[];
};
const list = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const text = (v: unknown) => (typeof v === 'string' ? v : '');

export function summarise(saved: unknown): WorkstreamSummary {
	const s = (saved && typeof saved === 'object' ? saved : {}) as Session;
	const tabs = list<{ query?: unknown; topK?: unknown }>(s.tabs?.recent);
	const searches = (tabs.length ? tabs : list<{ query?: unknown; topK?: unknown }>(s.rounds))
		.map((r) => ({ query: text(r.query), topK: Number(r.topK) || 0 }))
		.filter((r) => r.query);

	// The open chat's documents are `context`; the others keep theirs on the chat
	const active = text(s.activeChatId) || 'main';
	const byId = new Map<string, string>();
	const add = (d: Doc) => text(d.id) && !byId.has(text(d.id)) && byId.set(text(d.id), text(d.label) || text(d.id));
	list<Doc>(s.context).forEach(add);
	list<NonNullable<Session['chats']>[number]>(s.chats).forEach((c) => text(c.id) !== active && list<Doc>(c.nodes).forEach(add));

	const turns = list<Turn>(s.chat).filter((t) => t.status !== 'failed' && t.status !== 'stopped' && text(t.prompt));
	const docs = [...byId].map(([id, label]) => ({ id, label }));
	const cited = new Map<string, number>();
	for (const t of turns) {
		const ids = new Set(findCitations(text(t.response)).map((name) => matchCitation(name, docs)?.id).filter(Boolean) as string[]);
		ids.forEach((id) => cited.set(id, (cited.get(id) ?? 0) + 1));
	}

	const chats = list<NonNullable<Session['chats']>[number]>(s.chats)
		.map((c) => {
			const mine = turns.filter((t) => (text(t.chatId) || 'main') === text(c.id));
			const goal = text(c.goal).trim();
			return { id: text(c.id), name: text(c.name) || 'Chat', ...(goal && { goal }), questions: mine.length, ...(mine.length && { last: text(mine.at(-1)!.prompt) }) };
		})
		// A chat with a goal is a question even before it's asked
		.filter((c) => c.id && (c.questions > 0 || c.goal));

	const documents = docs
		.map((d) => ({ id: d.id, title: d.label, cited: cited.get(d.id) ?? 0 }))
		.sort((a, b) => b.cited - a.cited || a.title.localeCompare(b.title));
	return { searches, chats, documents };
}
