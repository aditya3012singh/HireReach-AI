import { NextRequest, NextResponse } from 'next/server';
import { requireAppAuth } from '@/lib/auth';
import { parseHiringPost } from '@/lib/post-parser';

export async function POST(req: NextRequest) {
  const authErr = requireAppAuth(req);
  if (authErr) return authErr;

  try {
    const body = await req.json();
    const postText = typeof body.postText === 'string' ? body.postText.trim() : '';
    if (!postText) {
      return NextResponse.json(
        { error: 'Please paste a hiring post link (URL) or post text.' },
        { status: 400 }
      );
    }

    const result = await parseHiringPost({
      postText,
      authorName: body.authorName,
      tone: body.tone,
      apiKey: body.apiKey,
    });

    return NextResponse.json(result);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to parse hiring post';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
