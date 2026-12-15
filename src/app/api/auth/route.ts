import { NextRequest, NextResponse } from 'next/server';
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  getAccessPassword,
  isAuthRequired,
  isRequestAuthenticated,
  timingSafeMatch,
} from '@/lib/auth';

export async function GET(req: NextRequest) {
  const authRequired = isAuthRequired();
  const authenticated = isRequestAuthenticated(req);
  return NextResponse.json({ authRequired, authenticated });
}

export async function POST(req: NextRequest) {
  try {
    const expected = getAccessPassword();
    if (!expected) {
      return NextResponse.json({ authenticated: true, authRequired: false });
    }

    const body = await req.json();
    const password = typeof body.password === 'string' ? body.password.trim() : '';

    if (!password || !timingSafeMatch(password, expected)) {
      return NextResponse.json({ error: 'Incorrect access passcode.' }, { status: 401 });
    }

    const token = createSessionToken();
    const res = NextResponse.json({ authenticated: true, authRequired: true });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 7 * 24 * 60 * 60,
    });
    return res;
  } catch {
    return NextResponse.json({ error: 'Invalid login request' }, { status: 400 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ authenticated: false });
  res.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return res;
}
