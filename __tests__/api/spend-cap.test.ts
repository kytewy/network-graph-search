/**
 * @vitest-environment node
 */
import { cappedFetch, costOf, dailyCapUsd, isSpendCapError, resetSpend, SPEND_CAP_MESSAGE, trySpend, COST_USD } from '@/lib/utils/spend-cap';
import { serverError } from '@/lib/utils/api-guard';
import { APIError } from 'openai';

const prod = { NODE_ENV: 'production' } as NodeJS.ProcessEnv;
const OPENAI = 'https://api.openai.com/v1/chat/completions';

beforeEach(() => resetSpend());

describe('what a call costs', () => {
	it('prices OpenAI, Exa search and the Exa agent, and nothing else', () => {
		expect(costOf(OPENAI)).toBe(COST_USD.llm);
		expect(costOf('https://api.exa.ai/search')).toBe(COST_USD.exa);
		expect(costOf('https://api.exa.ai/contents')).toBe(COST_USD.exa);
		expect(costOf('https://api.exa.ai/responses')).toBe(COST_USD.exaAgent);
		expect(costOf('https://example.pinecone.io/query')).toBe(0);
	});
});

describe('the daily cap', () => {
	it('is $5 in production, off in development, and DAILY_SPEND_CAP_USD overrides both', () => {
		expect(dailyCapUsd(prod)).toBe(5);
		expect(dailyCapUsd({ NODE_ENV: 'development' } as NodeJS.ProcessEnv)).toBeNull();
		expect(dailyCapUsd({ ...prod, DAILY_SPEND_CAP_USD: '2.5' })).toBe(2.5);
		expect(dailyCapUsd({ NODE_ENV: 'development', DAILY_SPEND_CAP_USD: '1' } as NodeJS.ProcessEnv)).toBe(1);
	});

	it('refuses calls once the day’s estimate would pass the cap', () => {
		const env = { ...prod, DAILY_SPEND_CAP_USD: '0.02' };
		const now = new Date('2026-12-01T10:00:00Z');
		expect(trySpend(OPENAI, now, env)).toBe(true);
		expect(trySpend(OPENAI, now, env)).toBe(true);
		expect(trySpend(OPENAI, now, env)).toBe(true);
		expect(trySpend(OPENAI, now, env)).toBe(true);
		expect(trySpend(OPENAI, now, env)).toBe(false);
	});

	it('starts again at midnight UTC', () => {
		const env = { ...prod, DAILY_SPEND_CAP_USD: '0.005' };
		expect(trySpend(OPENAI, new Date('2026-12-01T23:59:00Z'), env)).toBe(true);
		expect(trySpend(OPENAI, new Date('2026-12-01T23:59:30Z'), env)).toBe(false);
		expect(trySpend(OPENAI, new Date('2026-12-02T00:00:10Z'), env)).toBe(true);
	});

	it('never counts free calls', () => {
		const env = { ...prod, DAILY_SPEND_CAP_USD: '0.001' };
		for (let i = 0; i < 5; i++) expect(trySpend('https://example.pinecone.io/query', new Date(), env)).toBe(true);
	});
});

describe('cappedFetch', () => {
	afterEach(() => vi.unstubAllEnvs());

	it('answers 429, not retryable, without calling the network when over the cap', async () => {
		vi.stubEnv('DAILY_SPEND_CAP_USD', '0.001');
		const real = vi.spyOn(globalThis, 'fetch');
		const res = await cappedFetch(OPENAI, { method: 'POST' });
		expect(real).not.toHaveBeenCalled();
		expect(res.status).toBe(429);
		expect(res.headers.get('x-should-retry')).toBe('false');
		expect((await res.json()).error.message).toBe(SPEND_CAP_MESSAGE);
		real.mockRestore();
	});

	it('passes the call through when under the cap', async () => {
		vi.stubEnv('DAILY_SPEND_CAP_USD', '1');
		const real = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'));
		await cappedFetch(OPENAI, { method: 'POST' });
		expect(real).toHaveBeenCalledOnce();
		real.mockRestore();
	});
});

describe('a refused call reaches the user as a plain message', () => {
	it('recognises the SDK error a cap refusal turns into', async () => {
		vi.stubEnv('DAILY_SPEND_CAP_USD', '0.001');
		const res = await cappedFetch(OPENAI);
		const error = APIError.generate(429, await res.json(), undefined, res.headers);
		expect(isSpendCapError(error)).toBe(true);
		expect(isSpendCapError(APIError.generate(429, {}, undefined, new Headers()))).toBe(false);
		vi.unstubAllEnvs();
	});

	it('serverError answers 429 with the cap message', async () => {
		vi.stubEnv('DAILY_SPEND_CAP_USD', '0.001');
		const res = await cappedFetch(OPENAI);
		const out = serverError('test', APIError.generate(429, await res.json(), undefined, res.headers));
		expect(out.status).toBe(429);
		expect((await out.json()).error).toBe(SPEND_CAP_MESSAGE);
		vi.unstubAllEnvs();
	});
});
