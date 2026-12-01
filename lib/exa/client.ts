/**
 * Exa, reached through the OpenAI SDK (Exa's /responses runs its research agent). Server only:
 * the key never reaches the browser. Agent runs can take minutes, so the timeout is long and nothing retries.
 */
import OpenAI from 'openai';
import { cappedFetch } from '@/lib/utils/spend-cap';

export const EXA_MODEL = 'exa-agent';
export const EXA_SETTINGS = { baseURL: 'https://api.exa.ai', timeout: 5 * 60_000, maxRetries: 0 } as const;

let _exa: OpenAI | null = null;

/** Is a key set? Lets the UI hide Exa features instead of failing */
export const exaConfigured = () => Boolean(process.env.EXA_API_KEY);

export function exa(): OpenAI {
	if (!_exa) {
		if (!process.env.EXA_API_KEY) throw new Error('EXA_API_KEY is not set: add it to .env and restart Docker');
		_exa = new OpenAI({ apiKey: process.env.EXA_API_KEY, ...EXA_SETTINGS, fetch: cappedFetch });
	}
	return _exa;
}
