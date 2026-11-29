'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { requestJson } from '@/lib/api/http';
import { WorkstreamForm } from './WorkstreamForm';

/** "+ New workstream": a name, the questions it's answering, and when it's due; then straight into it */
export function NewWorkstreamDialog() {
	const router = useRouter();
	const [open, setOpen] = useState(false);
	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>
				<Button><Plus className="size-4" aria-hidden="true" />New workstream</Button>
			</DialogTrigger>
			<DialogContent className="sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>New workstream</DialogTitle>
					<DialogDescription>A workstream keeps your searches, chats and documents for one piece of research.</DialogDescription>
				</DialogHeader>
				<WorkstreamForm
					submitLabel="Create"
					busyLabel="Creating…"
					onSubmit={async (fields) => {
						const { id } = await requestJson<{ id: string }>('/api/workstreams', { method: 'POST', body: JSON.stringify({ name: fields.name, dueOn: fields.dueOn, questions: fields.questions.map((q) => q.text) }) }, 'Couldn’t create the workstream');
						router.push(`/workstreams/${id}`);
					}}
				/>
			</DialogContent>
		</Dialog>
	);
}
