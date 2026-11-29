'use client';

import { useState } from 'react';
import { Star } from 'lucide-react';
import { useContextStore, type ChatConversation } from '@/lib/stores/context-store';
import { useCurrentWorkstream } from '@/lib/workstreams/current';

/**
 * "☆ Save to report" under an answer, in a workstream: keeps the answer with its question and receipt
 * on the workstream's Report card. Click again to take it out.
 */
export function SaveToReport({ turn }: { turn: ChatConversation }) {
	const ws = useCurrentWorkstream((s) => s.current);
	const update = useContextStore((s) => s.updateChatConversation);
	const [busy, setBusy] = useState(false);
	const [failed, setFailed] = useState(false);
	if (!ws || turn.status !== 'done') return null;
	const saved = Boolean(turn.savedToReport);

	const toggle = async () => {
		setBusy(true);
		setFailed(false);
		const chatId = turn.chatId ?? 'main';
		const question = useContextStore.getState().chats.find((c) => c.id === chatId)?.goal ?? null;
		const response = saved
			? await fetch(`/api/workstreams/${ws.id}/reports?turn=${encodeURIComponent(turn.id)}`, { method: 'DELETE' }).catch(() => null)
			: await fetch(`/api/workstreams/${ws.id}/reports`, {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ turnId: turn.id, chatId, question, title: turn.prompt, body: turn.response, receipt: turn.receipt ?? null }),
				}).catch(() => null);
		if (response?.ok) update(turn.id, { savedToReport: !saved });
		else setFailed(true);
		setBusy(false);
	};

	return (
		<button type="button" onClick={toggle} disabled={busy} aria-pressed={saved}
			title={saved ? 'In the workstream’s report: click to take it out' : 'Keep this answer, with its receipt, in the workstream’s report'}
			className={`flex items-center gap-1 rounded-md px-1.5 py-1 text-xs ${saved ? 'text-lit-foreground' : 'text-muted-foreground hover:text-primary'} ${failed ? 'text-destructive' : ''}`}>
			<Star aria-hidden className={`h-3.5 w-3.5 ${saved ? 'fill-lit text-lit' : ''}`} />
			{failed ? 'Couldn’t save' : saved ? 'Saved to report' : 'Save to report'}
		</button>
	);
}
