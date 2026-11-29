'use client';

import { useState } from 'react';
import { Pencil, Target } from 'lucide-react';
import { chatTurns, useContextStore } from '@/lib/stores/context-store';

/**
 * The open chat's goal: the question it's trying to answer, sent to the AI with every question here.
 * A new chat asks for it (optional); once set it's one grey line with ✎; an older chat without one
 * shows a small "+ Goal" to add it.
 */
export function ChatGoal() {
	const chat = useContextStore((s) => s.chats.find((c) => c.id === s.activeChatId));
	const asked = useContextStore((s) => chatTurns(s.chatConversations, s.activeChatId).length);
	const setChatGoal = useContextStore((s) => s.setChatGoal);
	const [editing, setEditing] = useState(false);
	const [draft, setDraft] = useState('');
	if (!chat) return null;
	const goal = chat.goal ?? '';
	const start = () => {
		setDraft(goal);
		setEditing(true);
	};
	const save = () => {
		setChatGoal(chat.id, draft);
		setEditing(false);
	};

	if (editing || (!goal && asked === 0)) {
		return (
			<label className="mb-2 block space-y-1 text-xs" key={chat.id}>
				<span className="text-muted-foreground">What should this chat answer? <span className="text-muted-foreground/70">(optional)</span></span>
				<input
					autoFocus={editing}
					value={editing ? draft : goal}
					onChange={(e) => (editing ? setDraft(e.target.value) : (setDraft(e.target.value), setEditing(true)))}
					onBlur={() => editing && save()}
					onKeyDown={(e) => {
						if (e.key === 'Enter') save();
						if (e.key === 'Escape') setEditing(false);
					}}
					maxLength={500}
					aria-label="This chat's goal"
					placeholder="What changes for us in 2027, so I can plan the budget"
					className="h-8 w-full rounded-lg border border-border bg-card px-2.5 text-xs placeholder:text-muted-foreground/70 focus:border-primary focus:outline-none"
				/>
			</label>
		);
	}
	if (!goal) {
		return (
			<button type="button" onClick={start} className="mb-1.5 text-xs text-muted-foreground hover:text-primary">
				+ Goal for this chat
			</button>
		);
	}
	return (
		<button type="button" onClick={start} title="Edit this chat's goal" className="group mb-2 flex w-full items-start gap-1.5 text-left text-xs text-muted-foreground hover:text-foreground">
			<Target aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
			<span className="min-w-0 flex-1 line-clamp-2">{goal}</span>
			<Pencil aria-label="Edit goal" className="mt-0.5 h-3 w-3 shrink-0 opacity-60 group-hover:opacity-100" />
		</button>
	);
}
