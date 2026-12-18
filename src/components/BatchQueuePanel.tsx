'use client';

import React, { useEffect, useState } from 'react';
import {
  ApplicationLog,
  BatchPostItem,
  EmailTone,
  GenerateEmailResponse,
  ParsedHiringPost,
  TailorLatexResponse,
} from '@/types';
import {
  CheckCircle2,
  Loader2,
  Send,
  ShieldAlert,
  Sparkles,
  X,
  Paperclip,
  AlertTriangle,
} from 'lucide-react';

interface BatchEntry {
  key: string;
  source: BatchPostItem;
  status: 'preparing' | 'ready' | 'sending' | 'sent' | 'error';
  selected: boolean;
  error?: string;
  parsed?: ParsedHiringPost;
  email?: GenerateEmailResponse;
  tailor?: TailorLatexResponse;
  toEmail: string;
  subject: string;
  body: string;
  cooldownMatch: ApplicationLog | null;
}

interface BatchQueuePanelProps {
  items: BatchPostItem[];
  masterTex: string;
  masterPdfName: string | null;
  resumeText: string;
  senderName: string;
  senderEmail: string;
  tone: EmailTone;
  apiKey: string;
  gmailUser: string;
  gmailAppPassword: string;
  findCooldownMatch: (email?: string, company?: string) => ApplicationLog | null;
  onEmailsSent: () => void;
  onClose: () => void;
}

