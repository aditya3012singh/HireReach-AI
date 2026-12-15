import { NextResponse } from 'next/server';
import { isAuthRequired } from '@/lib/auth';
import {
  MASTER_PDF_PATH,
  MASTER_TEX_PATH,
  fileExists,
  getStorageBackendName,
} from '@/lib/storage';

export async function GET() {
  const [hasMasterTex, hasMasterPdf] = await Promise.all([
    fileExists(MASTER_TEX_PATH),
    fileExists(MASTER_PDF_PATH),
  ]);

  return NextResponse.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    authRequired: isAuthRequired(),
    storageBackend: getStorageBackendName(),
    features: {
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      gmailConfigured: Boolean(
        process.env.GMAIL_USER?.trim() && process.env.GMAIL_APP_PASSWORD?.trim()
      ),
      hunterConfigured: Boolean(process.env.HUNTER_API_KEY?.trim()),
      upstashConfigured: getStorageBackendName() === 'upstash-redis',
      hasMasterTex,
      hasMasterPdf,
    },
  });
}
