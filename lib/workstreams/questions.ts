/**
 * A workstream's questions: its sub-goals. Each question is a chat in its saved session, with the
 * question as the chat's goal, so asking in that chat aims the AI at it. Safe to import anywhere.
 */
import { nameFromPurpose } from './steps';

export interface Question {
	/** The chat's id */
	id: string;
	text: string;
	/** Answers so far in its chat */
	answers: number;
}

type Turn = { chatId?: unknown; status?: unknown; prompt?: unknown };
type SessionChat = { id: string; name?: string; goal?: string; createdAt?: number; autoName?: boolean; nodes?: unknown[] };
type Session = Record<string, unknown> & { chats?: SessionChat[]; chat?: Turn[]; activeChatId?: string };

const answersIn = (session: Session, id: string) =>
	(Array.isArray(session.chat) ? session.chat : []).filter((t) => ((typeof t.chatId === 'string' && t.chatId) || 'main') === id && t.status !== 'failed' && t.status !== 'stopped' && t.prompt).length;

/** Its questions, in order: the chats that have a goal. An older workstream's purpose counts as its first question. */
export function questionsOf(saved: unknown, purpose?: string | null): Question[] {
	const session = (saved && typeof saved === 'object' ? saved : {}) as Session;
	const chats = Array.isArray(session.chats) ? session.chats : [];
	const list = chats.filter((c) => typeof c.goal === 'string' && c.goal.trim()).map((c) => ({ id: c.id, text: c.goal!.trim(), answers: answersIn(session, c.id) }));
	if (list.length === 0 && purpose?.trim()) return [{ id: 'main', text: purpose.trim(), answers: answersIn(session, 'main') }];
	return list;
}

/** A new chat for a question, named from its first words */
export function questionChat(text: string): SessionChat {
	return { id: `chat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, name: nameFromPurpose(text) || 'Question', goal: text.trim(), createdAt: Date.now() };
}

/** A fresh session holding just the questions (a new workstream), the first one open */
export function emptySession(questions: string[]): Session {
	const chats = questions.map((q) => q.trim()).filter(Boolean).map(questionChat);
	return { v: 1, goal: '', rounds: [], results: [], links: [], selectedSearches: [], context: [], chat: [], chats, ...(chats[0] && { activeChatId: chats[0].id }) };
}

/**
 * Applies an edited list of questions (from Edit on the page): existing ones keep their chat and answers,
 * new ones get a chat, and removed ones lose their goal (their chat, and any answers, stay in Explore).
 * The questions' chats come first, in the new order.
 */
export function applyQuestions(saved: unknown, edited: { id?: string; text: string }[]): Session {
	const session = { ...((saved && typeof saved === 'object' ? saved : emptySession([])) as Session) };
	const chats = [...(Array.isArray(session.chats) ? session.chats : [])];
	const kept: SessionChat[] = [];
	for (const q of edited) {
		const text = q.text.trim();
		if (!text) continue;
		const existing = q.id ? chats.find((c) => c.id === q.id) : undefined;
		// A chat that was named by the app follows its question's wording
		if (existing) kept.push({ ...existing, goal: text, ...(existing.autoName !== false && !answersIn(session, existing.id) && { name: nameFromPurpose(text) || existing.name }) });
		else if (q.id === 'main') kept.push({ id: 'main', name: nameFromPurpose(text) || 'Question', goal: text, createdAt: 0 });
		else kept.push(questionChat(text));
	}
	const keptIds = new Set(kept.map((c) => c.id));
	const rest = chats.filter((c) => !keptIds.has(c.id)).map(({ goal: _goal, ...c }) => c);
	session.chats = [...kept, ...rest];
	if (!session.activeChatId || !session.chats.some((c) => c.id === session.activeChatId)) session.activeChatId = session.chats[0]?.id;
	return session;
}

/**
 * Explore saves the whole session from the browser, which doesn't know about questions added on the Brief
 * since it opened: those (chats with a question that the incoming session doesn't have) are kept.
 */
export function keepPageQuestions(saved: unknown, incoming: Record<string, unknown>): Record<string, unknown> {
	const old = (saved && typeof saved === 'object' ? saved : {}) as Session;
	const oldChats = Array.isArray(old.chats) ? old.chats : [];
	const chats = Array.isArray(incoming.chats) ? (incoming.chats as SessionChat[]) : [];
	const missing = oldChats.filter((c) => c.goal?.trim() && !chats.some((n) => n.id === c.id));
	return missing.length ? { ...incoming, chats: [...chats, ...missing] } : incoming;
}
