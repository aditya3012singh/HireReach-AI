import { NextRequest, NextResponse } from 'next/server';
import { requireAppAuth } from '@/lib/auth';
import { findRecruiterEmails } from '@/lib/email-finder';

export async function POST(req: NextRequest) {
  const authErr = requireAppAuth(req);
  if (authErr) return authErr;

  try {
    const body = await req.json();
    const result = await findRecruiterEmails({
      recipientName: body.recipientName,
      companyName: body.companyName,
      companyDomain: body.companyDomain,
      hunterApiKey: body.hunterApiKey,
    });
    return NextResponse.json(result);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to find email candidates';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
