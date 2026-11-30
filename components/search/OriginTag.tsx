import { Bookmark, BookmarkPlus } from 'lucide-react';
import type { Node } from '@/lib/config/types';

/** A web result's score: scored like the library (by passages), dashed while the page isn't saved */
export function WebScore({ score }: { score: number }) {
	return (
		<span title="Scored on its best passage, like the library. Not saved yet" className="inline-block rounded border border-dashed border-muted-foreground/60 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground">
			{Math.round(score * 100)}
		</span>
	);
}

/** Where a result came from, when that's worth saying: a web page (not saved yet), saving, or why saving failed */
export function OriginTag({ node, inContext }: { node: Node; inContext?: boolean }) {
	const chip = 'ml-1 inline-block whitespace-nowrap rounded-full px-1.5 text-[11px] leading-4';
	if (node.webError) return <span className={`${chip} bg-destructive/10 text-destructive`} title={node.webError}>Couldn’t save</span>;
	if (node.onWeb) return <span className={`${chip} border border-border text-muted-foreground`}>{inContext || node.webSaving ? 'Saving…' : `Web · ${node.site ?? ''}`}</span>;
	return null;
}

/** The Lib column: a bookmark to save a web page, tinted once it's in the library */
export function LibraryMark({ node, onSave }: { node: Node; onSave: () => void }) {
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