export function BatchQueuePanel({
  items,
  masterTex,
  masterPdfName,
  resumeText,
  senderName,
  senderEmail,
  tone,
  apiKey,
  gmailUser,
  gmailAppPassword,
  findCooldownMatch,
  onEmailsSent,
  onClose,
}: BatchQueuePanelProps) {
  const [entries, setEntries] = useState<BatchEntry[]>(() =>
    items.map((item, idx) => ({
      key: item.id || `batch_${idx}`,
      source: item,
      status: 'preparing',
      selected: true,
      toEmail: item.email || '',
      subject: '',
      body: '',
      cooldownMatch: findCooldownMatch(item.email, ''),
    }))
  );
  const [isSendingAll, setIsSendingAll] = useState(false);
  const [sendProgress, setSendProgress] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function prepareAll() {
      for (let i = 0; i < items.length; i++) {
        if (cancelled) return;
        const item = items[i];
        const key = item.id || `batch_${i}`;

        try {
          const parseRes = await fetch('/api/parse-post', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              postText: item.text,
              authorName: item.authorName || '',
              tone,
              apiKey,
            }),
          });
          if (!parseRes.ok) throw new Error('Failed to parse hiring post');
          const parsed = (await parseRes.json()) as ParsedHiringPost;
          if (cancelled) return;

          const toEmail = parsed.recipientEmail || item.email || '';
          const cooldown = findCooldownMatch(toEmail, parsed.companyName);

          const genPromise = fetch('/api/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mode: parsed.recommendedMode,
              tone,
              companyName: parsed.companyName,
              jobTitle: parsed.jobTitle,
              recipientName: parsed.recipientName,
              recipientEmail: toEmail,
              recipientRoleType: parsed.recipientRoleType,
              isInternPivot: parsed.isInternPivot,
              originalPostedRole: parsed.isInternPivot ? parsed.jobTitle : undefined,
              connectionContext: parsed.connectionContext,
              jobDescription: parsed.jobDescription,
              resumeText,
              senderName,
              senderEmail,
              apiKey,
            }),
          }).then(async (r) => {
            const d = await r.json();
            if (!r.ok) throw new Error(d.error || 'Email generation failed');
            return d as GenerateEmailResponse;
          });

          const tailorPromise = masterTex
            ? fetch('/api/resume', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  masterTex,
                  jobTitle: parsed.isInternPivot ? `SDE Intern (${parsed.jobTitle})` : parsed.jobTitle,
                  companyName: parsed.companyName,
                  jobDescription: parsed.jobDescription,
                  apiKey,
                  compilePdf: true,
                }),
              })
                .then((r) => (r.ok ? (r.json() as Promise<TailorLatexResponse>) : undefined))
                .catch(() => undefined)
            : Promise.resolve(undefined);

          const [email, tailor] = await Promise.all([genPromise, tailorPromise]);
          if (cancelled) return;

          setEntries((prev) =>
            prev.map((entry) =>
              entry.key === key
                ? {
                    ...entry,
                    status: 'ready',
                    parsed,
                    email,
                    tailor,
                    toEmail,
                    subject: email.subject,
                    body: email.body,
                    cooldownMatch: cooldown,
                    selected: Boolean(toEmail) && !cooldown && parsed.internFitCategory !== 'spam_warning',
                  }
                : entry
            )
          );
        } catch (err: unknown) {
          if (cancelled) return;
          setEntries((prev) =>
            prev.map((entry) =>
              entry.key === key
                ? {
                    ...entry,
                    status: 'error',
                    selected: false,
                    error: err instanceof Error ? err.message : 'Preparation failed',
                  }
                : entry
            )
          );
        }
      }
    }

    prepareAll();
    return () => {
      cancelled = true;
    };
    // Only initialize preparation once for the imported batch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateEntry = (key: string, patch: Partial<BatchEntry>) => {
    setEntries((prev) => prev.map((e) => (e.key === key ? { ...e, ...patch } : e)));
  };

  const sendOneEntry = async (entry: BatchEntry): Promise<boolean> => {
    if (!entry.toEmail.trim()) {
      updateEntry(entry.key, { status: 'error', error: 'Missing recipient email' });
      return false;
    }

    updateEntry(entry.key, { status: 'sending', error: undefined });
    try {
      const attachName = entry.tailor?.pdfFileName || masterPdfName || undefined;
      const res = await fetch('/api/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: entry.toEmail.trim(),
          subject: entry.subject,
          body: entry.body,
          attachmentFileName: attachName,
          attachmentBase64:
            attachName && attachName === entry.tailor?.pdfFileName
              ? entry.tailor?.pdfBase64
              : undefined,
          gmailUser,
          gmailAppPassword,
          companyName: entry.parsed?.companyName || '',
          jobTitle: entry.parsed?.jobTitle || 'SDE Intern',
          jobDescription: entry.parsed?.jobDescription || entry.source.text,
          recipientName: entry.parsed?.recipientName || '',
          mode: entry.parsed?.recommendedMode || 'recruiter',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send email');

      updateEntry(entry.key, { status: 'sent', selected: false });
      onEmailsSent();
      return true;
    } catch (err: unknown) {
      updateEntry(entry.key, {
        status: 'error',
        error: err instanceof Error ? err.message : 'Send failed',
      });
      return false;
    }
  };

  const handleSendApproved = async () => {
    const approved = entries.filter(
      (e) => e.selected && e.status === 'ready' && e.toEmail.trim()
    );
    if (approved.length === 0) return;

    setIsSendingAll(true);
    for (let i = 0; i < approved.length; i++) {
      setSendProgress(`Sending ${i + 1} of ${approved.length} (${approved[i].toEmail})…`);
      await sendOneEntry(approved[i]);
      if (i < approved.length - 1) {
        setSendProgress(`Waiting 12s before next send to protect Gmail reputation…`);
        await new Promise((r) => setTimeout(r, 12000));
      }
    }
    setSendProgress('');
    setIsSendingAll(false);
  };

  const readyCount = entries.filter((e) => e.status === 'ready').length;
  const preparingCount = entries.filter((e) => e.status === 'preparing').length;
  const approvedCount = entries.filter((e) => e.selected && e.status === 'ready').length;

  return (
    <div className="mb-6 bg-white border-2 border-zinc-900 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-200">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm sm:text-base font-bold text-zinc-900">
              Autopilot Batch Review Queue ({readyCount}/{entries.length} ready)
            </h2>
            {preparingCount > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-700 border border-zinc-200">
                <Loader2 className="w-3 h-3 animate-spin" /> Tailoring &amp; drafting…
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-500 mt-0.5">
            Review extracted fields, match %, and SDE Intern / Intern-Pivot drafts before spaced Gmail delivery.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isSendingAll || approvedCount === 0}
            onClick={handleSendApproved}
            className="px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-50"
          >
            {isSendingAll ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>Send Approved ({approvedCount})</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 transition"
            title="Close batch queue"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {sendProgress && (
        <div className="p-2.5 rounded-xl bg-zinc-100 border border-zinc-200 text-xs text-zinc-800 flex items-center gap-2">
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          <span>{sendProgress}</span>
        </div>
      )}

      <div className="space-y-3">
        {entries.map((entry) => (
          <div
            key={entry.key}
            className={`border rounded-xl p-3.5 space-y-2.5 ${
              entry.status === 'sent'
                ? 'bg-emerald-50/40 border-emerald-200'
                : 'bg-zinc-50/60 border-zinc-200'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-zinc-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={entry.selected}
                  disabled={entry.status !== 'ready' || isSendingAll}
                  onChange={(e) => updateEntry(entry.key, { selected: e.target.checked })}
                  className="w-4 h-4 rounded accent-zinc-900"
                />
                <span>
                  {entry.parsed
                    ? `${entry.parsed.jobTitle} — ${entry.parsed.companyName || 'Company'}`
                    : entry.source.authorName || 'Preparing post…'}
                </span>
              </label>

              <div className="flex flex-wrap items-center gap-1.5">
                {entry.parsed?.isInternPivot && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200">
                    Intern-Pivot
                  </span>
                )}
                {entry.email && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-800 border border-zinc-200">
                    {entry.email.matchScore}% match
                  </span>
                )}
                {entry.tailor?.pdfFileName && (
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                    <Paperclip className="w-2.5 h-2.5" />
                    {entry.tailor.pageCount ? `${entry.tailor.pageCount}p PDF` : 'Tailored PDF'}
                  </span>
                )}
                {entry.status === 'preparing' && (
                  <span className="text-[11px] text-zinc-500 inline-flex items-center gap-1">
                    <Loader2 className="w-3 h-3 animate-spin" /> Drafting…
                  </span>
                )}
                {entry.status === 'sent' && (
                  <span className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Sent
                  </span>
                )}
              </div>
            </div>

            {entry.cooldownMatch && (
              <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0 text-rose-600" />
                <span>
                  Cooldown: Emailed{' '}
                  <strong>{entry.cooldownMatch.recipientEmail || entry.cooldownMatch.companyName}</strong> on{' '}
                  {new Date(entry.cooldownMatch.createdAt).toLocaleDateString()} (unchecked by default).
                </span>
              </div>
            )}

            {entry.error && (
              <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                <span>{entry.error}</span>
              </div>
            )}

            {(entry.status === 'ready' || entry.status === 'sending') && (
              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="email"
                    value={entry.toEmail}
                    placeholder="Recipient email"
                    onChange={(e) => updateEntry(entry.key, { toEmail: e.target.value })}
                    className="bg-white border border-zinc-300 rounded-lg px-2.5 py-1.5 text-xs text-zinc-900 focus:outline-none focus:border-zinc-900"
                  />
                  <input
                    type="text"
                    value={entry.subject}
                    placeholder="Subject line"
                    onChange={(e) => updateEntry(entry.key, { subject: e.target.value })}
                    className="bg-white border border-zinc-300 rounded-lg px-2.5 py-1.5 text-xs text-zinc-900 font-medium focus:outline-none focus:border-zinc-900"
                  />
                </div>
                <textarea
                  rows={4}
                  value={entry.body}
                  onChange={(e) => updateEntry(entry.key, { body: e.target.value })}
                  className="w-full bg-white border border-zinc-300 rounded-lg p-2.5 text-xs text-zinc-800 focus:outline-none focus:border-zinc-900 resize-y"
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-zinc-500 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-zinc-400" />
                    {entry.parsed?.internFitReason || 'Verified'}
                  </span>
                  <button
                    type="button"
                    disabled={isSendingAll || entry.status === 'sending'}
                    onClick={() => sendOneEntry(entry)}
                    className="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-[11px] font-medium transition disabled:opacity-50"
                  >
                    {entry.status === 'sending' ? 'Sending…' : 'Send This Now'}
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
