import { execFile } from 'child_process';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import { GoogleGenAI } from '@google/genai';
import { PDFParse } from 'pdf-parse';
import { TailorLatexRequest, TailorLatexResponse } from '@/types';
import {
  GENERATED_RESUMES_DIR,
  ensureDir,
  fileExists,
  readMasterTex,
  sanitizeFileName,
} from './storage';

const execFileAsync = promisify(execFile);

/**
 * Extracts readable plain text and header details from a LaTeX resume.
 */
export function extractProfileFromLatex(tex: string): {
  name: string;
  email: string;
  plainText: string;
} {
  const nameMatch = tex.match(/\\Huge\s*\\textbf\{([^}]+)\}/);
  const emailMatch = tex.match(/mailto:([^\s}]+)/);

  const plainText = tex
    .replace(/%.*$/gm, '')
    .replace(/\\documentclass[\s\S]*?\\begin\{document\}/, '')
    .replace(/\\end\{document\}/, '')
    .replace(/\\href\{[^}]+\}\{([^}]+)\}/g, '$1')
    .replace(/\\(?:textbf|textit|texttt|section)\{([^}]+)\}/g, '$1')
    .replace(/\\(?:begin|end)\{[^}]+\}(?:\[[^\]]*\])?(?:\{[^}]*\})*/g, '')
    .replace(/\\item\b/g, '\n- ')
    .replace(/\\[a-zA-Z]+\*?(?:\[[^\]]*\])?/g, ' ')
    .replace(/[{}|]/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return {
    name: nameMatch?.[1]?.trim() || 'Aditya Singh',
    email: emailMatch?.[1]?.trim() || 'aditya3012singh@gmail.com',
    plainText,
  };
}

/**
 * Checks if pdflatex or tectonic is available on the host machine.
 */
export async function detectLocalCompiler(): Promise<'pdflatex' | 'tectonic' | null> {
  for (const bin of ['pdflatex', 'tectonic'] as const) {
    try {
      await execFileAsync(bin, ['--version'], { timeout: 4000 });
      return bin;
    } catch {
      // Try next compiler
    }
  }
  return null;
}

function isValidLatexDocument(tex: string): boolean {
  return (
    tex.includes('\\documentclass') &&
    tex.includes('\\begin{document}') &&
    tex.includes('\\end{document}')
  );
}

/**
 * Tailors the master LaTeX resume to a specific JD without breaking layout or fabricating facts.
 */
