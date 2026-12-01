/**
 * @vitest-environment node
 */
import { NextRequest } from 'next/server';
import { accessDecision, accessToken, ACCESS_COOKIE, safeNext } from '@/lib/auth/access';
import { middleware } from '@/middleware';
import { POST } from '@/app/api/login/route';
import { resetRateLimits } from '@/lib/utils/api-guard';

describe('accessToken', () => {
	it('is a stable hash that never contains the password', async () => {
		const t = await accessToken('hunter2');
		expect(t).toBe(await accessToken('hunter2'));
		expect(t).not.toBe(await accessToken('hunter3'));
		expect(t).not.toContain('hunter2');
		expect(t).toMatch(/^[0-9a-f]{64}$/);
	});
});

describe('accessDecision', () => {
	it('lets everyone in when no password is set', async () => {
		expect(await accessDecision('/graph', undefined, undefined)).toBe('allow');
	});

	it('sends pages to the login page and refuses API calls without the cookie', async () => {
		expect(await accessDecision('/graph', undefined, 'pw')).toBe('login');
		expect(await accessDecision('/api/reranked-vector-search', undefined, 'pw')).toBe('deny');
		expect(await accessDecision('/graph', 'wrong', 'pw')).toBe('login');
	});

	it('allows the right cookie', async () => {
		expect(await accessDecision('/graph', await accessToken('pw'), 'pw')).toBe('allow');
	});

	it('locks the app when production has no password, keeping login and the health check open', async () => {
		expect(await accessDecision('/graph', undefined, undefined, true)).toBe('login');
		expect(await accessDecision('/api/workstreams', undefined, undefined, true)).toBe('deny');
		expect(await accessDecision('/api/workstreams', 'anything', '', true)).toBe('deny');
		for (const p of ['/login', '/api/login', '/api/db-health']) expect(await accessDecision(p, undefined, undefined, true)).toBe('allow');
	});

	it('keeps the login page and the health check open', async () => {
		for (const p of ['/login', '/api/login', '/api/db-health']) expect(await accessDecision(p, undefined, 'pw')).toBe('allow');
	});
});

describe('safeNext', () => {
	it('only returns to paths on this site', () => {
		expect(safeNext('/graph?ws=1')).toBe('/graph?ws=1');
		expect(safeNext('//evil.com')).toBe('/graph');
		expect(safeNext('https://evil.com')).toBe('/graph');
		expect(safeNext(null)).toBe('/graph');
	});

	it('refuses paths a browser would read as another site', () => {
		expect(safeNext('/\\evil.com')).toBe('/graph');
		expect(safeNext('/\\/evil.com')).toBe('/graph');
		expect(safeNext('/\t/evil.com')).toBe('/graph');
		expect(safeNext('/%2F/evil.com')).toBe('/%2F/evil.com');
		expect(safeNext('')).toBe('/graph');
	});
});

describe('middleware', () => {
	afterEach(() => vi.unstubAllEnvs());

	it('redirects a page to /login with where to go next', async () => {
		vi.stubEnv('SITE_PASSWORD', 'pw');
		const res = await middleware(new NextRequest('http://localhost/graph?ws=1'));
		expect(res.status).toBe(307);
		const to = new URL(res.headers.get('location')!);
		expect(to.pathname).toBe('/login');
		expect(to.searchParams.get('next')).toBe('/graph?ws=1');
	});

	it('answers 401 to an API call', async () => {
		vi.stubEnv('SITE_PASSWORD', 'pw');
		const res = await middleware(new NextRequest('http://localhost/api/workstreams'));
		expect(res.status).toBe(401);
	});

	it('locks the app in production when SITE_PASSWORD is missing', async () => {
		vi.stubEnv('NODE_ENV', 'production');
		vi.stubEnv('SITE_PASSWORD', '');
		expect((await middleware(new NextRequest('http://localhost/api/workstreams'))).status).toBe(401);
		expect((await middleware(new NextRequest('http://localhost/graph'))).status).toBe(307);
	});

	it('lets a request with the cookie through', async () => {
		vi.stubEnv('SITE_PASSWORD', 'pw');
		const req = new NextRequest('http://localhost/graph', { headers: { cookie: `${ACCESS_COOKIE}=${await accessToken('pw')}` } });
		const res = await middleware(req);
		expect(res.headers.get('x-middleware-next')).toBe('1');
	});
});

describe('POST /api/login', () => {
	beforeEach(() => resetRateLimits());
	afterEach(() => vi.unstubAllEnvs());
	const login = (body: unknown) =>
		POST(new NextRequest('http://localhost/api/login', { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }));

	it('sets the cookie for the right password', async () => {
		vi.stubEnv('SITE_PASSWORD', 'pw');
		const res = await login({ password: 'pw' });
		expect(res.status).toBe(200);
		const cookie = res.cookies.get(ACCESS_COOKIE);
		expect(cookie?.value).toBe(await accessToken('pw'));
		expect(cookie?.httpOnly).toBe(true);
	});

	it('refuses a wrong password without setting a cookie', async () => {
		vi.stubEnv('SITE_PASSWORD', 'pw');
		const res = await login({ password: 'nope' });
		expect(res.status).toBe(401);
		expect(res.cookies.get(ACCESS_COOKIE)).toBeUndefined();
	});

	it('refuses to log in when production has no password set', async () => {
		vi.stubEnv('NODE_ENV', 'production');
		vi.stubEnv('SITE_PASSWORD', '');
		const res = await login({ password: 'anything' });
		expect(res.status).toBe(503);
		expect(res.cookies.get(ACCESS_COOKIE)).toBeUndefined();
	});

	it('rejects a malformed body with 400', async () => {
		vi.stubEnv('SITE_PASSWORD', 'pw');
		expect((await login({})).status).toBe(400);
	});
});

describe('POST /api/logout', () => {
	it('clears the access cookie', async () => {
		const { POST: logout } = await import('@/app/api/logout/route');
		const res = await logout();
		expect(res.status).toBe(200);
		const cookie = res.cookies.get(ACCESS_COOKIE);
		expect(cookie?.value).toBe('');
		expect(cookie?.maxAge).toBe(0);
	});

	it('is open without the cookie, so an expired session can still sign out', async () => {
		expect(await accessDecision('/api/logout', undefined, 'pw')).toBe('allow');
	});
});
