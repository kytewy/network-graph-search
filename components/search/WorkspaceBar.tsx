'use client';

import { useUrlSearch } from '@/hooks/use-url-search';
import { clearWorkspace } from '@/lib/workspace/keep';
import { WorkstreamSwitcher } from '@/components/workstreams/WorkstreamSwitcher';

/**
 * The top of the search panel: which workstream this work saves to, and switching. Its purpose is set on
 * the workstream (when created, or with Edit on its page) and goes to the AI with every chat question.
 */
export function WorkspaceBar() {
	const { clear } = useUrlSearch();
	return (
		<div data-testid="workspace-bar">
			<WorkstreamSwitcher
				onStartOver={() => {
					clearWorkspace();
					clear();
				}}
			/>
		</div>
	);
}
