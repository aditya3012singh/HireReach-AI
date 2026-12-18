import { NextRequest, NextResponse } from 'next/server';
import { requireAppAuth } from '@/lib/auth';
import { generateInterviewPrepBrief } from '@/lib/interview-prep';

export async function POST(req: NextRequest) {
  const authErr = requireAppAuth(req);
  if (authErr) return authErr;

  try {
    const body = await req.json();
    const brief = await generateInterviewPrepBrief({
      companyName: body.companyName || '',
      jobTitle: body.jobTitle || '',
      jobDescription: body.jobDescription || '',
      resumeText: body.resumeText || '',
      apiKey: body.apiKey,
    });
    return NextResponse.json(brief);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to generate interview prep brief';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
