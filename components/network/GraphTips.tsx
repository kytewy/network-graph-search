'use client';

import { useEffect, useState } from 'react';
import { useAppStore } from '@/lib/stores/app-state';
import { useContextStore } from '@/lib/stores/context-store';

const SEEN_KEY = 'lantern:graph-tips-seen';
const TIPS = 'Click to add · Right-click for more · Shift + drag to lasso';

/**
 * The graph's tips, bottom left: shown until you've added a node and used a lasso, then folded into a "?"
 * that brings them back. Hidden while the selection bar is up (it takes the bottom).
 */
export function GraphTips() {
	const [seen, setSeen] = useState(true);
	const [open, setOpen] = useState(false);
	const lassoOpen = useAppStore((s) => s.lassoMenuOpen);
	const inChat = useContextStore((s) => s.contextNodes.length);
	const [start] = useState(inChat);
	const [did, setDid] = useState({ added: false, lassoed: false });

	useEffect(() => {
		try {
			setSeen(localStorage.getItem(SEEN_KEY) === '1');
		} catch {
			setSeen(false);
		}
	}, []);
	useEffect(() => {
		if (inChat > start) setDid((d) => ({ ...d, added: true }));
	}, [inChat, start]);
	useEffect(() => {
		if (lassoOpen) setDid((d) => ({ ...d, lassoed: true }));
	}, [lassoOpen]);
	useEffect(() => {
		if (seen || !(did.added && did.lassoed)) return;
		setSeen(true);
		try {
			localStorage.setItem(SEEN_KEY, '1');
		} catch {
			// private mode: they fold for this visit only
		}
	}, [did, seen]);

	if (lassoOpen) return null;
	if (seen && !open) {
		return (
			<button type="button" onClick={() => setOpen(true)} aria-label="Show tips" title="Tips"
				className="absolute bottom-3 right-3 z-10 flex h-6 w-6 items-center justify-center rounded-full border border-border bg-card text-xs text-muted-foreground shadow-sm hover:text-foreground">
				?
			</button>
		);
	}
	return (
		<div className="pointer-events-auto absolute bottom-3 left-3 z-10 flex select-none items-center gap-2 rounded-md bg-black/55 px-2.5 py-1 text-xs text-white">
			<span>{TIPS}</span>
			{seen && (
				<button type="button" onClick={() => setOpen(false)} aria-label="Hide tips" className="text-white/70 hover:text-white">✕</button>
			)}
		</div>
	);
}
