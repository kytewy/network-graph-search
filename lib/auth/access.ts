/**
 * Shared-password access for the deployed app. With SITE_PASSWORD set, every page and API call
 * needs the access cookie, which /api/login sets. Without it, local development lets everyone in,
 * but production stays locked, so a missing setting never leaves the app (and its API spend) open.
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

/** allow: go on; login: send the page to /login; deny: refuse the API call with 401.
 * requirePassword (production): with no password set, nobody gets past the login page. */
export async function accessDecision(
	pathname: string,
	cookie: string | undefined,
	password: string | undefined,
	requirePassword = false,
): Promise<'allow' | 'login' | 'deny'> {
	if (PUBLIC_PATHS.includes(pathname)) return 'allow';
	if (!password && !requirePassword) return 'allow';
	if (password && cookie && cookie === (await accessToken(password))) return 'allow';
	return pathname.startsWith('/api/') ? 'deny' : 'login';
}

const HOME = '/graph';
const BASE = 'http://lantern.invalid';

/** Where to go after logging in: a path on this site only, never another site.
 * Parsed the way a browser would, so "/\evil.com" or a tab in "/\t/evil.com" can't slip out. */
export function safeNext(next: string | null): string {
	if (!next || !next.startsWith('/') || /[\\\u0000-\u001f]/.test(next)) return HOME;
	try {
		const url = new URL(next, BASE);
		return url.origin === BASE ? url.pathname + url.search + url.hash : HOME;
	} catch {
		return HOME;
	}
}
