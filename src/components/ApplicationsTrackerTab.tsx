'use client';

import React, { useState } from 'react';
import { ApplicationLog, ApplicationStatus, InterviewPrepBrief } from '@/types';
import {
  Clock,
  Trash2,
  Paperclip,
  Send,
  MailCheck,
  Sparkles,
  Loader2,
  ExternalLink,
  CornerDownRight,
} from 'lucide-react';

interface ApplicationsTrackerTabProps {
  applications: ApplicationLog[];
  apiKey?: string;
  resumeText?: string;
  onUpdateStatus: (id: string, status: ApplicationStatus) => void;
  onDelete: (id: string) => void;
  onTriggerFollowUp: (app: ApplicationLog) => void;
}

const STATUS_STYLES: Record<ApplicationStatus, string> = {
  sent: 'bg-blue-50 text-blue-700 border-blue-200',
  follow_up_sent: 'bg-amber-50 text-amber-800 border-amber-200',
  replied: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  interview: 'bg-zinc-900 text-white border-zinc-900',
  rejected: 'bg-rose-50 text-rose-700 border-rose-200',
};

export function ApplicationsTrackerTab({
  applications,
  apiKey = '',
  resumeText = '',
  onUpdateStatus,
  onDelete,
  onTriggerFollowUp,
}: ApplicationsTrackerTabProps) {
  const [now] = useState(() => Date.now());
  const [onlyDue, setOnlyDue] = useState(false);
  const [prepById, setPrepById] = useState<Record<string, InterviewPrepBrief>>({});
  const [loadingPrepId, setLoadingPrepId] = useState<string | null>(null);
  const [prepError, setPrepError] = useState<string>('');

  const dueCount = applications.filter(
    (app) => app.status === 'sent' && new Date(app.followUpDueAt).getTime() <= now
  ).length;

  const visibleApps = onlyDue
    ? applications.filter(
        (app) => app.status === 'sent' && new Date(app.followUpDueAt).getTime() <= now
      )
    : applications;

  const handleLoadPrep = async (app: ApplicationLog) => {
    if (prepById[app.id]) {
      setPrepById((prev) => {
        const next = { ...prev };
        delete next[app.id];
        return next;
      });
      return;
    }

    setPrepError('');
    setLoadingPrepId(app.id);
    try {
      const res = await fetch('/api/interview-prep', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName: app.companyName,
          jobTitle: app.jobTitle,
          jobDescription: app.jobDescription || app.body,
          resumeText,
          apiKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate prep brief');
      setPrepById((prev) => ({ ...prev, [app.id]: data as InterviewPrepBrief }));
    } catch (err: unknown) {
      setPrepError(err instanceof Error ? err.message : 'Failed to generate interview prep');
    } finally {
      setLoadingPrepId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-zinc-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div>
          <h2 className="text-lg font-bold text-zinc-900 flex items-center gap-2">
            <MailCheck className="w-5 h-5 text-emerald-600" />
            Sent Outreach Tracker &amp; Follow-Ups
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Track sent emails, reply inside original Gmail threads, and generate 1-click Interview Prep briefs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {dueCount > 0 && (
            <button
              type="button"
              onClick={() => setOnlyDue(!onlyDue)}
              className={`text-xs font-semibold px-3 py-1.5 rounded-xl border transition flex items-center gap-1.5 ${
                onlyDue
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{onlyDue ? `Showing Due (${dueCount})` : `Due Follow-Ups (${dueCount})`}</span>
            </button>
          )}
          <div className="text-xs text-zinc-700 bg-zinc-100 px-3 py-1.5 rounded-xl border border-zinc-200">
            Total Sent: <strong className="text-zinc-900">{applications.length}</strong>
          </div>
        </div>
      </div>

      {prepError && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
          {prepError}
        </div>
      )}

      {visibleApps.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center text-sm text-zinc-500">
          {onlyDue
            ? 'No follow-ups are due right now.'
            : 'No emails sent through the app yet. Generate an email in Outreach Studio and click Send via Gmail!'}
        </div>
      ) : (
        <div className="space-y-3">
          {visibleApps.map((app) => {
            const isFollowUpDue =
              app.status === 'sent' && new Date(app.followUpDueAt).getTime() <= now;
            const brief = prepById[app.id];
            const isLoadingPrep = loadingPrepId === app.id;

            return (
              <div
                key={app.id}
                className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-2xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-sm text-zinc-900">
                        {app.jobTitle} — {app.companyName}
                      </h3>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border uppercase ${STATUS_STYLES[app.status]}`}
                      >
                        {app.status.replace('_', ' ')}
                      </span>
                      {isFollowUpDue && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1">
                          <Clock className="w-3 h-3" /> Follow-up due
                        </span>
                      )}
                      {app.messageId && app.status === 'sent' && (
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 border border-zinc-200 flex items-center gap-1">
                          <CornerDownRight className="w-2.5 h-2.5" /> Thread ready
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-zinc-500 mt-1 break-words">
                      To:{' '}
                      <span className="font-mono text-zinc-800 break-all">{app.recipientEmail}</span>
                      {app.recipientName ? ` (${app.recipientName})` : ''} •{' '}
                      <span>Sent {new Date(app.createdAt).toLocaleString()}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={app.status}
                      onChange={(e) =>
                        onUpdateStatus(app.id, e.target.value as ApplicationStatus)
                      }
                      className="bg-white border border-zinc-300 rounded-lg px-2.5 py-1 text-xs text-zinc-900 focus:outline-none focus:border-zinc-900"
                    >
                      <option value="sent">Sent</option>
                      <option value="follow_up_sent">Follow-up Sent</option>
                      <option value="replied">Replied</option>
                      <option value="interview">Interview</option>
                      <option value="rejected">Rejected</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => onDelete(app.id)}
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-zinc-100 transition"
                      title="Delete log"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-3 text-xs text-zinc-700 space-y-1">
                  <div className="font-semibold text-zinc-900">Subject: {app.subject}</div>
                  <p className="text-zinc-600 line-clamp-2 whitespace-pre-line">{app.body}</p>
                </div>

                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-zinc-500 min-w-0">
                    {app.attachmentFileName && (
                      <span className="flex items-center gap-1 text-zinc-700 font-medium min-w-0">
                        <Paperclip className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                        <span className="truncate max-w-[220px] sm:max-w-xs">
                          {app.attachmentFileName}
                        </span>
                      </span>
                    )}
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 shrink-0" /> Follow-up target:{' '}
                      {new Date(app.followUpDueAt).toLocaleDateString()}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleLoadPrep(app)}
                      disabled={isLoadingPrep}
                      className={`px-3 py-2 sm:py-1.5 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 transition ${
                        app.status === 'replied' || app.status === 'interview'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                          : 'bg-zinc-50 border-zinc-200 text-zinc-800 hover:bg-zinc-100'
                      }`}
                    >
                      {isLoadingPrep ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Sparkles className="w-3 h-3" />
                      )}
                      <span>{brief ? 'Hide Prep Brief' : 'Prep Brief'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onTriggerFollowUp(app)}
                      className="px-3 py-2 sm:py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium flex items-center justify-center gap-1.5 transition"
                    >
                      <Send className="w-3 h-3" />
                      <span>
                        {app.messageId ? 'Reply in Gmail Thread' : 'Draft 4-Day Follow-Up'}
                      </span>
                    </button>
                  </div>
                </div>

                {brief && (
                  <div className="mt-2 bg-zinc-50 border border-zinc-200 rounded-xl p-4 space-y-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-bold text-zinc-900">
                        Interview Prep Brief — {brief.companyName} ({brief.jobTitle})
                      </h4>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-white border border-zinc-200 text-zinc-600">
                        {brief.usedFallback ? 'Structured Guide' : 'Gemini AI Prep'}
                      </span>
                    </div>

                    <p className="text-zinc-700 leading-relaxed">{brief.overview}</p>

                    {brief.matchedProjects.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-zinc-700">Lead Projects:</span>
                        {brief.matchedProjects.map((p) => (
                          <a
                            key={p.url}
                            href={p.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-zinc-200 text-zinc-800 hover:border-zinc-400"
                          >
                            <span>{p.name}</span>
                            <ExternalLink className="w-3 h-3 text-zinc-400" />
                          </a>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="bg-white border border-zinc-200 rounded-lg p-3 space-y-1.5">
                        <div className="font-semibold text-zinc-900">Key Talking Points</div>
                        <ul className="list-disc pl-4 space-y-1 text-zinc-700">
                          {brief.talkingPoints.map((pt, idx) => (
                            <li key={idx}>{pt}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="bg-white border border-zinc-200 rounded-lg p-3 space-y-1.5">
                        <div className="font-semibold text-zinc-900">Questions to Ask Them</div>
                        <ul className="list-disc pl-4 space-y-1 text-zinc-700">
                          {brief.questionsToAsk.map((q, idx) => (
                            <li key={idx}>{q}</li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {brief.likelyQuestions.length > 0 && (
                      <div className="bg-white border border-zinc-200 rounded-lg p-3 space-y-2">
                        <div className="font-semibold text-zinc-900">Likely Questions &amp; Angles</div>
                        {brief.likelyQuestions.map((item, idx) => (
                          <div key={idx} className="space-y-0.5">
                            <div className="font-medium text-zinc-900">Q: {item.question}</div>
                            <div className="text-zinc-600">→ {item.angle}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
