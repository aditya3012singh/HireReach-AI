import { NextRequest, NextResponse } from 'next/server';
import { PDFParse } from 'pdf-parse';
import { requireAppAuth } from '@/lib/auth';

export async function POST(req: NextRequest) {
  const authErr = requireAppAuth(req);
  if (authErr) return authErr;

  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ error: 'No file uploaded' }, { status: 400 });
    }

    const fileType = file.type || '';
    const fileName = file.name || '';
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    let extractedText = '';

    if (fileType.includes('pdf') || fileName.toLowerCase().endsWith('.pdf')) {
      const parser = new PDFParse({ data: buffer });
      const result = await parser.getText();
      extractedText = result.text || '';
    } else {
      // Plain text or markdown
      extractedText = buffer.toString('utf-8');
    }

    // Clean up excessive whitespace
    const cleanedText = extractedText
      .replace(/\r\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    // Basic heuristic to extract potential candidate name (usually first non-empty line)
    const lines = cleanedText.split('\n').map((l) => l.trim()).filter(Boolean);
    const candidateName = lines.length > 0 && lines[0].length < 40 ? lines[0] : '';

    return NextResponse.json({
      text: cleanedText,
      fileName,
      candidateName,
      characterCount: cleanedText.length,
    });
  } catch (error: unknown) {
    console.error('Error parsing resume:', error);
    return NextResponse.json(
      { error: 'Failed to extract text from resume. Please copy and paste the text manually.' },
      { status: 500 }
    );
  }
}
