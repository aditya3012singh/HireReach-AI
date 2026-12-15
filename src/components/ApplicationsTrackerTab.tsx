'use client';

import React from 'react';
import { ApplicationLog, ApplicationStatus } from '@/types';
import { Clock, Trash2, Paperclip, Send, MailCheck } from 'lucide-react';

interface ApplicationsTrackerTabProps {
  applications: ApplicationLog[];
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
  onUpdateStatus,
  onDelete,
  onTriggerFollowUp,
}: ApplicationsTrackerTabProps) {
  const [now] = React.useState(() => Date.now());

  return (
    <div className="space-y-4">
      <div className="bg-white border border-zinc-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div>
          <h2 className="text-lg font-bold text-zinc-900 flex items-center gap-2">
            <MailCheck className="w-5 h-5 text-emerald-600" />
            Sent Outreach Tracker & Follow-Ups
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Every email sent via Gmail is logged locally in <code className="text-zinc-800 bg-zinc-100 px-1 rounded">data/applications.json</code> with a 4-day follow-up reminder.
          </p>
        </div>
        <div className="text-xs text-zinc-700 bg-zinc-100 px-3 py-1.5 rounded-xl border border-zinc-200">
          Total Sent: <strong className="text-zinc-900">{applications.length}</strong>
        </div>
      </div>

      {applications.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center text-sm text-zinc-500">
          No emails sent through the app yet. Generate an email in <strong>Outreach Studio</strong> and click <strong>Send via Gmail</strong>!
        </div>
      ) : (
        <div className="space-y-3">
          {applications.map((app) => {
            const isFollowUpDue =
              app.status === 'sent' && new Date(app.followUpDueAt).getTime() <= now;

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
                    </div>
                    <div className="text-xs text-zinc-500 mt-1 break-words">
                      To: <span className="font-mono text-zinc-800 break-all">{app.recipientEmail}</span>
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

                  <button
                    type="button"
                    onClick={() => onTriggerFollowUp(app)}
                    className="w-full sm:w-auto px-3 py-2 sm:py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium flex items-center justify-center gap-1.5 transition"
                  >
                    <Send className="w-3 h-3" />
                    <span>Draft 4-Day Follow-Up</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
