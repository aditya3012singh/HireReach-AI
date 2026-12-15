'use client';

import React from 'react';
import { CheckCircle2, AlertTriangle, TrendingUp, Sparkles } from 'lucide-react';

interface MatchInsightsProps {
  score: number;
  highlights: string[];
  missingSkills?: string[];
  isMockFallback?: boolean;
  fallbackReason?: string;
  embedded?: boolean;
}

export function MatchInsights({
  score,
  highlights,
  missingSkills,
  isMockFallback,
  fallbackReason,
  embedded = false,
}: MatchInsightsProps) {
  const getScoreColor = (val: number) => {
    if (val >= 85) return 'text-emerald-800 bg-emerald-50 border-emerald-200';
    if (val >= 70) return 'text-amber-800 bg-amber-50 border-amber-200';
    return 'text-rose-800 bg-rose-50 border-rose-200';
  };

  const getScoreBarColor = (val: number) => {
    if (val >= 85) return 'bg-emerald-600';
    if (val >= 70) return 'bg-amber-500';
    return 'bg-rose-500';
  };

  return (
    <div
      className={
        embedded
          ? 'space-y-4'
          : 'bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs'
      }
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-zinc-700" />
          <h3 className="font-semibold text-sm text-zinc-900">Relevance & Match Insights</h3>
        </div>
        {isMockFallback && (
          <span
            className="text-[10px] bg-amber-50 text-amber-800 font-medium px-2 py-0.5 rounded-full border border-amber-200 flex items-center gap-1"
            title={fallbackReason || 'Using template fallback'}
          >
            <Sparkles className="w-2.5 h-2.5 text-amber-600" /> Template Fallback
          </span>
        )}
      </div>

      {isMockFallback && fallbackReason && (
        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px]">
          {fallbackReason}
        </div>
      )}

      {/* Match Score Meter */}
      <div className="space-y-1.5">
        <div className="flex justify-between items-center text-xs">
          <span className="text-zinc-500 font-medium">Role Fit Alignment</span>
          <span className={`font-semibold px-2.5 py-0.5 rounded-full border text-xs ${getScoreColor(score)}`}>
            {score}% Match
          </span>
        </div>
        <div className="h-2 w-full bg-zinc-100 rounded-full overflow-hidden border border-zinc-200/70">
          <div
            className={`h-full ${getScoreBarColor(score)} transition-all duration-500 rounded-full`}
            style={{ width: `${Math.min(100, Math.max(5, score))}%` }}
          />
        </div>
      </div>

      {/* Highlights */}
      {highlights && highlights.length > 0 && (
        <div className="space-y-2 pt-1">
          <div className="text-xs font-semibold text-zinc-800">Why this email hooks the reader:</div>
          <ul className="space-y-1.5">
            {highlights.map((h, i) => (
              <li key={i} className="flex items-start gap-2 text-xs text-zinc-700">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                <span className="leading-snug">{h}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Missing Skills / Advice */}
      {missingSkills && missingSkills.length > 0 && (
        <div className="pt-3 border-t border-zinc-200">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 mb-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
            <span>Interview Talking Points / Nuances:</span>
          </div>
          <ul className="space-y-1">
            {missingSkills.map((m, i) => (
              <li key={i} className="text-xs text-zinc-600 leading-snug pl-5 list-disc">
                {m}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
