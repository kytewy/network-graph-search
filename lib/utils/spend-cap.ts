/**
 * A daily cap on what the app spends on OpenAI and Exa. Every paid call goes through cappedFetch
 * (the OpenAI and Exa clients use it as their fetch), which adds the call's estimated cost to
 * today's total and refuses it once the total would pass the cap.
 *
 * The total is kept in memory, so it is per server instance and starts again on each deploy.
 */

export const SPEND_CAP_MESSAGE = "Today's usage limit is reached. It resets at midnight UTC.";

/** Estimated cost of one call, in dollars (on the high side, so the cap errs towards stopping early) */
export const COST_USD = { llm: 0.005, openrouter: 0.02, exa: 0.01, exaAgent: 0.1 } as const;

const DEFAULT_CAP_USD = 5;
/** Totals are kept in thousandths of a dollar so adding small costs stays exact */
const units = (usd: number) => Math.round(usd * 1000);

let day = '';
let spent = 0;

export function costOf(url: string): number {
	const { hostname, pathname } = new URL(url);
	if (hostname === 'api.openai.com') return COST_USD.llm;
	// Stronger models through OpenRouter cost more per answer
	if (hostname === 'openrouter.ai') return COST_USD.openrouter;
	if (hostname === 'api.exa.ai') return pathname.startsWith('/responses') ? COST_USD.exaAgent : COST_USD.exa;
	return 0;
}

/** DAILY_SPEND_CAP_USD when set; otherwise $5 in production and no cap in development */
export function dailyCapUsd(env: NodeJS.ProcessEnv = process.env): number | null {
	const set = Number(env.DAILY_SPEND_CAP_USD);
	if (set > 0) return set;
	return env.NODE_ENV === 'production' ? DEFAULT_CAP_USD : null;
}

/** Adds the call to today's total, or returns false when it would pass the cap */
export function trySpend(url: string, now = new Date(), env: NodeJS.ProcessEnv = process.env): boolean {
	const cap = dailyCapUsd(env);
	const cost = units(costOf(url));
	if (cap === null || cost === 0) return true;
	const today = now.toISOString().slice(0, 10);
	if (today !== day) [day, spent] = [today, 0];
	if (spent + cost > units(cap)) return false;
	spent += cost;
	return true;
}

/** Test helper: clears today's total */
export function resetSpend() {
	[day, spent] = ['', 0];
}

const CAP_HEADER = 'x-spend-cap';

/**
 * fetch with the daily cap. Over the cap it answers 429 itself, marked not retryable, so the
 * OpenAI SDK fails at once instead of retrying, and plain callers see an ordinary failed response.
 */
export const cappedFetch: typeof fetch = async (input, init) => {
	const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
	if (trySpend(url)) return fetch(input, init);
	return Response.json(
		{ error: { message: SPEND_CAP_MESSAGE, type: 'spend_cap' } },
		{ status: 429, headers: { 'x-should-retry': 'false', [CAP_HEADER]: '1' } }
	);
};

/** Is this the error an SDK call throws when the cap refused it? */
export function isSpendCapError(error: unknown): boolean {
	const e = error as { status?: number; headers?: Headers } | null;
	return e?.status === 429 && e.headers?.get?.(CAP_HEADER) === '1';
}
