import { NextRequest, NextResponse } from 'next/server';
import { ACCESS_COOKIE, ACCESS_MAX_AGE_S, accessToken } from '@/lib/auth/access';
import { loginRequestSchema } from '@/lib/contracts/access';
import { badRequest, rateLimit } from '@/lib/utils/api-guard';

/** Checks the shared password and, when it is right, sets the access cookie */
export async function POST(request: NextRequest) {
	const limited = rateLimit(request, 'login');
	if (limited) return limited;
	const parsed = loginRequestSchema.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return badRequest('Enter the password.');

	const expected = process.env.SITE_PASSWORD;
	if (!expected) return NextResponse.json({ ok: true });
	const token = await accessToken(parsed.data.password);
	if (token !== (await accessToken(expected))) return NextResponse.json({ error: "That password isn't right." }, { status: 401 });

	const res = NextResponse.json({ ok: true });
	res.cookies.set(ACCESS_COOKIE, token, {
		httpOnly: true,
		secure: process.env.NODE_ENV === 'production',
		sameSite: 'lax',
		path: '/',
		maxAge: ACCESS_MAX_AGE_S,
	});
	return res;
}
