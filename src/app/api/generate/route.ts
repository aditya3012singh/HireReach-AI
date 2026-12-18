import { NextRequest, NextResponse } from 'next/server';
import { requireAppAuth } from '@/lib/auth';
import { generateOutreachEmail } from '@/lib/gemini';
import { findBestMatchingProject } from '@/lib/project-matcher';
import { readMasterTex } from '@/lib/storage';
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

    if (!body.matchedProject) {
      const masterTex = await readMasterTex().catch(() => '');
      if (masterTex) {
        body.matchedProject = findBestMatchingProject(
          masterTex,
          body.jobDescription || '',
          body.jobTitle || ''
        );
      }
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
