import { Bookmark, BookmarkPlus, Loader2, RefreshCw } from 'lucide-react';
import type { Node } from '@/lib/config/types';

/** A web result's score: scored like the library (by passages), dashed while the page isn't saved */
export function WebScore({ score }: { score: number }) {
	return (
		<span title="Scored on its best passage, like the library. Not saved yet" className="inline-block rounded border border-dashed border-muted-foreground/60 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground">
			{Math.round(score * 100)}
		</span>
	);
}

/** A web page that isn't in the library yet says so, with its site (saving shows in the Lib column) */
export function OriginTag({ node }: { node: Node }) {
	const chip = 'ml-1 inline-block whitespace-nowrap rounded-full px-1.5 text-[11px] leading-4';
	if (node.onWeb) return <span className={`${chip} border border-border text-muted-foreground`}>Web · {node.site ?? ''}</span>;
	return null;
}

/** The Lib column: a bookmark to save a web page, a spinner while it saves, a red ↻ if it failed, tinted once it's in the library */
export function LibraryMark({ node, onSave, inContext }: { node: Node; onSave: () => void; inContext?: boolean }) {
	// Saving: from this bookmark, or because it went into a chat
	if (node.onWeb && (node.webSaving || (inContext && !node.webError))) {
		return <span role="status" title="Saving to library" aria-label="Saving to library" className="inline-flex p-0.5 text-primary"><Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" /></span>;
	}
	// Saving failed (a sign-in page, a site nobody can read): say why, and try again on click
	if (node.onWeb && node.webError) {
		return (
			<button type="button" aria-label={`Couldn’t save ${node.label}: try again`} title={`Couldn’t save: ${node.webError}. Click to try again`}
				onClick={(e) => { e.stopPropagation(); onSave(); }}
				className="inline-flex rounded-md p-0.5 text-destructive hover:bg-destructive/10">
				<RefreshCw aria-hidden className="h-3.5 w-3.5" />
			</button>
		);
	}
	if (!node.onWeb) {
		return <span title="In your library" aria-label="In your library" className="inline-flex rounded-md bg-primary-soft p-0.5 text-primary"><Bookmark aria-hidden className="h-3.5 w-3.5" /></span>;
	}
	return (
		<button type="button" disabled={node.webSaving} aria-label={`Save ${node.label} to library`} title="Save to library"
			onClick={(e) => { e.stopPropagation(); onSave(); }}
			className="inline-flex rounded-md p-0.5 text-muted-foreground hover:bg-accent hover:text-primary disabled:opacity-50">
			<BookmarkPlus aria-hidden className="h-3.5 w-3.5" />
		</button>
	);
}
