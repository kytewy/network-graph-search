/** Date wording for sources and workstreams. Safe to import in the browser (no database). */

/** "Today", "Yesterday", or a short date like "Nov 20". */
export function formatAdded(date: Date, now: Date = new Date()): string {
	const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
	const diff = Math.round((day(now) - day(date)) / 86_400_000);
	if (diff === 0) return 'Today';
	if (diff === 1) return 'Yesterday';
	const sameYear = date.getFullYear() === now.getFullYear();
	return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
}
