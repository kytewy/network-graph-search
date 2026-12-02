/**
 * @vitest-environment node
 */
import { NextRequest } from 'next/server';
import { AnswerError } from '@/lib/workstreams/answers';

const writeReport = vi.fn();
const getWrittenReport = vi.fn();
vi.mock('@/lib/workstreams/written-report', () => ({ writeReport: (id: string) => writeReport(id), getWrittenReport: (id: string) => getWrittenReport(id) }));
vi.mock('@/lib/workstreams/answers', async () => ({ AnswerError: class AnswerError extends Error {} }));

import { GET, POST } from '@/app/api/workstreams/[id]/written-report/route';
import { resetRateLimits } from '@/lib/utils/api-guard';
import { reportModel } from '@/lib/utils/openai-client';

const ctx = { params: Promise.resolve({ id: 'w1' }) };
const req = (method: string) => new NextRequest('http://localhost/api/workstreams/w1/written-report', { method, headers: { 'x-forwarded-for': '9.9.9.9' } });
const SAVED = { report: { summary: 'S', sections: [], gaps: [], next: [], sources: [], claims: 0, quoted: 0 }, model: 'gpt-4o-mini', writtenAt: '2026-12-02' };

beforeEach(() => {
	resetRateLimits();
	writeReport.mockReset();
	getWrittenReport.mockReset();
	vi.unstubAllEnvs();
});

describe('the written report route', () => {
	it('writes the report and returns it', async () => {
		writeReport.mockResolvedValue(SAVED);
		const res = await POST(req('POST'), ctx);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ saved: SAVED });
		expect(writeReport).toHaveBeenCalledWith('w1');
	});

	it('says what to do first when there are no answers to write from', async () => {
		const { AnswerError: Mocked } = await import('@/lib/workstreams/answers');
		writeReport.mockRejectedValue(new (Mocked as typeof AnswerError)('Write at least one question’s answer first'));
		const res = await POST(req('POST'), ctx);
		expect(res.status).toBe(400);
		expect((await res.json()).error).toMatch(/answer first/);
	});

	it('is turned off in production unless saving is allowed', async () => {
		vi.stubEnv('NODE_ENV', 'production');
		vi.stubEnv('ALLOW_TAG_WRITES', '');
		expect((await POST(req('POST'), ctx)).status).toBe(403);
		expect(writeReport).not.toHaveBeenCalled();
	});

	it('returns the saved report, or null before one is written', async () => {
		getWrittenReport.mockResolvedValue(null);
		expect(await (await GET(req('GET'), ctx)).json()).toEqual({ saved: null });
	});
});

describe('the report’s writer', () => {
	it('is the answer model unless REPORT_MODEL picks another', () => {
		expect(reportModel({ ANSWER_MODEL: 'gpt-4o-mini' } as unknown as NodeJS.ProcessEnv)).toBe('gpt-4o-mini');
		expect(reportModel({ ANSWER_MODEL: 'gpt-4o-mini', REPORT_MODEL: ' anthropic/claude-sonnet-5.5 ' } as unknown as NodeJS.ProcessEnv)).toBe('anthropic/claude-sonnet-5.5');
	});
});
