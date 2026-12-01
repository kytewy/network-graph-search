import { NextResponse } from 'next/server';
import { ACCESS_COOKIE } from '@/lib/auth/access';

/** Signs out: clears the access cookie, so the next page asks for the password again */
export async function POST() {
	const res = NextResponse.json({ ok: true });
	res.cookies.set(ACCESS_COOKIE, '', { path: '/', maxAge: 0 });
	return res;
}
