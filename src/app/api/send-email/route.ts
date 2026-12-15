import { NextRequest, NextResponse } from 'next/server';
import { requireAppAuth } from '@/lib/auth';
import { sendOutreachEmail } from '@/lib/mailer';
import { SendEmailRequest } from '@/types';

export async function GET(req: NextRequest) {
  const authErr = requireAppAuth(req);
  if (authErr) return authErr;

  const configured = Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);
  return NextResponse.json({
    configured,
    gmailUser: process.env.GMAIL_USER || '',
  });
}

export async function POST(req: NextRequest) {
  const authErr = requireAppAuth(req);
  if (authErr) return authErr;

  try {
    const body = (await req.json()) as SendEmailRequest;
    const result = await sendOutreachEmail(body);
    return NextResponse.json(result);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to send email via Gmail SMTP';
    console.error('Error in POST /api/send-email:', error);
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
