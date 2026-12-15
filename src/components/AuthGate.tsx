'use client';

import React, { useState } from 'react';
import { Lock, ArrowRight, Mail } from 'lucide-react';

interface AuthGateProps {
  onUnlocked: () => void;
}

export function AuthGate({ onUnlocked }: AuthGateProps) {
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) return;
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Incorrect passcode');
      onUnlocked();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unlock failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#fafafa] flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm bg-white border border-zinc-200 rounded-2xl p-6 shadow-sm space-y-5"
      >
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-zinc-900 flex items-center justify-center text-white">
            <Mail className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-bold text-base text-zinc-900">HireReach AI</h1>
            <p className="text-xs text-zinc-500">Protected personal workspace</p>
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-zinc-700">
            Enter Access Passcode
          </label>
          <div className="relative">
            <Lock className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-2.5" />
            <input
              type="password"
              autoFocus
              placeholder="Passcode (APP_ACCESS_PASSWORD)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-white border border-zinc-300 rounded-xl pl-9 pr-3 py-2 text-sm text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-900"
            />
          </div>
          {error && <p className="text-xs text-rose-600">{error}</p>}
        </div>

        <button
          type="submit"
          disabled={loading || !password.trim()}
          className="w-full py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-semibold flex items-center justify-center gap-2 transition disabled:opacity-50"
        >
          <span>{loading ? 'Unlocking...' : 'Unlock Workspace'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
