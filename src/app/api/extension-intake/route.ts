import zlib from 'zlib';
import { NextRequest, NextResponse } from 'next/server';
import { requireAppAuth } from '@/lib/auth';
import {
  ExtensionIntakePayload,
  readIntakePayload,
  saveIntakePayload,
} from '@/lib/storage';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-hirereach-key',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

function encodeStatelessToken(payload: ExtensionIntakePayload): string | undefined {
  try {
    const compressed = zlib.deflateRawSync(JSON.stringify(payload)).toString('base64url');
    return compressed.length <= 6000 ? compressed : undefined;
  } catch {
    return undefined;
  }
}

function decodeStatelessToken(token: string): ExtensionIntakePayload | null {
  try {
    const jsonStr = zlib.inflateRawSync(Buffer.from(token, 'base64url')).toString('utf-8');
    return JSON.parse(jsonStr) as ExtensionIntakePayload;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const authErr = requireAppAuth(req, CORS_HEADERS);
  if (authErr) return authErr;

  const id = req.nextUrl.searchParams.get('id');
  const token = req.nextUrl.searchParams.get('p');

  try {
    if (id) {
      const payload = await readIntakePayload(id);
      if (payload) {
        return NextResponse.json(payload, { headers: CORS_HEADERS });
      }
    }

    if (token) {
      const decoded = decodeStatelessToken(token);
      if (decoded) {
        return NextResponse.json(decoded, { headers: CORS_HEADERS });
      }
    }

    if (!id && !token) {
      return NextResponse.json({ error: 'Missing intake id' }, { status: 400, headers: CORS_HEADERS });
    }

    return NextResponse.json({ error: 'Intake payload not found' }, { status: 404, headers: CORS_HEADERS });
  } catch (error: unknown) {
    console.error('Error reading intake payload:', error);
    return NextResponse.json({ error: 'Failed to load intake payload' }, { status: 500, headers: CORS_HEADERS });
  }
}

export async function POST(req: NextRequest) {
  const authErr = requireAppAuth(req, CORS_HEADERS);
  if (authErr) return authErr;

  try {
    const body = await req.json();
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text) {
      return NextResponse.json(
        { error: 'No post or job text provided.' },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const id = `in_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const payload: ExtensionIntakePayload = {
      id,
      kind: body.kind === 'job' ? 'job' : 'post',
      url: typeof body.url === 'string' ? body.url : '',
      authorName: typeof body.authorName === 'string' ? body.authorName.trim() : '',
      recruiterName: typeof body.recruiterName === 'string' ? body.recruiterName.trim() : '',
      justApplied: Boolean(body.justApplied),
      jobTitle: typeof body.jobTitle === 'string' ? body.jobTitle.trim() : '',
      companyName: typeof body.companyName === 'string' ? body.companyName.trim() : '',
      text: text.slice(0, 12000),
      createdAt: new Date().toISOString(),
    };

    await saveIntakePayload(payload);
    const token = encodeStatelessToken(payload);
    return NextResponse.json({ id, token, payload }, { headers: CORS_HEADERS });
  } catch (error: unknown) {
    console.error('Error saving extension intake:', error);
    return NextResponse.json(
      { error: 'Failed to save extension intake' },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
