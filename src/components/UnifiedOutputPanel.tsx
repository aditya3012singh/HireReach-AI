'use client';

import React, { useState } from 'react';
import {
  GenerateEmailResponse,
  OutreachMode,
  TailorLatexResponse,
} from '@/types';
import { EmailOutputCard } from './EmailOutputCard';
import { LatexTailorPanel } from './LatexTailorPanel';
import { MatchInsights } from './MatchInsights';
import { Mail, FileCode2, TrendingUp, Sparkles } from 'lucide-react';

type OutputTab = 'email' | 'resume' | 'insights';

interface UnifiedOutputPanelProps {
  emailResult: GenerateEmailResponse | null;
  generationId: number;
  tailorResult: TailorLatexResponse | null;
  isTailoring: boolean;
  onTailor: () => void;
  masterPdfUrl: string | null;
  masterPdfName: string | null;
  recipientEmail: string;
  recipientName: string;
  companyName: string;
  jobTitle: string;
  jobDescription?: string;
  mode: OutreachMode;
  replyToMessageId?: string;
  followUpOfId?: string;
  extractedPhones?: string[];
  gmailUser: string;
  gmailAppPassword: string;
  onEmailSent: () => void;
  onLoadSample: () => void;
}

export function UnifiedOutputPanel({
  emailResult,
  generationId,
  tailorResult,
  isTailoring,
  onTailor,
  masterPdfUrl,
  masterPdfName,
  recipientEmail,
  recipientName,
  companyName,
  jobTitle,
  jobDescription,
  mode,
  replyToMessageId,
  followUpOfId,
  extractedPhones = [],
  gmailUser,
  gmailAppPassword,
  onEmailSent,
  onLoadSample,
}: UnifiedOutputPanelProps) {
  const [activeOutputTab, setActiveOutputTab] = useState<OutputTab>('email');

  if (!emailResult && !tailorResult) {
    return (
      <div className="bg-white border border-zinc-200 rounded-2xl p-8 sm:p-10 text-center space-y-4 shadow-2xs">
        <div className="h-11 w-11 rounded-xl bg-zinc-100 border border-zinc-200 text-zinc-800 flex items-center justify-center mx-auto">
          <Sparkles className="w-5 h-5" />
        </div>
        <div className="space-y-1.5">
          <h3 className="font-semibold text-base text-zinc-900">
            Your Tailored Email & PDF Will Appear Here
          </h3>
          <p className="text-xs sm:text-sm text-zinc-500 max-w-sm mx-auto leading-relaxed">
            Fill in the role & job description on the left, then click{' '}
            <strong className="text-zinc-800">Tailor & Draft Email</strong>.
          </p>
        </div>
        <div className="pt-1">
          <button
            type="button"
            onClick={onLoadSample}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 border border-zinc-200 text-xs font-medium transition"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>Load Stripe Sample</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-zinc-200 rounded-2xl shadow-xs overflow-hidden min-w-0">
      {/* Unified Output Tab Header */}
      <div className="px-3 sm:px-5 py-2.5 sm:py-3 bg-zinc-50 border-b border-zinc-200 flex items-center gap-1 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveOutputTab('email')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition ${
            activeOutputTab === 'email'
              ? 'bg-zinc-900 text-white shadow-2xs'
              : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/60'
          }`}
        >
          <Mail className="w-3.5 h-3.5" />
          <span>Email Draft</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveOutputTab('resume')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition ${
            activeOutputTab === 'resume'
              ? 'bg-zinc-900 text-white shadow-2xs'
              : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/60'
          }`}
        >
          <FileCode2 className="w-3.5 h-3.5" />
          <span>Tailored PDF</span>
          {tailorResult?.pdfUrl && (
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                activeOutputTab === 'resume' ? 'bg-emerald-400' : 'bg-emerald-600'
              }`}
            />
          )}
        </button>

        {emailResult && (
          <button
            type="button"
            onClick={() => setActiveOutputTab('insights')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition ${
              activeOutputTab === 'insights'
                ? 'bg-zinc-900 text-white shadow-2xs'
                : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/60'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Insights</span>
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-full font-semibold ${
                activeOutputTab === 'insights'
                  ? 'bg-white/20 text-white'
                  : 'bg-zinc-200 text-zinc-700'
              }`}
            >
              {emailResult.matchScore}%
            </span>
          </button>
        )}
      </div>

      {/* Unified Body */}
      <div className="p-4 sm:p-6 min-w-0">
        {activeOutputTab === 'email' && (
          emailResult ? (
            <EmailOutputCard
              key={generationId}
              emailData={emailResult}
              recipientEmail={recipientEmail}
              recipientName={recipientName}
              companyName={companyName}
              jobTitle={jobTitle}
              jobDescription={jobDescription}
              mode={mode}
              replyToMessageId={replyToMessageId}
              followUpOfId={followUpOfId}
              extractedPhones={extractedPhones}
              tailoredPdfName={tailorResult?.pdfFileName}
              tailoredPdfBase64={tailorResult?.pdfBase64}
              masterPdfName={masterPdfName}
              gmailUser={gmailUser}
              gmailAppPassword={gmailAppPassword}
              onEmailSent={onEmailSent}
              embedded
            />
          ) : (
            <div className="py-8 text-center text-xs text-zinc-500">
              Tailored resume is ready under the <strong>Tailored PDF</strong> tab. Click{' '}
              <strong>Tailor & Draft Email</strong> to generate the outreach email too.
            </div>
          )
        )}

        {activeOutputTab === 'resume' && (
          <LatexTailorPanel
            tailorResult={tailorResult}
            isTailoring={isTailoring}
            onTailor={onTailor}
            masterPdfUrl={masterPdfUrl}
            embedded
          />
        )}

        {activeOutputTab === 'insights' && emailResult && (
          <MatchInsights
            score={emailResult.matchScore}
            highlights={emailResult.matchHighlights}
            missingSkills={emailResult.missingSkills}
            isMockFallback={emailResult.isMockFallback}
            fallbackReason={emailResult.fallbackReason}
            embedded
          />
        )}
      </div>
    </div>
  );
}
