import type { Node } from '@/lib/config/types';

/** A web result's score: dashed and "~", since it's scored on the page's best quote, not its passages */
export function WebScore({ score }: { score: number }) {
	return (
		<span title="Scored on the page’s title, best quote and opening; exact once saved" className="inline-block rounded border border-dashed border-muted-foreground/60 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground">
			~{Math.round(score * 100)}
		</span>
	);
}

/** Where a result came from, when that's worth saying: a web page (not saved yet), saving, AI-labelled, or why it failed */
export function OriginTag({ node, inContext }: { node: Node; inContext?: boolean }) {
	const chip = 'ml-1 inline-block whitespace-nowrap rounded-full px-1.5 text-[11px] leading-4';
	if (node.webError) return <span className={`${chip} bg-destructive/10 text-destructive`} title={node.webError}>Couldn’t save</span>;
	if (node.onWeb) return <span className={`${chip} border border-border text-muted-foreground`}>{inContext ? 'Saving…' : `Web · ${node.site ?? ''}`}</span>;
	if (node.unchecked) return <span className={`${chip} bg-primary-soft text-primary`} title="Saved from the web; its publisher, type and country are AI guesses until reviewed on Sources">AI-labelled</span>;
	return null;
}
