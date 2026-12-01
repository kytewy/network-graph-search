/**
 * Shared-password access for the deployed app. With SITE_PASSWORD set, every page and API call
 * needs the access cookie, which /api/login sets. Without it (local development) everyone is let in.
 * Runs in middleware, so it uses Web Crypto rather than node:crypto.
 */

export const ACCESS_COOKIE = 'lantern_access';
/** Testers type the password once a month at most */
export const ACCESS_MAX_AGE_S = 30 * 24 * 60 * 60;

/** Open without the cookie: logging in and out, and the health check Render polls */
const PUBLIC_PATHS = ['/login', '/api/login', '/api/logout', '/api/db-health'];

/** The cookie's value: a hash, so the cookie never holds the password, and changing it logs everyone out */
export async function accessToken(password: string): Promise<string> {
	const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`lantern-access:${password}`));
	return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** allow: go on; login: send the page to /login; deny: refuse the API call with 401 */
export async function accessDecision(pathname: string, cookie: string | undefined, password: string | undefined): Promise<'allow' | 'login' | 'deny'> {
	if (!password || PUBLIC_PATHS.includes(pathname)) return 'allow';
	if (cookie && cookie === (await accessToken(password))) return 'allow';
	return pathname.startsWith('/api/') ? 'deny' : 'login';
}

/** Where to go after logging in: a path on this site only, never another site */
export function safeNext(next: string | null): string {
	return next && next.startsWith('/') && !next.startsWith('//') ? next : '/graph';
}
