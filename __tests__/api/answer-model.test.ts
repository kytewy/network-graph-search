/**
 * @vitest-environment node
 */

/** The model that writes Report answers: ANSWER_MODEL, through OpenAI or (for "vendor/model" ids) OpenRouter */

const create = vi.fn();
const constructed: Array<Record<string, unknown>> = [];

vi.mock('openai', async () => {
	const actual = await vi.importActual<Record<string, unknown>>('openai');
	class FakeOpenAI {
		chat = { completions: { create } };
		constructor(options: Record<string, unknown>) {
			constructed.push(options);
		}
	}
	return { __esModule: true, ...actual, default: FakeOpenAI };
});

import { ANSWER_MAX_TOKENS, answerModel, getAnswerCompletion, OPENROUTER_BASE_URL } from '@/lib/utils/openai-client';
import { costOf, COST_USD } from '@/lib/utils/spend-cap';

beforeEach(() => {
	create.mockReset().mockResolvedValue({ choices: [{ message: { content: '{"short":"ok"}' } }] });
	constructed.length = 0;
	vi.stubEnv('OPENAI_API_KEY', 'sk-test');
});
afterEach(() => vi.unstubAllEnvs());

describe('answerModel', () => {
	it('is gpt-4o-mini by default and ANSWER_MODEL otherwise', () => {
		expect(answerModel({} as NodeJS.ProcessEnv)).toBe('gpt-4o-mini');
		expect(answerModel({ ANSWER_MODEL: 'gpt-4.1-mini' } as unknown as NodeJS.ProcessEnv)).toBe('gpt-4.1-mini');
	});
});

describe('getAnswerCompletion', () => {
	it('sends an OpenAI model to OpenAI', async () => {
		const out = await getAnswerCompletion('prompt', 'gpt-4.1-mini');
		expect(out).toEqual({ short: 'ok' });
		expect(create.mock.calls[0][0].model).toBe('gpt-4.1-mini');
		expect(constructed.some((o) => o.baseURL === OPENROUTER_BASE_URL)).toBe(false);
	});

	it('sends a vendor/model id to OpenRouter with its own key, timeout and capped fetch', async () => {
		vi.stubEnv('OPENROUTER_API_KEY', 'or-test');
		await getAnswerCompletion('prompt', 'anthropic/claude-sonnet-4.5');
		const client = constructed.find((o) => o.baseURL === OPENROUTER_BASE_URL);
		expect(client?.apiKey).toBe('or-test');
		expect(client?.timeout).toBeGreaterThan(0);
		expect(typeof client?.fetch).toBe('function');
		expect(create.mock.calls[0][0].model).toBe('anthropic/claude-sonnet-4.5');
	});

	it('caps the reply length, so OpenRouter reserves a few cents per answer, not the model maximum', async () => {
		await getAnswerCompletion('prompt', 'gpt-4o-mini');
		expect(create.mock.calls[0][0].max_tokens).toBe(ANSWER_MAX_TOKENS);
		expect(ANSWER_MAX_TOKENS).toBeLessThanOrEqual(2000);
	});

	it('says what is missing when an OpenRouter model has no key', async () => {
		vi.stubEnv('OPENROUTER_API_KEY', '');
		await expect(getAnswerCompletion('prompt', 'anthropic/claude-sonnet-4.5')).rejects.toThrow(/OPENROUTER_API_KEY/);
	});
});

describe('spend cap', () => {
	it('counts OpenRouter calls', () => {
		expect(costOf('https://openrouter.ai/api/v1/chat/completions')).toBe(COST_USD.openrouter);
	});
});
