'use client';

import { useShallow } from 'zustand/react/shallow';
import { FoundSources } from '@/components/workstreams/FoundSources';
import { useContextStore } from '@/lib/stores/context-store';
import { useCurrentWorkstream } from '@/lib/workstreams/current';

/**
 * The search panel's Found tab: the open workstream's sources from the web. Find more for one of its
 * questions (the open chat's to start), and "+ Chat" puts one straight into the open chat, saved as unchecked.
 */
export function FoundTab({ onCount }: { onCount?: (n: number) => void }) {
	const ws = useCurrentWorkstream((s) => s.current);
	const questions = useContextStore(useShallow((s) => s.chats.map((c) => c.goal ?? '').filter(Boolean)));
	const openQuestion = useContextStore((s) => s.chats.find((c) => c.id === s.activeChatId)?.goal);
	const addToChat = useContextStore((s) => s.addNodesToContext);
	if (!ws) return null;
	return (
		<FoundSources key={ws.id} id={ws.id} questions={questions} defaultQuestion={openQuestion}
			onChat={(node) => addToChat([node])} onCount={onCount} />
	);
}
