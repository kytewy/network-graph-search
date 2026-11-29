'use client';

import { useState, useEffect } from 'react';
import { useAppStore } from '@/lib/stores/app-state';
import { nodeColors } from '@/lib/theme/colors';
import { COLOR_MODES, SIZE_MODES, colorLegend, modeLabel } from '@/lib/config/view-modes';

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
		<div className="pointer-events-none absolute top-4 left-4 w-52 max-h-[70%] overflow-hidden rounded-lg border border-border bg-card/95 p-3 shadow-lg backdrop-blur-sm">
			{/* Color */}
			<div>
				<div className="mb-1.5 text-xs font-medium text-foreground">
					Color <span className="text-muted-foreground">· {modeLabel(COLOR_MODES, colorMode)}</span>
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
						Size <span className="text-muted-foreground">· {modeLabel(SIZE_MODES, nodeSizeMode)}</span>
					</div>
					<div className="space-y-1">
						{nodeSizeMode === 'contentLength' && (
							<>
								{/* Biggest on top, like the colour legend */}
								{([['w-4 h-4', 'Long (over 3k characters)'], ['w-3 h-3', 'Medium (1k–3k)'], ['w-2 h-2', 'Short (under 1k)']] as const).map(([size, label]) => (
									<div key={label} className="flex items-center gap-2">
										<div className={`${size} rounded-full`} style={{ backgroundColor: nodeColors.neutral }} />
										<span className="text-xs text-gray-600">{label}</span>
									</div>
								))}
							</>
						)}
						{nodeSizeMode === 'summaryLength' && (
							<>
								<div className="flex items-center gap-2">
									<div
										className="w-2 h-2 rounded-full"
										style={{ backgroundColor: nodeColors.neutral }}
									/>
									<span className="text-xs text-gray-600">
										Small (0-15 chars)
									</span>
								</div>
								<div className="flex items-center gap-2">
									<div
										className="w-3 h-3 rounded-full"
										style={{ backgroundColor: nodeColors.neutral }}
									/>
									<span className="text-xs text-gray-600">
										Medium (15-25 chars)
									</span>
								</div>
								<div className="flex items-center gap-2">
									<div
										className="w-4 h-4 rounded-full"
										style={{ backgroundColor: nodeColors.neutral }}
									/>
									<span className="text-xs text-gray-600">
										Large (25+ chars)
									</span>
								</div>
							</>
						)}
						{nodeSizeMode === 'similarity' && (
							<>
								{/* Biggest (highest scores) on top, like the colour legend */}
								{([['w-5 h-5', 'Very High (81-100%)'], ['w-4 h-4', 'High (61-80%)'], ['w-3 h-3', 'Medium (41-60%)'], ['w-2 h-2', 'Low (20-40%)'], ['w-1 h-1', 'Very Low (0-19%)']] as const).map(([size, label]) => (
									<div key={label} className="flex items-center gap-2">
										<div className={`${size} rounded-full`} style={{ backgroundColor: nodeColors.neutral }} />
										<span className="text-xs text-gray-600">{label}</span>
									</div>
								))}
							</>
						)}
					</div>
				</div>
			)}
		</div>
	);
}
