import OpenAI, { APIConnectionTimeoutError } from 'openai';
import { NextResponse } from 'next/server';
import { serverError } from '@/lib/utils/api-guard';
import { captureServerError } from '@/lib/observability/posthog-server';
import { log } from '@/lib/observability/logger';
import { cappedFetch } from '@/lib/utils/spend-cap';

/**
 * Wait at most 20 s per attempt and retry twice (the SDK retries
 * timeouts, rate limits and 5xx errors with backoff), so a stuck call
 * fails in about a minute instead of hanging the request.
 */
export const OPENAI_SETTINGS = { timeout: 20_000, maxRetries: 2 } as const;

let _openai: OpenAI | null = null;

function getOpenAIClient(): OpenAI {
	if (!_openai) {
		if (!process.env.OPENAI_API_KEY) {
			throw new Error('OPENAI_API_KEY is not set in environment variables');
		}
		_openai = new OpenAI({
			apiKey: process.env.OPENAI_API_KEY,
			...OPENAI_SETTINGS,
			fetch: cappedFetch,
		});
	}
	return _openai;
}

export const openai = new Proxy({} as OpenAI, {
	get(target, prop) {
		const client = getOpenAIClient();
		const value = (client as any)[prop];
		return typeof value === 'function' ? value.bind(client) : value;
	}
});

/**
 * Helper function to get JSON-formatted completion from GPT-4o-mini
 * @param prompt The prompt to send to the model
 * @returns Parsed JSON response
 */
export async function getJSONCompletion(prompt: string) {
	const response = await openai.chat.completions.create({
		model: 'gpt-4o-mini',
		messages: [{ role: 'user', content: prompt }],
		response_format: { type: 'json_object' },
		temperature: 0.3,
	});

	return parseJSONObject(response.choices[0].message.content);
}

export const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';
/** An answer is a short JSON object; the cap also stops OpenRouter reserving credit for the model's maximum */
export const ANSWER_MAX_TOKENS = 1200;
/** A whole report (R4) is several sections of JSON */
export const REPORT_MAX_TOKENS = 4000;

/** The model that writes the workstream's report; the answer model unless REPORT_MODEL picks another */
export function reportModel(env: NodeJS.ProcessEnv = process.env): string {
	return env.REPORT_MODEL?.trim() || answerModel(env);
}

/** The model that writes Report answers. A "vendor/model" id (e.g. anthropic/claude-sonnet-4.5) runs on OpenRouter */
export function answerModel(env: NodeJS.ProcessEnv = process.env): string {
	return env.ANSWER_MODEL?.trim() || 'gpt-4o-mini';
}

let _openrouter: OpenAI | null = null;

function openRouterClient(): OpenAI {
	if (!process.env.OPENROUTER_API_KEY) throw new Error('OPENROUTER_API_KEY is not set: it is needed for a vendor/model ANSWER_MODEL');
	if (!_openrouter) {
		_openrouter = new OpenAI({ apiKey: process.env.OPENROUTER_API_KEY, baseURL: OPENROUTER_BASE_URL, ...OPENAI_SETTINGS, fetch: cappedFetch });
	}
	return _openrouter;
}

/** A JSON reply from the answer model (ANSWER_MODEL unless one is given, as the evals do to compare models) */
export async function getAnswerCompletion(prompt: string, model = answerModel(), maxTokens = ANSWER_MAX_TOKENS) {
	const client = model.includes('/') ? openRouterClient() : openai;
	const response = await client.chat.completions.create({
		model,
		max_tokens: maxTokens,
		messages: [{ role: 'user', content: prompt }],
		response_format: { type: 'json_object' },
		temperature: 0.3,
	});
	return parseJSONObject(response.choices[0].message.content);
}

/**
 * Parses a model reply as a JSON object. Broken, truncated or non-object
 * replies give {} so callers fall back to defaults instead of throwing.
 */
export function parseJSONObject(text: string | null | undefined): Record<string, unknown> {
	if (!text) return {};
	const unfenced = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
	try {
		const value = JSON.parse(unfenced);
		return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
	} catch {
		return {};
	}
}

/** Error response for an LLM route: 504 when OpenAI timed out, otherwise 500. */
export function llmError(context: string, error: unknown, message = 'Internal server error') {
	if (error instanceof APIConnectionTimeoutError) {
		console.error(`[${context}] OpenAI timed out`);
		captureServerError(error, { context, timeout: true });
		log.warn('OpenAI timed out', { context });
		return NextResponse.json(
			{ error: 'The AI took too long to respond. Please try again.' },
			{ status: 504 }
		);
	}
	return serverError(context, error, message);
}
