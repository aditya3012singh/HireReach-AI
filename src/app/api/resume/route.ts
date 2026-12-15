import { NextRequest, NextResponse } from 'next/server';
import { requireAppAuth } from '@/lib/auth';
import {
  detectLocalCompiler,
  extractProfileFromLatex,
  tailorLatexResume,
} from '@/lib/latex';
import {
  MASTER_PDF_NAME,
  MASTER_PDF_PATH,
  fileExists,
  readMasterTex,
  writeMasterTex,
} from '@/lib/storage';

export async function GET(req: NextRequest) {
  const authErr = requireAppAuth(req);
  if (authErr) return authErr;

  try {
    const masterTex = await readMasterTex();
    const hasMasterPdf = await fileExists(MASTER_PDF_PATH);
    const localCompiler = await detectLocalCompiler();
    const profile = extractProfileFromLatex(masterTex);

    return NextResponse.json({
      masterTex,
      profile,
      hasMasterPdf,
      masterPdfName: hasMasterPdf ? MASTER_PDF_NAME : null,
      masterPdfUrl: hasMasterPdf
        ? `/api/resume-pdf?file=${encodeURIComponent(MASTER_PDF_NAME)}`
        : null,
      localCompiler,
    });
  } catch (error: unknown) {
    console.error('Error loading master resume:', error);
    return NextResponse.json({ error: 'Failed to load master resume' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const authErr = requireAppAuth(req);
  if (authErr) return authErr;

  try {
    const body = await req.json();

    if (body.action === 'save-master') {
      if (typeof body.masterTex !== 'string' || !body.masterTex.includes('\\begin{document}')) {
        return NextResponse.json(
          { error: 'Invalid LaTeX content: must contain \\begin{document}.' },
          { status: 400 }
        );
      }
      await writeMasterTex(body.masterTex);
      const profile = extractProfileFromLatex(body.masterTex);
      return NextResponse.json({ saved: true, profile });
    }

    const result = await tailorLatexResume({
      masterTex: body.masterTex,
      jobTitle: body.jobTitle || '',
      companyName: body.companyName || '',
      jobDescription: body.jobDescription || '',
      apiKey: body.apiKey,
      compilePdf: body.compilePdf !== false,
    });

    return NextResponse.json(result);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to process LaTeX resume';
    console.error('Error in POST /api/resume:', error);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
