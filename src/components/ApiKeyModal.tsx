'use client';

import React, { useState } from 'react';
import { X, Key, Check, ExternalLink, ShieldCheck, Mail, Search } from 'lucide-react';

export interface AutomationSettings {
  apiKey: string;
  gmailUser: string;
  gmailAppPassword: string;
  hunterApiKey: string;
}

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AutomationSettings;
  serverGmailConfigured: boolean;
  serverGmailUser: string;
  onSaveSettings: (next: AutomationSettings) => void;
}

export function ApiKeyModal(props: ApiKeyModalProps) {
  if (!props.isOpen) return null;
  return <ApiKeyModalContent {...props} />;
}

function ApiKeyModalContent({
  onClose,
  settings,
  serverGmailConfigured,
  serverGmailUser,
  onSaveSettings,
}: ApiKeyModalProps) {
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [gmailUser, setGmailUser] = useState(settings.gmailUser);
  const [gmailAppPassword, setGmailAppPassword] = useState(settings.gmailAppPassword);
  const [hunterApiKey, setHunterApiKey] = useState(settings.hunterApiKey);
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    onSaveSettings({
      apiKey: apiKey.trim(),
      gmailUser: gmailUser.trim(),
      gmailAppPassword: gmailAppPassword.trim(),
      hunterApiKey: hunterApiKey.trim(),
    });
    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      onClose();
    }, 500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/40 backdrop-blur-xs">
      <div className="bg-white border border-zinc-200 rounded-2xl w-full max-w-lg p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto">
        <button
          onClick={onClose}
          type="button"
          className="absolute top-4 right-4 text-zinc-400 hover:text-zinc-900 p-1 rounded-lg hover:bg-zinc-100 transition"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-5">
          <div className="h-10 w-10 rounded-xl bg-zinc-900 flex items-center justify-center text-white">
            <Key className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-lg text-zinc-900">Personal Automation Settings</h3>
            <p className="text-xs text-zinc-500">
              Configure Gemini AI, direct Gmail SMTP sending, and Hunter lookup
            </p>
          </div>
        </div>

        <div className="space-y-4">
          {/* Gemini API Key */}
          <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
                <Key className="w-3.5 h-3.5 text-zinc-700" />
                Google Gemini API Key
              </label>
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noreferrer"
                className="text-[11px] text-zinc-700 hover:text-zinc-950 underline flex items-center gap-1 font-medium"
              >
                Get free key <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <input
              type="password"
              placeholder="AIzaSy... (or set GEMINI_API_KEY in .env.local)"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-2 text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-900"
            />
            <p className="text-[11px] text-zinc-500">
              Powers dynamic AI tailoring of <code className="text-zinc-800 bg-zinc-200/70 px-1 rounded">resume.tex</code> and personalized email writing.
            </p>
          </div>

          {/* Gmail SMTP Credentials */}
          <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-zinc-700" />
                Direct Gmail Sending (SMTP)
              </label>
              <a
                href="https://myaccount.google.com/apppasswords"
                target="_blank"
                rel="noreferrer"
                className="text-[11px] text-zinc-700 hover:text-zinc-950 underline flex items-center gap-1 font-medium"
              >
                Create App Password <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            {serverGmailConfigured && (
              <div className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 rounded-lg">
                Configured via <code>.env.local</code> ({serverGmailUser})
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-zinc-600 mb-1 font-medium">Gmail Address</label>
                <input
                  type="email"
                  placeholder="aditya3012singh@gmail.com"
                  value={gmailUser}
                  onChange={(e) => setGmailUser(e.target.value)}
                  className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-2 text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-900"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-600 mb-1 font-medium">16-char App Password</label>
                <input
                  type="password"
                  placeholder="xxxx xxxx xxxx xxxx"
                  value={gmailAppPassword}
                  onChange={(e) => setGmailAppPassword(e.target.value)}
                  className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-2 text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-900"
                />
              </div>
            </div>
            <p className="text-[11px] text-zinc-500">
              Recommended: save <code className="text-zinc-800 bg-zinc-200/70 px-1 rounded">GMAIL_USER</code> and{' '}
              <code className="text-zinc-800 bg-zinc-200/70 px-1 rounded">GMAIL_APP_PASSWORD</code> in{' '}
              <code className="text-zinc-800 bg-zinc-200/70 px-1 rounded">.env.local</code>.
            </p>
          </div>

          {/* Optional Hunter.io */}
          <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-2">
            <label className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-zinc-700" />
              Hunter.io API Key (Optional)
            </label>
            <input
              type="password"
              placeholder="Optional — pattern guessing + MX verification works without it"
              value={hunterApiKey}
              onChange={(e) => setHunterApiKey(e.target.value)}
              className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-2 text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-900"
            />
          </div>
        </div>

        <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-200 my-5 flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
          <p className="text-[11px] text-zinc-600 leading-relaxed">
            Settings entered here stay in your local browser storage. Putting secrets in{' '}
            <code className="text-zinc-800 bg-zinc-200/80 px-1 py-0.5 rounded">.env.local</code> keeps them solely on your machine.
          </p>
        </div>

        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50 text-sm font-medium transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="flex-1 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-medium transition flex items-center justify-center gap-1.5 shadow-sm"
          >
            {saved ? (
              <>
                <Check className="w-4 h-4 text-white" />
                <span>Saved!</span>
              </>
            ) : (
              <span>Save Settings</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