export async function tailorLatexResume(req: TailorLatexRequest): Promise<TailorLatexResponse> {
  const masterTex = req.masterTex?.trim() || (await readMasterTex());
  if (!masterTex) {
    throw new Error('Master resume.tex was not found.');
  }

  const apiKey = req.apiKey?.trim() || process.env.GEMINI_API_KEY?.trim();
  let tailoredTex = masterTex;
  let changesSummary: string[] = [];
  let matchedKeywords: string[] = [];
  let usedFallback = false;

  if (apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const systemInstruction = `You are a precision LaTeX resume editor for software engineers.
Your task is to tailor an existing 1-page LaTeX resume (.tex) to better match a target Job Description.

STRICT RULES:
1. PRESERVE STRUCTURE & PREAMBLE: Keep the preamble (everything before \\begin{document}), the header, section headings, and \\end{document} completely intact.
2. ONE-PAGE CONSTRAINT: Keep bullet count and overall character lengths very close to the original so the compiled PDF stays on 1 page.
3. ZERO FABRICATION: NEVER invent new companies, job titles, dates, metrics, or skills that the candidate does not already have in the master resume. Only rephrase existing bullets, adjust \\textbf{...} emphasis, or reorder items inside Technical Skills / Projects to highlight JD-relevant experience first.
4. VALID LATEX SYNTAX: Properly escape special characters inside text (& as \\&, % as \\%, # as \\#, _ as \\_ when not inside URLs/commands) and ensure all braces {} match.
5. OUTPUT FORMAT: Return valid JSON only.`;

      const userPrompt = `TARGET ROLE: ${req.jobTitle || 'Software Engineer'}
TARGET COMPANY: ${req.companyName || 'Target Company'}

JOB DESCRIPTION:
"""
${req.jobDescription || 'General full-stack / backend software engineering role.'}
"""

MASTER RESUME.TEX:
"""
${masterTex}
"""

Return valid JSON with this exact schema:
{
  "tailoredTex": "The complete, ready-to-compile LaTeX source code",
  "changesSummary": [
    "Short description of edit 1 (e.g., Prioritized PostgreSQL/Redis latency bullet and JD keywords)",
    "Short description of edit 2"
  ],
  "matchedKeywords": ["keyword1", "keyword2", "keyword3"]
}`;

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: userPrompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          temperature: 0.3,
        },
      });

      const raw = response.text?.trim() || '';
      const cleanJson = raw.replace(/```json/g, '').replace(/```/g, '').trim();
      const parsed = JSON.parse(cleanJson) as {
        tailoredTex?: string;
        changesSummary?: string[];
        matchedKeywords?: string[];
      };

      if (parsed.tailoredTex && isValidLatexDocument(parsed.tailoredTex)) {
        tailoredTex = parsed.tailoredTex;
        changesSummary = parsed.changesSummary || ['Tailored bullet emphasis and skills to match JD'];
        matchedKeywords = parsed.matchedKeywords || [];
      } else {
        usedFallback = true;
      }
    } catch (err) {
      console.error('Gemini LaTeX tailoring error, falling back:', err);
      usedFallback = true;
    }
  } else {
    usedFallback = true;
  }

  if (usedFallback) {
    const fallback = localHeuristicLatexTailor(masterTex, req.jobDescription, req.jobTitle);
    tailoredTex = fallback.tailoredTex;
    changesSummary = fallback.changesSummary;
    matchedKeywords = fallback.matchedKeywords;
  }

  if (req.compilePdf === false) {
    return {
      tailoredTex,
      changesSummary,
      matchedKeywords,
      usedFallback,
      compilerUsed: 'none',
    };
  }

  const compileResult = await compileLatexToPdf(tailoredTex, req.companyName, req.jobTitle);
  return {
    tailoredTex,
    changesSummary,
    matchedKeywords,
    usedFallback,
    ...compileResult,
  };
}

/**
 * Deterministic fallback when no Gemini API key is active:
 * detects JD technologies present in the resume and ensures they are bolded/highlighted in Technical Skills.
 */
function localHeuristicLatexTailor(
  masterTex: string,
  jobDescription: string,
  jobTitle: string
): { tailoredTex: string; changesSummary: string[]; matchedKeywords: string[] } {
  const knownTech = [
    'TypeScript',
    'JavaScript',
    'React.js',
    'React',
    'Next.js',
    'Node.js',
    'Express.js',
    'PostgreSQL',
    'Redis',
    'Prisma',
    'Kafka',
    'RabbitMQ',
    'BullMQ',
    'Docker',
    'AWS',
    'gRPC',
    'Microservices',
    'REST APIs',
    'GitHub Actions',
    'Tailwind CSS',
    'Redux Toolkit',
    'React Query',
    'Socket.IO',
  ];

  const jdLower = `${jobTitle} ${jobDescription}`.toLowerCase();
  const matchedKeywords = knownTech.filter((tech) =>
    jdLower.includes(tech.toLowerCase().replace('.js', ''))
  );

  // Clean out duplicate React/React.js
  const uniqueMatches = Array.from(new Set(matchedKeywords)).slice(0, 10);

  let updatedTex = masterTex;
  if (uniqueMatches.length > 0) {
    // Bold matched terms inside the Technical Skills tabularx block only
    const skillsStart = updatedTex.indexOf('\\section{Technical Skills}');
    const eduStart = updatedTex.indexOf('\\section{Education}');
    if (skillsStart !== -1 && eduStart !== -1 && eduStart > skillsStart) {
      const before = updatedTex.slice(0, skillsStart);
      let skillsSection = updatedTex.slice(skillsStart, eduStart);
      const after = updatedTex.slice(eduStart);

      for (const kw of uniqueMatches) {
        const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(`(?<!\\\\textbf\\{)\\b(${escaped})\\b`, 'g');
        skillsSection = skillsSection.replace(regex, '\\textbf{$1}');
      }
      updatedTex = before + skillsSection + after;
    }
  }

  const changesSummary =
    uniqueMatches.length > 0
      ? [
          `Highlighted ${uniqueMatches.length} JD-matched technologies inside Technical Skills (${uniqueMatches.slice(0, 5).join(', ')}).`,
          'Preserved exact 1-page LaTeX structure (add a Gemini API key for full bullet-point rephrasing).',
        ]
      : [
          'Kept master 1-page LaTeX layout ready for compilation (add a Gemini API key to dynamically rephrase bullets per JD).',
        ];

  return {
    tailoredTex: updatedTex,
    changesSummary,
    matchedKeywords: uniqueMatches,
  };
}

