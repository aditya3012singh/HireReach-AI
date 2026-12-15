'use client';

import React, { useState } from 'react';
import { FindEmailResponse } from '@/types';
import { Search, CheckCircle2, AlertCircle, Sparkles, Loader2 } from 'lucide-react';

interface EmailFinderWidgetProps {
  companyName: string;
  recipientName: string;
  hunterApiKey?: string;
  initialResult?: FindEmailResponse | null;
  onSelectEmail: (email: string) => void;
}

export function EmailFinderWidget({
  companyName,
  recipientName,
  hunterApiKey,
  initialResult = null,
  onSelectEmail,
}: EmailFinderWidgetProps) {
  const [companyDomain, setCompanyDomain] = useState('');
  const [loading, setLoading] = useState(false);
  const [manualResult, setManualResult] = useState<FindEmailResponse | null>(null);
  const [error, setError] = useState('');
  const result = manualResult ?? initialResult;

  const handleFind = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/find-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName,
          companyDomain,
          recipientName,
          hunterApiKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Email finder failed');
      setManualResult(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to find email');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-3.5 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="text-xs font-semibold text-zinc-800 flex items-center gap-1.5">
          <Search className="w-3.5 h-3.5 text-zinc-600 shrink-0" />
          <span>Recruiter / Contact Email Finder</span>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <input
            type="text"
            placeholder="Domain (e.g. stripe.com)"
            value={companyDomain}
            onChange={(e) => setCompanyDomain(e.target.value)}
            className="flex-1 min-w-0 sm:w-40 bg-white border border-zinc-300 rounded-lg px-2.5 py-1.5 sm:py-1 text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-900"
          />
          <button
            type="button"
            onClick={handleFind}
            disabled={loading || (!companyName.trim() && !companyDomain.trim())}
            className="px-3 py-1.5 sm:py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium flex items-center gap-1.5 shrink-0 transition disabled:opacity-40"
          >
            {loading ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Sparkles className="w-3 h-3" />
            )}
            <span>Find Emails</span>
          </button>
        </div>
      </div>

      {error && <p className="text-xs text-rose-600">{error}</p>}

      {result && (
        <div className="space-y-2 pt-2 border-t border-zinc-200">
          <div className="flex items-start gap-2 text-[11px] text-zinc-600">
            {result.mxValid ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
            ) : (
              <AlertCircle className="w-3.5 h-3.5 text-amber-600 mt-0.5 shrink-0" />
            )}
            <span>{result.note}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-1">
            {result.candidates.map((c) => (
              <button
                key={c.email}
                type="button"
                onClick={() => onSelectEmail(c.email)}
                className="text-left p-2.5 rounded-lg bg-white hover:bg-zinc-100/80 border border-zinc-200 hover:border-zinc-400 transition group"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-mono text-zinc-900 font-medium truncate">
                    {c.email}
                  </span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded font-medium shrink-0 ${
                      c.confidence === 'high'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : c.confidence === 'medium'
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-zinc-100 text-zinc-600 border border-zinc-200'
                    }`}
                  >
                    {c.confidence}
                  </span>
                </div>
                <div className="text-[10px] text-zinc-500 truncate mt-0.5">{c.label}</div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
