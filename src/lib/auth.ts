import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';

export const SESSION_COOKIE_NAME = 'hirereach_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function getAccessPassword(): string {
  return process.env.APP_ACCESS_PASSWORD?.trim() || '';
}

export function isAuthRequired(): boolean {
  return Boolean(getAccessPassword());
}

function getSigningSecret(): string {
  return process.env.APP_AUTH_SECRET?.trim() || getAccessPassword();
}

export function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function createSessionToken(): string {
  const exp = String(Date.now() + SESSION_TTL_MS);
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(exp)
    .digest('hex');
  return `${exp}.${sig}`;
}

export function verifySessionToken(token?: string): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [exp, sig] = parts;
  const expNum = Number(exp);
  if (!expNum || Number.isNaN(expNum) || expNum < Date.now()) {
    return false;
  }
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(exp)
    .digest('hex');
  return timingSafeMatch(sig, expectedSig);
}

export function isRequestAuthenticated(req: NextRequest): boolean {
  const password = getAccessPassword();
  if (!password) return true;

  const cookieToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (verifySessionToken(cookieToken)) return true;

  const headerKey =
    req.headers.get('x-hirereach-key')?.trim() ||
    req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() ||
    '';

  if (headerKey && timingSafeMatch(headerKey, password)) {
    return true;
  }

  return false;
}

export function requireAppAuth(
  req: NextRequest,
  extraHeaders?: Record<string, string>
): NextResponse | null {
  if (isRequestAuthenticated(req)) {
    return null;
  }
  return NextResponse.json(
    { error: 'Authentication required. Unlock HireReach AI first.' },
    { status: 401, headers: extraHeaders }
  );
}
