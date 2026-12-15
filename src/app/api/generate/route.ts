import { NextRequest, NextResponse } from 'next/server';
import { requireAppAuth } from '@/lib/auth';
import { generateOutreachEmail } from '@/lib/gemini';
import { GenerateEmailRequest } from '@/types';

export async function POST(req: NextRequest) {
  const authErr = requireAppAuth(req);
  if (authErr) return authErr;

  try {
    const body = (await req.json()) as GenerateEmailRequest;

    if (!body.jobTitle && !body.jobDescription) {
      return NextResponse.json(
        { error: 'Please provide at least a Job Title or Job Description.' },
        { status: 400 }
      );
    }

    const result = await generateOutreachEmail(body);
    return NextResponse.json(result);
  } catch (error: unknown) {
    console.error('API Error in /api/generate:', error);
    return NextResponse.json(
      { error: 'Failed to generate email. Please check your inputs and try again.' },
      { status: 500 }
    );
  }
}
