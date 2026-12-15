'use client';

import React, { useState } from 'react';
import { FileCode2, Save, Check, Play, AlertTriangle, Eye } from 'lucide-react';

interface MasterResumeTabProps {
  masterTex: string;
  masterPdfUrl: string | null;
  localCompiler: string | null;
  onSaveMasterTex: (nextTex: string) => Promise<void>;
}

export function MasterResumeTab({
  masterTex,
  masterPdfUrl,
  localCompiler,
  onSaveMasterTex,
}: MasterResumeTabProps) {
  const [draftTex, setDraftTex] = useState<string | null>(null);
  const editorVal = draftTex ?? masterTex;
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [compiling, setCompiling] = useState(false);
  const [compiledUrl, setCompiledUrl] = useState<string | null>(null);
  const [error, setError] = useState('');

  const previewUrl = compiledUrl ?? masterPdfUrl;

  const handleSave = async () => {
    setError('');
    setSaving(true);
    try {
      await onSaveMasterTex(editorVal);
      setSaved(true);
      setTimeout(() => setSaved(false), 1800);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save resume.tex');
    } finally {
      setSaving(false);
    }
  };

  const handleTestCompile = async () => {
    setError('');
    setCompiling(true);
    try {
      const res = await fetch('/api/resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'tailor',
          masterTex: editorVal,
          jobTitle: 'Master',
          companyName: 'Preview',
          jobDescription: '',
          compilePdf: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Compile failed');
      if (data.compileError) setError(data.compileError);
      if (data.pdfUrl) setCompiledUrl(data.pdfUrl);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to compile LaTeX');
    } finally {
      setCompiling(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-7 bg-white border border-zinc-200 rounded-2xl p-5 space-y-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200">
          <div className="flex items-center gap-2.5">
            <FileCode2 className="w-5 h-5 text-zinc-800" />
            <div>
              <h2 className="font-semibold text-sm text-zinc-900">Master resume.tex</h2>
              <p className="text-[11px] text-zinc-500">
                Saved at <code className="text-zinc-800 bg-zinc-100 px-1 rounded">d:\Projects\email-generator\resume.tex</code> •{' '}
                {localCompiler ? `Local compiler: ${localCompiler}` : 'Uses cloud TeX Live compiler when online'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTestCompile}
              disabled={compiling}
              className="px-3 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 border border-zinc-200 text-xs font-medium flex items-center gap-1.5 transition disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5 text-zinc-700" />
              <span>{compiling ? 'Compiling...' : 'Compile PDF'}</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="px-3.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium flex items-center gap-1.5 transition disabled:opacity-50"
            >
              {saved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              <span>{saved ? 'Saved!' : saving ? 'Saving...' : 'Save Master'}</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <span>{error}</span>
          </div>
        )}

        <textarea
          rows={16}
          value={editorVal}
          onChange={(e) => setDraftTex(e.target.value)}
          className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-3.5 text-xs font-mono text-zinc-900 focus:bg-white focus:outline-none focus:border-zinc-900 resize-y leading-relaxed lg:min-h-[540px]"
        />
      </div>

      <div className="lg:col-span-5 bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-2xs min-w-0">
        <div className="flex items-center justify-between pb-2.5 border-b border-zinc-200">
          <h3 className="font-semibold text-sm text-zinc-900 flex items-center gap-2">
            <Eye className="w-4 h-4 text-zinc-700" />
            <span>Current PDF Preview</span>
          </h3>
          {previewUrl && (
            <a
              href={`${previewUrl}&download=1`}
              className="text-xs text-zinc-700 hover:text-zinc-950 underline font-medium"
            >
              Download PDF
            </a>
          )}
        </div>

        {previewUrl ? (
          <div className="rounded-xl overflow-hidden border border-zinc-200 bg-zinc-100 h-[400px] lg:h-[620px]">
            <iframe src={previewUrl} className="w-full h-full" title="Master Resume PDF" />
          </div>
        ) : (
          <div className="p-8 text-center text-xs text-zinc-500">
            No PDF found yet. Click <strong>Compile PDF</strong> to render your LaTeX resume.
          </div>
        )}
      </div>
    </div>
  );
}
