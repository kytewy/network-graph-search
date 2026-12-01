import { NextRequest, NextResponse } from 'next/server';
import { ACCESS_COOKIE, accessDecision } from '@/lib/auth/access';

/** Keeps the deployed app behind the shared password (see lib/auth/access.ts) */
export async function middleware(request: NextRequest) {
	const { pathname, search } = request.nextUrl;
	const decision = await accessDecision(
		pathname,
		request.cookies.get(ACCESS_COOKIE)?.value,
		process.env.SITE_PASSWORD,
		process.env.NODE_ENV === 'production',
	);
	if (decision === 'allow') return NextResponse.next();
	if (decision === 'deny') return NextResponse.json({ error: 'Please log in again.' }, { status: 401 });
	const login = new URL('/login', request.url);
	login.searchParams.set('next', pathname + search);
	return NextResponse.redirect(login);
}

export const config = {
	// Everything except Next.js's own files and static assets
	matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'],
};
