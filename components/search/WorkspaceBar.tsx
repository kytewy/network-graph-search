'use client';

import { useUrlSearch } from '@/hooks/use-url-search';
import { clearWorkspace } from '@/lib/workspace/keep';
import { WorkstreamSwitcher } from '@/components/workstreams/WorkstreamSwitcher';
import { QuestionPicker } from '@/components/workstreams/QuestionPicker';
import { useCurrentWorkstream } from '@/lib/workstreams/current';

/**
 * The top of the search panel: which workstream this work saves to (and switching), then the question
 * you're working on. The workstream's name and the question go to the AI with every chat question.
 */
export function WorkspaceBar() {
	const { clear } = useUrlSearch();
	const inWorkstream = useCurrentWorkstream((s) => s.current !== null);
	return (
		<div data-testid="workspace-bar" className="space-y-1.5">
			<WorkstreamSwitcher
				onStartOver={() => {
					clearWorkspace();
					clear();
				}}
			/>
			{/* Underneath: the question you're working on (the open chat) */}
			{inWorkstream && <QuestionPicker />}
		</div>
	);
}
