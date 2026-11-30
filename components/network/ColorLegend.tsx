'use client';

import { useState, useEffect } from 'react';
import { useAppStore } from '@/lib/stores/app-state';
import { nodeColors } from '@/lib/theme/colors';
import { COLOR_MODES, SIZE_MODES, colorLegend, modeLabel } from '@/lib/config/view-modes';
import { ORIGIN_RING } from '@/lib/config/graph-colors';

/** Size legend rows (dot size, label), biggest first, matching lib/utils/node-sizing.ts thresholds */
const SIZE_ROWS: Record<string, [string, string][]> = {
	contentLength: [['w-4 h-4', '3k+'], ['w-3 h-3', '1k–3k'], ['w-2 h-2', 'Under 1k']],
	summaryLength: [['w-4 h-4', '1k+'], ['w-3 h-3', '500–1k'], ['w-2 h-2', 'Under 500']],
	similarity: [['w-5 h-5', '81–100'], ['w-4 h-4', '61–80'], ['w-3 h-3', '41–60'], ['w-2 h-2', '20–40'], ['w-1 h-1', '0–19']],
};
/** The size legend's title carries the unit, so the rows can be just numbers */
const SIZE_TITLES: Record<string, string> = { contentLength: 'Characters', summaryLength: 'Summary characters', similarity: 'Similarity %' };

export function ColorLegend() {
	const [isClient, setIsClient] = useState(false);

	// Get state from app store - MUST be called before conditional returns
	const colorMode = useAppStore((state) => state.colorMode);
	const nodeSizeMode = useAppStore((state) => state.nodeSizeMode);
	const filteredResults = useAppStore((state) => state.filteredResults);

	useEffect(() => {
		setIsClient(true);
	}, []);

	if (!isClient) {
		return null; // Don't render anything during SSR
	}

	return (
		// One card, top left; the settings bar starts to its right (NetworkGraphCanvasClient), so they never overlap
		<div className="pointer-events-none absolute top-4 left-4 w-fit max-w-52 max-h-[70%] overflow-hidden rounded-lg border border-border bg-card/95 p-3 shadow-lg backdrop-blur-sm">
			{/* Color */}
			<div>
				<div className="mb-1.5 text-xs font-medium text-foreground">
					Color <span className="text-muted-foreground">· {modeLabel(COLOR_MODES, colorMode)}{colorMode === 'similarityRange' ? ' %' : ''}</span>
				</div>
				<div className="space-y-1">
					{colorLegend(colorMode, filteredResults).map((item, index) => (
						<div key={index} className="flex items-center gap-2">
							<div
								className="w-3 h-3 rounded-full flex-shrink-0"
								style={{ backgroundColor: item.color }}
							/>
							<span className="text-xs text-gray-600">{item.label}</span>
						</div>
					))}
				</div>
			</div>

			{/* Size */}
			{nodeSizeMode !== 'none' && (
				<div className="mt-3 border-t border-border pt-2.5">
					<div className="mb-1.5 text-xs font-medium text-foreground">
						Size <span className="text-muted-foreground">· {SIZE_TITLES[nodeSizeMode] ?? modeLabel(SIZE_MODES, nodeSizeMode)}</span>
					</div>
					<div className="space-y-1">
						{/* Biggest on top, like the colour legend; the unit is in the title */}
						{(SIZE_ROWS[nodeSizeMode] ?? []).map(([size, label]) => (
							<div key={label} className="flex items-center gap-2">
								<div className={`${size} rounded-full`} style={{ backgroundColor: nodeColors.neutral }} />
								<span className="text-xs text-muted-foreground tabular-nums">{label}</span>
							</div>
						))}
					</div>
				</div>
			)}

			{/* Outer rings, only when the graph has documents from the web */}
			{filteredResults.some((n) => n.fromWeb || n.unchecked || n.onWeb) && (
				<div className="mt-3 space-y-1 border-t border-border pt-2.5">
					<div className="mb-1.5 text-xs font-medium text-foreground">Outer ring</div>
					{([['fromWeb', 'From the web'], ['unchecked', 'AI-labelled']] as const).map(([k, label]) => (
						<div key={k} className="flex items-center gap-2">
							<div className="h-3 w-3 rounded-full" style={{ boxShadow: `0 0 0 2px ${ORIGIN_RING[k].color}`, backgroundColor: nodeColors.neutral }} />
							<span className="text-xs text-muted-foreground">{label}</span>
						</div>
					))}
				</div>
			)}
		</div>
	);
}
