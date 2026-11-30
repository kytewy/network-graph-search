'use client';

import { useUrlSearch } from '@/hooks/use-url-search';
import { clearWorkspace } from '@/lib/workspace/keep';
import { WorkstreamSwitcher } from '@/components/workstreams/WorkstreamSwitcher';
import { QuestionPicker } from '@/components/workstreams/QuestionPicker';
import { useCurrentWorkstream } from '@/lib/workstreams/current';

/**
 * The top of the search panel: in a workstream, the question you're working on (the sidebar shows the
 * workstream); without one, the switcher, to save the work as a workstream. The workstream's name and the
 * question go to the AI with every chat question.
 */
export function WorkspaceBar() {
	const { clear } = useUrlSearch();
	const inWorkstream = useCurrentWorkstream((s) => s.current !== null);
	return (
		<div data-testid="workspace-bar" className="space-y-1.5">
			{/* In a workstream the sidebar says which one, and switches: here, just the question you're on.
			    Without one, the switcher offers to save the work on screen as a workstream */}
			{inWorkstream ? (
				<QuestionPicker />
			) : (
				<WorkstreamSwitcher
					onStartOver={() => {
						clearWorkspace();
						clear();
					}}
				/>
			)}
		</div>
	);
}
