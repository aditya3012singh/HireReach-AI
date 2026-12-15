import fs from 'fs/promises';
import { NextRequest, NextResponse } from 'next/server';
import { requireAppAuth } from '@/lib/auth';
import { resolvePdfPath, sanitizeFileName } from '@/lib/storage';

export async function GET(req: NextRequest) {
  const authErr = requireAppAuth(req);
  if (authErr) return authErr;

  const fileParam = req.nextUrl.searchParams.get('file');
  const download = req.nextUrl.searchParams.get('download') === '1';

  try {
    if (!fileParam) {
      return NextResponse.json({ error: 'Missing file query parameter' }, { status: 400 });
    }

    const resolved = await resolvePdfPath(fileParam);
    if (!resolved) {
      return NextResponse.json({ error: 'PDF file not found' }, { status: 404 });
    }

    const pdfBuffer = await fs.readFile(resolved);
    const safeName = sanitizeFileName(fileParam);

    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${safeName}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error: unknown) {
    console.error('Error serving PDF:', error);
    return NextResponse.json({ error: 'Failed to read PDF file' }, { status: 500 });
  }
}
