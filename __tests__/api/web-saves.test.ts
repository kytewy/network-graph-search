/**
 * @vitest-environment node
 */

/**
 * Web pages going into a chat are saved one request each, up to 8 per search, so their limit must allow
 * two searches back to back. Add by link keeps its own, tighter limit.
 */
import { NextRequest } from 'next/server';

vi.mock('@/lib/sources/save-unchecked', () => ({
	saveUnchecked: vi.fn(async (url: string) => ({ node: { id: url, label: url }, created: true })),
}));

import { POST as saveWebPage } from '@/app/api/sources/web/route';
import { RATE_LIMITS, rateLimit, resetRateLimits } from '@/lib/utils/api-guard';

const save = (i: number, ip = '1.2.3.4') =>
	saveWebPage(new NextRequest('http://localhost/api/sources/web', {
		method: 'POST',
		body: JSON.stringify({ url: `https://example.test/page-${i}` }),
		headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
	}));

describe('saving web pages for a chat', () => {
	beforeEach(() => resetRateLimits());

	it('lets two searches’ worth of pages (16) through in a minute', async () => {
		for (let i = 0; i < 16; i++) expect((await save(i)).status).toBe(200);
	});

	it('still stops a flood, at its own limit', async () => {
		const { limit } = RATE_LIMITS.webSaves;
		expect(limit).toBeGreaterThanOrEqual(16);
		for (let i = 0; i < limit; i++) await save(i);
		expect((await save(limit)).status).toBe(429);
	});

	it('doesn’t use up Add by link’s allowance, which stays at 10 a minute', async () => {
		for (let i = 0; i < 16; i++) await save(i);
		const add = () => rateLimit(new NextRequest('http://localhost/api/sources', { headers: { 'x-forwarded-for': '1.2.3.4' } }), 'sources');
		for (let i = 0; i < RATE_LIMITS.sources.limit; i++) expect(add()).toBeNull();
		expect(add()?.status).toBe(429);
	});
});