/**
 * Compiles LaTeX source into a PDF saved under generated-resumes/.
 * Tries local pdflatex -> local tectonic -> online TeX Live (latex.ytotech.com).
 */
async function countPdfPages(pdfBuf: Buffer): Promise<number | undefined> {
  try {
    const parser = new PDFParse({ data: pdfBuf });
    const parsed = await parser.getText();
    return typeof parsed.total === 'number' ? parsed.total : undefined;
  } catch {
    return undefined;
  }
}

export async function compileLatexToPdf(
  tex: string,
  companyName?: string,
  jobTitle?: string
): Promise<{
  pdfFileName?: string;
  pdfUrl?: string;
  pdfBase64?: string;
  pageCount?: number;
  compilerUsed: 'pdflatex' | 'tectonic' | 'remote-texlive' | 'none';
  compileError?: string;
}> {
  await ensureDir(GENERATED_RESUMES_DIR);

  const slug = sanitizeFileName(
    [companyName || 'Tailored', jobTitle || 'Resume'].join('_')
  ).slice(0, 48);
  const pdfFileName = `Aditya_Singh_${slug}_${Date.now()}.pdf`;
  const targetPdfPath = path.join(GENERATED_RESUMES_DIR, pdfFileName);

  const localCompiler = await detectLocalCompiler();

  if (localCompiler) {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hirereach-tex-'));
    const texPath = path.join(tmpDir, 'resume.tex');
    const outPdfPath = path.join(tmpDir, 'resume.pdf');

    try {
      await fs.writeFile(texPath, tex, 'utf-8');
      if (localCompiler === 'pdflatex') {
        await execFileAsync(
          'pdflatex',
          ['-interaction=nonstopmode', '-halt-on-error', '-output-directory', tmpDir, texPath],
          { timeout: 30000 }
        );
      } else {
        await execFileAsync('tectonic', ['--outdir', tmpDir, texPath], { timeout: 30000 });
      }

      if (await fileExists(outPdfPath)) {
        const pdfBuf = await fs.readFile(outPdfPath);
        await fs.writeFile(targetPdfPath, pdfBuf);
        const pageCount = await countPdfPages(pdfBuf);
        return {
          pdfFileName,
          pdfUrl: `/api/resume-pdf?file=${encodeURIComponent(pdfFileName)}`,
          pdfBase64: pdfBuf.toString('base64'),
          pageCount,
          compilerUsed: localCompiler,
        };
      }
    } catch (err) {
      console.error(`Local ${localCompiler} compile error:`, err);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  }

  // Fallback to online TeX Live compilation (ytotech) when no local compiler is installed
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 35000);

    const res = await fetch('https://latex.ytotech.com/builds/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        compiler: 'pdflatex',
        resources: [{ main: true, content: tex }],
      }),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/pdf')) {
      const arrayBuf = await res.arrayBuffer();
      const pdfBuf = Buffer.from(arrayBuf);
      await fs.writeFile(targetPdfPath, pdfBuf);
      const pageCount = await countPdfPages(pdfBuf);
      return {
        pdfFileName,
        pdfUrl: `/api/resume-pdf?file=${encodeURIComponent(pdfFileName)}`,
        pdfBase64: pdfBuf.toString('base64'),
        pageCount,
        compilerUsed: 'remote-texlive',
      };
    } else {
      const errBody = await res.text().catch(() => '');
      return {
        compilerUsed: 'none',
        compileError:
          `LaTeX cloud compiler returned ${res.status}. ${errBody.slice(0, 180)}`.trim(),
      };
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unknown compile error';
    return {
      compilerUsed: 'none',
      compileError: `No local LaTeX compiler (pdflatex/tectonic) found and remote compile failed (${msg}). You can still download the tailored .tex or attach ADITYA_SINGH_RESUME.pdf.`,
    };
  }
}
