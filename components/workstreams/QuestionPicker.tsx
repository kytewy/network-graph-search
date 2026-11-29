'use client';

import { useState } from 'react';
import { ChevronDown, Target } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { chatTurns, useContextStore } from '@/lib/stores/context-store';
import { nameFromPurpose } from '@/lib/workstreams/steps';

/**
 * Under the workstream: the question you're working on, which is the open chat. Picking another
 * question switches the chat (and the chat's tabs switch this), so the two always agree.
 */
export function QuestionPicker() {
	const { chats, activeChatId, chatConversations, selectChat, newChat, setChatGoal } = useContextStore();
	const [adding, setAdding] = useState(false);
	const [text, setText] = useState('');
	const questions = chats.filter((c) => c.goal);
	const active = chats.find((c) => c.id === activeChatId);
	const at = questions.findIndex((c) => c.id === activeChatId);
	const answers = (id: string) => chatTurns(chatConversations, id).filter((t) => t.status === 'done').length;

	const add = () => {
		const q = text.trim();
		if (!q) return;
		// A new question starts its own chat, with no documents yet
		const id = newChat(nameFromPurpose(q) || 'Question', []);
		setChatGoal(id, q);
		setText('');
		setAdding(false);
	};

	if (adding) {
		return (
			<form className="ml-4 flex items-center gap-2 text-xs" onSubmit={(e) => { e.preventDefault(); add(); }}>
				<input autoFocus value={text} onChange={(e) => setText(e.target.value)} maxLength={500} aria-label="New question"
					placeholder="What else do you need to answer?" className="h-7 min-w-0 flex-1 rounded-md border border-border bg-card px-2 focus:border-primary focus:outline-none" />
				<button type="submit" className="font-medium text-primary hover:underline">Add</button>
				<button type="button" onClick={() => setAdding(false)} className="text-muted-foreground hover:underline">Cancel</button>
			</form>
		);
	}

	return (
		<DropdownMenu>
			<DropdownMenuTrigger className="ml-4 flex w-[calc(100%-1rem)] min-w-0 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-left text-xs hover:border-primary/50" aria-label="Question">
				<Target aria-hidden className="h-3.5 w-3.5 shrink-0 text-primary" />
				<span className={`min-w-0 flex-1 truncate ${active?.goal ? '' : 'text-muted-foreground'}`}>
					{active?.goal ?? (questions.length ? `${active?.name ?? 'This chat'} (not one of the questions)` : 'No questions yet: add one')}
				</span>
				<span className="shrink-0 tabular-nums text-muted-foreground">{at >= 0 ? `${at + 1} of ${questions.length}` : ''}</span>
				<ChevronDown aria-hidden className="h-3 w-3 shrink-0 text-muted-foreground" />
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start" className="w-80 text-xs">
				{questions.map((c, i) => {
					const n = answers(c.id);
					return (
						<DropdownMenuItem key={c.id} onSelect={() => selectChat(c.id)} className={`items-baseline gap-2 text-xs ${c.id === activeChatId ? 'bg-primary-soft' : ''}`}>
							<span className="w-3 shrink-0 text-right tabular-nums text-muted-foreground">{i + 1}</span>
							<span className="min-w-0 flex-1">{c.goal}</span>
							<span className={`shrink-0 rounded px-1.5 text-[10.5px] ${n ? 'bg-ok/10 text-ok' : 'bg-muted text-muted-foreground'}`}>{n ? `answered · ${n}` : 'open'}</span>
						</DropdownMenuItem>
					);
				})}
				{questions.length > 0 && <DropdownMenuSeparator />}
				<DropdownMenuItem onSelect={() => setAdding(true)} className="text-xs text-primary">+ New question…</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
