'use client';

import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { safeNext } from '@/lib/auth/access';
import type { LoginRequest } from '@/lib/contracts/access';

/** The shared-password page for the deployed app (middleware sends visitors here) */
export default function LoginPage() {
	const next = safeNext(useSearchParams().get('next'));
	const [password, setPassword] = useState('');
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);

	async function submit(event: FormEvent) {
		event.preventDefault();
		setBusy(true);
		setError(null);
		const body: LoginRequest = { password };
		const res = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
		if (res?.ok) {
			// A full load, so the app starts with the new cookie
			window.location.assign(next);
			return;
		}
		const data = await res?.json().catch(() => null);
		setError(data?.error ?? 'Something went wrong. Please try again.');
		setBusy(false);
	}

	return (
		<main className="flex min-h-screen items-center justify-center bg-muted/30 p-6">
			<form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-lg border bg-background p-8 shadow-sm">
				<div className="space-y-1 text-center">
					<h1 className="text-xl font-semibold">Lantern</h1>
					<p className="text-sm text-muted-foreground">Enter the password you were given.</p>
				</div>
				<Input
					type="password"
					autoFocus
					autoComplete="current-password"
					aria-label="Password"
					aria-invalid={Boolean(error)}
					value={password}
					onChange={(e) => setPassword(e.target.value)}
				/>
				<Button type="submit" className="w-full" disabled={busy || !password}>
					{busy ? 'Checking…' : 'Enter'}
				</Button>
				{error && (
					<p role="alert" className="text-center text-sm text-destructive">
						{error}
					</p>
				)}
			</form>
		</main>
	);
}
