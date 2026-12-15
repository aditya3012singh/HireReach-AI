'use client';

import React, { useState } from 'react';
import { EmailTone, OutreachMode, ParsedHiringPost } from '@/types';
import {
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  ArrowRight,
  X,
  Phone,
  MessageCircle,
} from 'lucide-react';

interface VerificationPreviewProps {
  initialData: ParsedHiringPost;
  onApply: (verified: ParsedHiringPost, andGenerate: boolean) => void;
  onDismiss: () => void;
}

export function VerificationPreview({
  initialData,
  onApply,
  onDismiss,
}: VerificationPreviewProps) {
  const [draft, setDraft] = useState<ParsedHiringPost>(initialData);

  const updateField = <K extends keyof ParsedHiringPost>(
    key: K,
    val: ParsedHiringPost[K]
  ) => {
    setDraft((prev) => ({ ...prev, [key]: val }));
  };

  return (
    <div className="mb-5 bg-white border-2 border-zinc-900 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-zinc-200">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-zinc-900">
              Verify Extracted Details Before Generating
            </h3>
            {draft.usedFallback ? (
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 text-amber-600" />
                Fallback Parser
              </span>
            ) : (
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                Verified by Gemini AI
              </span>
            )}
          </div>
          {draft.aiError && (
            <p className="text-[11px] text-amber-700">{draft.aiError}</p>
          )}
          {draft.fetchWarning && (
            <p className="text-[11px] text-amber-700">{draft.fetchWarning}</p>
          )}
        </div>

        <button
          type="button"
          onClick={onDismiss}
          className="text-zinc-400 hover:text-zinc-900 p-1 rounded-lg hover:bg-zinc-100 transition"
          title="Dismiss verification"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <div>
          <label className="block text-[11px] font-medium text-zinc-600 mb-1">
            Job Title
          </label>
          <input
            type="text"
            value={draft.jobTitle}
            onChange={(e) => updateField('jobTitle', e.target.value)}
            className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-1.5 text-xs text-zinc-900 focus:bg-white focus:outline-none focus:border-zinc-900"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-zinc-600 mb-1">
            Company Name
          </label>
          <input
            type="text"
            value={draft.companyName}
            onChange={(e) => updateField('companyName', e.target.value)}
            className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-1.5 text-xs text-zinc-900 focus:bg-white focus:outline-none focus:border-zinc-900"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-zinc-600 mb-1">
            Outreach Mode
          </label>
          <select
            value={draft.recommendedMode}
            onChange={(e) => updateField('recommendedMode', e.target.value as OutreachMode)}
            className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-1.5 text-xs text-zinc-900 focus:bg-white focus:outline-none focus:border-zinc-900"
          >
            <option value="recruiter">Recruiter / HR</option>
            <option value="hiring_manager">Hiring Manager / Founder</option>
            <option value="referral">Referral Ask</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-zinc-600 mb-1">
            Recruiter / Contact Name
          </label>
          <input
            type="text"
            placeholder="Not mentioned in post"
            value={draft.recipientName}
            onChange={(e) => updateField('recipientName', e.target.value)}
            className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-1.5 text-xs text-zinc-900 focus:bg-white focus:outline-none focus:border-zinc-900"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-zinc-600 mb-1">
            Contact Email
          </label>
          <input
            type="email"
            placeholder="Not mentioned in post"
            value={draft.recipientEmail}
            onChange={(e) => updateField('recipientEmail', e.target.value)}
            className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-1.5 text-xs text-zinc-900 focus:bg-white focus:outline-none focus:border-zinc-900"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-zinc-600 mb-1">
            Job ID / Req ID
          </label>
          <input
            type="text"
            placeholder="None found"
            value={draft.jobId || ''}
            onChange={(e) => updateField('jobId', e.target.value)}
            className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-1.5 text-xs text-zinc-900 focus:bg-white focus:outline-none focus:border-zinc-900"
          />
        </div>
      </div>

      <div>
        <label className="block text-[11px] font-medium text-zinc-600 mb-1">
          Opening Hook ({(draft.toneUsed || 'concise') as EmailTone} tone)
        </label>
        <input
          type="text"
          value={draft.connectionContext}
          onChange={(e) => updateField('connectionContext', e.target.value)}
          className="w-full bg-zinc-50 border border-zinc-300 rounded-xl px-3 py-1.5 text-xs text-zinc-900 focus:bg-white focus:outline-none focus:border-zinc-900"
        />
      </div>

      {draft.extractedPhones && draft.extractedPhones.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium text-zinc-500">Detected Phone:</span>
          {draft.extractedPhones.map((phone) => {
            const digits = phone.replace(/[^\d]/g, '');
            const waDigits = digits.length === 10 ? `91${digits}` : digits;
            return (
              <div
                key={phone}
                className="inline-flex items-center gap-1.5 bg-zinc-50 border border-zinc-200 rounded-lg px-2.5 py-1 text-xs"
              >
                <span className="font-mono text-zinc-800">{phone}</span>
                <a
                  href={`tel:${phone.replace(/[^\d+]/g, '')}`}
                  className="text-[11px] text-zinc-600 hover:text-zinc-900 flex items-center gap-0.5 pl-1 border-l border-zinc-200"
                >
                  <Phone className="w-3 h-3" /> Call
                </a>
                <a
                  href={`https://wa.me/${waDigits}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] text-emerald-700 hover:text-emerald-900 flex items-center gap-0.5 pl-1 border-l border-zinc-200 font-medium"
                >
                  <MessageCircle className="w-3 h-3" /> WhatsApp
                </a>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-end gap-2 pt-2 border-t border-zinc-200">
        <button
          type="button"
          onClick={() => onApply(draft, false)}
          className="w-full sm:w-auto px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 border border-zinc-200 text-xs font-medium transition"
        >
          Apply to Form Only
        </button>
        <button
          type="button"
          onClick={() => onApply(draft, true)}
          className="w-full sm:w-auto px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Confirm, Tailor Resume & Draft Email</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
