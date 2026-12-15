'use client';

import React, { useState } from 'react';
import { TailorLatexResponse } from '@/types';
import {
  FileCode2,
  Download,
  CheckCircle2,
  Eye,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Sparkles,
} from 'lucide-react';

interface LatexTailorPanelProps {
  tailorResult: TailorLatexResponse | null;
  isTailoring: boolean;
  onTailor: () => void;
  masterPdfUrl: string | null;
  embedded?: boolean;
}

export function LatexTailorPanel({
  tailorResult,
  isTailoring,
  onTailor,
  masterPdfUrl,
  embedded = false,
}: LatexTailorPanelProps) {
  const [showTex, setShowTex] = useState(false);
  const [showPdfPreview, setShowPdfPreview] = useState(false);

  const handleDownloadTex = () => {
    if (!tailorResult?.tailoredTex) return;
    const blob = new Blob([tailorResult.tailoredTex], { type: 'application/x-tex' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Aditya_Singh_Tailored_Resume.tex';
    a.click();
    URL.revokeObjectURL(url);
  };

  const activePdfUrl = tailorResult?.pdfUrl || masterPdfUrl;

  return (
    <div
      className={
        embedded
          ? 'space-y-4'
          : 'bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-zinc-100 border border-zinc-200 flex items-center justify-center text-zinc-800">
            <FileCode2 className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-semibold text-sm text-zinc-900">
              Tailored LaTeX Resume (.tex → .pdf)
            </h3>
            <p className="text-[11px] text-zinc-500">
              Adapts <code className="text-zinc-800 bg-zinc-100 px-1 rounded">resume.tex</code> keywords & bullets to this JD
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onTailor}
          disabled={isTailoring}
          className="px-3 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 border border-zinc-200 text-zinc-900 text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-50"
        >
          {isTailoring ? (
            <>
              <div className="w-3.5 h-3.5 border-2 border-zinc-400 border-t-zinc-900 rounded-full animate-spin" />
              <span>Tailoring & Compiling...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              <span>{tailorResult ? 'Re-Tailor Resume' : 'Tailor Resume Only'}</span>
            </>
          )}
        </button>
      </div>

      {tailorResult && (
        <div className="space-y-3 pt-3 border-t border-zinc-200">
          {/* Page Count & AI Status */}
          <div className="flex flex-wrap items-center gap-2">
            {typeof tailorResult.pageCount === 'number' && (
              <span
                className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${
                  tailorResult.pageCount <= 1
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {tailorResult.pageCount <= 1
                  ? '1 page ✓'
                  : `${tailorResult.pageCount} pages — exceeds 1-page limit`}
              </span>
            )}
            {tailorResult.usedFallback && (
              <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-zinc-100 text-zinc-600 border border-zinc-200">
                Keyword highlight mode (no Gemini AI)
              </span>
            )}
          </div>

          {/* Matched Keywords */}
          {tailorResult.matchedKeywords.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-zinc-500 font-medium">JD Keywords Highlighted:</span>
              {tailorResult.matchedKeywords.map((kw, i) => (
                <span
                  key={i}
                  className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-800 border border-zinc-200"
                >
                  {kw}
                </span>
              ))}
            </div>
          )}

          {/* Changes Summary */}
          <ul className="space-y-1.5">
            {tailorResult.changesSummary.map((c, idx) => (
              <li key={idx} className="flex items-start gap-2 text-xs text-zinc-700">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                <span>{c}</span>
              </li>
            ))}
          </ul>

          {/* Compile Status / Error */}
          {tailorResult.compileError && (
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>{tailorResult.compileError}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {activePdfUrl && (
              <>
                <button
                  type="button"
                  onClick={() => setShowPdfPreview(!showPdfPreview)}
                  className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium flex items-center gap-1.5 transition"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>
                    {showPdfPreview
                      ? 'Hide PDF Preview'
                      : tailorResult.pdfUrl
                        ? 'Preview Tailored PDF'
                        : 'Preview Master PDF'}
                  </span>
                </button>
                <a
                  href={`${activePdfUrl}&download=1`}
                  className="px-3 py-1.5 rounded-lg bg-white hover:bg-zinc-50 text-zinc-800 border border-zinc-300 text-xs font-medium flex items-center gap-1.5 transition"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{tailorResult.pdfUrl ? 'Download Tailored PDF' : 'Download Master PDF'}</span>
                </a>
              </>
            )}

            <button
              type="button"
              onClick={handleDownloadTex}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-zinc-50 text-zinc-800 border border-zinc-300 text-xs font-medium flex items-center gap-1.5 transition"
            >
              <Download className="w-3.5 h-3.5 text-zinc-600" />
              <span>Download .tex</span>
            </button>

            <button
              type="button"
              onClick={() => setShowTex(!showTex)}
              className="px-3 py-1.5 rounded-lg bg-zinc-50 hover:bg-zinc-100 text-zinc-600 hover:text-zinc-900 border border-zinc-200 text-xs flex items-center gap-1 transition"
            >
              <span>{showTex ? 'Hide LaTeX' : 'View LaTeX'}</span>
              {showTex ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          {showPdfPreview && activePdfUrl && (
            <div className="rounded-xl overflow-hidden border border-zinc-200 bg-zinc-100 h-[340px] sm:h-[420px]">
              <iframe src={activePdfUrl} className="w-full h-full" title="Tailored Resume PDF" />
            </div>
          )}

          {showTex && (
            <textarea
              readOnly
              rows={10}
              value={tailorResult.tailoredTex}
              className="w-full bg-zinc-50 border border-zinc-200 rounded-xl p-3 text-[11px] font-mono text-zinc-800 focus:outline-none"
            />
          )}
        </div>
      )}
    </div>
  );
}
