'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { requestJson } from '@/lib/api/http';
import { WorkstreamForm, type WorkstreamFields } from './WorkstreamForm';

/** "Edit" (or "Add a purpose") on a workstream's page: the only place its purpose changes */
export function EditWorkstreamDialog({ id, initial, label = 'Edit' }: { id: string; initial: WorkstreamFields; label?: string }) {
	const router = useRouter();
	const [open, setOpen] = useState(false);
	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>
				<Button variant="outline">{label}</Button>
			</DialogTrigger>
			<DialogContent className="sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>Edit workstream</DialogTitle>
				</DialogHeader>
				<WorkstreamForm
					initial={initial}
					submitLabel="Save"
					busyLabel="Saving…"
					onSubmit={async (fields) => {
						await requestJson(`/api/workstreams/${id}`, { method: 'PATCH', body: JSON.stringify(fields) }, 'Couldn’t save the workstream');
						setOpen(false);
						router.refresh();
					}}
				/>
			</DialogContent>
		</Dialog>
	);
}
