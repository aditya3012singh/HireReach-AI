'use client';

import React, { useState } from 'react';
import { GenerateEmailResponse, OutreachMode } from '@/types';
import {
  Copy,
  Check,
  ExternalLink,
  Mail,
  Edit3,
  Clock,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Send,
  Paperclip,
  CheckCircle2,
  MessageCircle,
  UserPlus,
} from 'lucide-react';

interface EmailOutputCardProps {
  emailData: GenerateEmailResponse;
  recipientEmail?: string;
  recipientName?: string;
  companyName?: string;
  jobTitle?: string;
  jobDescription?: string;
  mode: OutreachMode;
  replyToMessageId?: string;
  followUpOfId?: string;
  extractedPhones?: string[];
  tailoredPdfName?: string;
  tailoredPdfBase64?: string;
  masterPdfName?: string | null;
  gmailUser?: string;
  gmailAppPassword?: string;
  onEmailSent?: () => void;
  embedded?: boolean;
}

export function EmailOutputCard({
  emailData,
  recipientEmail = '',
  recipientName = '',
  companyName = '',
  jobTitle = '',
  jobDescription = '',
  mode,
  replyToMessageId,
  followUpOfId,
  extractedPhones = [],
  tailoredPdfName,
  tailoredPdfBase64,
  masterPdfName,
  gmailUser,
  gmailAppPassword,
  onEmailSent,
  embedded = false,
}: EmailOutputCardProps) {
  const [currentSubject, setCurrentSubject] = useState(emailData.subject);
  const [currentBody, setCurrentBody] = useState(emailData.body);
  const [copiedSubject, setCopiedSubject] = useState(false);
  const [copiedBody, setCopiedBody] = useState(false);
  const [copiedAll, setCopiedAll] = useState(false);
  const [copiedExtra, setCopiedExtra] = useState<'wa' | 'li' | null>(null);
  const [showFollowUp, setShowFollowUp] = useState(false);
  const [showDirectDm, setShowDirectDm] = useState(false);
  const [whatsappText, setWhatsappText] = useState(emailData.whatsappPitch || '');
  const [linkedinText, setLinkedinText] = useState(emailData.linkedinNote || '');

  const [attachmentChoice, setAttachmentChoice] = useState<string | null>(null);
  const selectedAttachment = attachmentChoice ?? tailoredPdfName ?? masterPdfName ?? '';
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [sentConfirmation, setSentConfirmation] = useState('');

  const wordCount = currentBody.trim().split(/\s+/).filter(Boolean).length;

  const getWordCountBadge = (count: number) => {
    if (count >= 70 && count <= 140) {
      return {
        text: `${count} words (Optimal length)`,
        color: 'text-emerald-800 bg-emerald-50 border-emerald-200',
      };
    }
    if (count > 140) {
      return {
        text: `${count} words (Consider shortening)`,
        color: 'text-amber-800 bg-amber-50 border-amber-200',
      };
    }
    return {
      text: `${count} words`,
      color: 'text-zinc-600 bg-zinc-100 border-zinc-200',
    };
  };

  const badge = getWordCountBadge(wordCount);

  const handleCopy = (text: string, type: 'subject' | 'body' | 'all') => {
    navigator.clipboard.writeText(text);
    if (type === 'subject') {
      setCopiedSubject(true);
      setTimeout(() => setCopiedSubject(false), 2000);
    } else if (type === 'body') {
      setCopiedBody(true);
      setTimeout(() => setCopiedBody(false), 2000);
    } else {
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 2000);
    }
  };

  const handleDirectSend = async () => {
    setSendError('');
    setSentConfirmation('');
    if (!recipientEmail.trim()) {
      setSendError('Please enter a Contact / Recruiter Email first (or use Email Finder).');
      return;
    }

    setIsSending(true);
    try {
      const res = await fetch('/api/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: recipientEmail.trim(),
          subject: currentSubject,
          body: currentBody,
          attachmentFileName: selectedAttachment || undefined,
          attachmentBase64:
            selectedAttachment && selectedAttachment === tailoredPdfName
              ? tailoredPdfBase64
              : undefined,
          gmailUser,
          gmailAppPassword,
          companyName,
          jobTitle,
          jobDescription,
          recipientName,
          mode,
          replyToMessageId,
          followUpOfId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to send email');
      }
      setSentConfirmation(`Sent to ${recipientEmail} & logged to Sent Tracker!`);
      onEmailSent?.();
    } catch (err: unknown) {
      setSendError(err instanceof Error ? err.message : 'Failed to send email');
    } finally {
      setIsSending(false);
    }
  };

  const gmailComposeUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
    recipientEmail
  )}&su=${encodeURIComponent(currentSubject)}&body=${encodeURIComponent(currentBody)}`;

  const mailtoUrl = `mailto:${encodeURIComponent(recipientEmail)}?subject=${encodeURIComponent(
    currentSubject
  )}&body=${encodeURIComponent(currentBody)}`;

  return (
    <div
      className={
        embedded
          ? 'space-y-5'
          : 'bg-white border border-zinc-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5'
      }
    >
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-zinc-900 flex items-center justify-center text-white">
            <Mail className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-semibold text-sm sm:text-base text-zinc-900">Generated Email</h3>
            <p className="text-xs text-zinc-500">Send directly with PDF or open in Gmail</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {/* Direct Gmail SMTP Send */}
          <button
            type="button"
            onClick={handleDirectSend}
            disabled={isSending}
            className="w-full sm:w-auto px-3.5 py-2 sm:py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white font-medium text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-xs transition disabled:opacity-50"
          >
            {isSending ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Sending...</span>
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                <span>Send via Gmail</span>
              </>
            )}
          </button>

          {/* Open in Gmail Compose */}
          <a
            href={gmailComposeUrl}
            target="_blank"
            rel="noreferrer"
            className="px-3 py-1.5 rounded-xl bg-white hover:bg-zinc-50 text-zinc-800 border border-zinc-300 font-medium text-xs flex items-center gap-1.5 transition"
            title="Open pre-filled draft in Gmail web"
          >
            <span>Draft in Gmail</span>
            <ExternalLink className="w-3 h-3 text-zinc-500" />
          </a>

          {/* Native Mail Client */}
          <a
            href={mailtoUrl}
            className="p-2 rounded-xl bg-white hover:bg-zinc-50 text-zinc-600 border border-zinc-300 hover:text-zinc-900 transition"
            title="Open in default desktop mail app"
          >
            <Mail className="w-4 h-4" />
          </a>

          {/* Copy All */}
          <button
            onClick={() =>
              handleCopy(`Subject: ${currentSubject}\n\n${currentBody}`, 'all')
            }
            type="button"
            className="px-3 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 border border-zinc-200 text-xs font-medium flex items-center gap-1.5 transition"
          >
            {copiedAll ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span className="text-emerald-700">Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Send status banners */}
      {emailData.isMockFallback && (
        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px]">
          <strong>Template Mode:</strong>{' '}
          {emailData.fallbackReason ||
            'Gemini AI did not run. Add GEMINI_API_KEY in Settings / Vercel env for custom AI-written emails.'}
        </div>
      )}
      {sendError && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
          {sendError}
        </div>
      )}
      {sentConfirmation && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{sentConfirmation}</span>
        </div>
      )}

      {/* Attachment Selector */}
      <div className="flex flex-col gap-1.5 bg-zinc-50 px-3 py-2.5 rounded-xl border border-zinc-200 text-xs min-w-0">
        <div className="flex items-center gap-1.5 text-zinc-600 font-medium">
          <Paperclip className="w-3.5 h-3.5 text-zinc-700 shrink-0" />
          <span>PDF Attachment (for Send via Gmail):</span>
        </div>
        <select
          value={selectedAttachment}
          onChange={(e) => setAttachmentChoice(e.target.value)}
          className="w-full min-w-0 max-w-full truncate bg-white border border-zinc-300 rounded-lg px-2.5 py-1.5 text-xs text-zinc-900 focus:outline-none focus:border-zinc-900"
        >
          {tailoredPdfName && (
            <option value={tailoredPdfName}>
              Tailored PDF ({tailoredPdfName.length > 36 ? `${tailoredPdfName.slice(0, 33)}...pdf` : tailoredPdfName})
            </option>
          )}
          {masterPdfName && (
            <option value={masterPdfName}>Master PDF ({masterPdfName})</option>
          )}
          <option value="">No attachment</option>
        </select>
        <p className="text-[10.5px] text-zinc-500">
          <strong>Send via Gmail</strong> attaches this PDF automatically. If you use{' '}
          <strong>Draft in Gmail</strong>, attach your downloaded PDF inside Gmail web.
        </p>
      </div>

      {/* Recipient & Subject Header */}
      <div className="space-y-3">
        {recipientEmail && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-600 bg-zinc-50 px-3 py-2 rounded-xl border border-zinc-200 min-w-0">
            <span className="text-zinc-500 font-medium">To:</span>
            <span className="text-zinc-900 font-mono font-medium break-all">{recipientEmail}</span>
            {recipientName && <span className="text-zinc-500">({recipientName})</span>}
          </div>
        )}

        <div>
          <div className="flex items-center justify-between text-xs text-zinc-500 mb-1.5">
            <span className="font-semibold text-zinc-800">Subject Line</span>
            <button
              onClick={() => handleCopy(currentSubject, 'subject')}
              type="button"
              className="text-[11px] text-zinc-500 hover:text-zinc-900 flex items-center gap-1 transition"
            >
              {copiedSubject ? (
                <>
                  <Check className="w-3 h-3 text-emerald-600" /> Copied
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" /> Copy Subject
                </>
              )}
            </button>
          </div>
          <input
            type="text"
            value={currentSubject}
            onChange={(e) => setCurrentSubject(e.target.value)}
            className="w-full bg-white border border-zinc-300 rounded-xl px-3.5 py-2.5 text-sm font-medium text-zinc-900 focus:outline-none focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 transition"
          />
        </div>

        {emailData.suggestedSubjectAlternatives &&
          emailData.suggestedSubjectAlternatives.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[11px] text-zinc-500 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-amber-500" /> Alternatives:
              </span>
              {emailData.suggestedSubjectAlternatives.map((alt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setCurrentSubject(alt)}
                  className="text-left text-[11px] bg-zinc-100 hover:bg-zinc-200 text-zinc-700 hover:text-zinc-950 px-2.5 py-1 rounded-lg border border-zinc-200 transition break-words max-w-full"
                >
                  {alt}
                </button>
              ))}
            </div>
          )}
      </div>

      {/* Email Body */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 mb-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-zinc-800 flex items-center gap-1">
              <Edit3 className="w-3.5 h-3.5 text-zinc-600" /> Message Body (Editable)
            </span>
            <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${badge.color}`}>
              {badge.text}
            </span>
          </div>

          <button
            onClick={() => handleCopy(currentBody, 'body')}
            type="button"
            className="text-[11px] text-zinc-500 hover:text-zinc-900 flex items-center gap-1 transition"
          >
            {copiedBody ? (
              <>
                <Check className="w-3 h-3 text-emerald-600" /> Copied Body
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" /> Copy Body
              </>
            )}
          </button>
        </div>

        <textarea
          rows={11}
          value={currentBody}
          onChange={(e) => setCurrentBody(e.target.value)}
          className="w-full bg-white border border-zinc-300 rounded-xl p-3.5 text-sm text-zinc-900 font-sans leading-relaxed focus:outline-none focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900 transition resize-y"
        />
      </div>

      {/* Follow-up Note Section */}
      {emailData.followUpPreview && (
        <div className="border border-zinc-200 rounded-xl bg-zinc-50 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowFollowUp(!showFollowUp)}
            className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-medium text-zinc-700 hover:text-zinc-950 transition"
          >
            <div className="flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-zinc-600" />
              <span>4-Day Follow-Up Message (Send if no reply)</span>
            </div>
            {showFollowUp ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showFollowUp && (
            <div className="px-4 pb-3.5 pt-2 border-t border-zinc-200 bg-white">
              <p className="text-xs text-zinc-700 bg-zinc-50 p-3 rounded-lg border border-zinc-200 mb-2 leading-relaxed">
                {emailData.followUpPreview}
              </p>
              <button
                type="button"
                onClick={() => handleCopy(emailData.followUpPreview || '', 'body')}
                className="text-[11px] text-zinc-800 hover:text-zinc-950 underline font-medium flex items-center gap-1"
              >
                <Copy className="w-3 h-3" /> Copy follow-up note
              </button>
            </div>
          )}
        </div>
      )}

      {/* WhatsApp Pitch & 300-Char LinkedIn Connection Note */}
      {(whatsappText || linkedinText) && (
        <div className="border border-zinc-200 rounded-xl bg-zinc-50 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowDirectDm(!showDirectDm)}
            className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-medium text-zinc-700 hover:text-zinc-950 transition"
          >
            <div className="flex items-center gap-2">
              <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
              <span>WhatsApp Pitch &amp; LinkedIn Connect Note (≤ 300 chars)</span>
            </div>
            {showDirectDm ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showDirectDm && (
            <div className="px-4 pb-4 pt-3 border-t border-zinc-200 bg-white space-y-3.5 text-xs">
              {whatsappText && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-zinc-800 flex items-center gap-1.5">
                      <MessageCircle className="w-3.5 h-3.5 text-emerald-600" /> WhatsApp Pitch
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(whatsappText);
                        setCopiedExtra('wa');
                        setTimeout(() => setCopiedExtra(null), 1800);
                      }}
                      className="text-[11px] text-zinc-600 hover:text-zinc-900 flex items-center gap-1"
                    >
                      {copiedExtra === 'wa' ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" /> Copy WhatsApp
                        </>
                      )}
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    value={whatsappText}
                    onChange={(e) => setWhatsappText(e.target.value)}
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-lg p-2.5 text-xs text-zinc-800 focus:bg-white focus:outline-none focus:border-zinc-900 resize-y"
                  />
                  {extractedPhones.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {extractedPhones.map((phone) => {
                        const digits = phone.replace(/[^\d]/g, '');
                        const waDigits = digits.length === 10 ? `91${digits}` : digits;
                        return (
                          <a
                            key={phone}
                            href={`https://wa.me/${waDigits}?text=${encodeURIComponent(whatsappText)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-medium transition"
                          >
                            <MessageCircle className="w-3 h-3" />
                            <span>Send Pre-filled on WhatsApp ({phone})</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {linkedinText && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-zinc-800 flex items-center gap-1.5">
                      <UserPlus className="w-3.5 h-3.5 text-sky-700" /> LinkedIn Connection Note
                      <span
                        className={`text-[10px] font-normal px-1.5 py-0.5 rounded-full border ${
                          linkedinText.length <= 300
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}
                      >
                        {linkedinText.length}/300
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(linkedinText);
                        setCopiedExtra('li');
                        setTimeout(() => setCopiedExtra(null), 1800);
                      }}
                      className="text-[11px] text-zinc-600 hover:text-zinc-900 flex items-center gap-1"
                    >
                      {copiedExtra === 'li' ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" /> Copy Note
                        </>
                      )}
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={linkedinText}
                    onChange={(e) => setLinkedinText(e.target.value)}
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-lg p-2.5 text-xs text-zinc-800 focus:bg-white focus:outline-none focus:border-zinc-900 resize-y"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
