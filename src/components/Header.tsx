'use client';

import React from 'react';
import { Mail, Settings, Lock } from 'lucide-react';

export type ActiveTab = 'studio' | 'jobs' | 'resume' | 'tracker';

interface HeaderProps {
  activeTab: ActiveTab;
  onChangeTab: (tab: ActiveTab) => void;
  apiKey: string;
  gmailConfigured: boolean;
  trackerCount: number;
  dueFollowUpCount?: number;
  authRequired?: boolean;
  onLock?: () => void;
  onOpenSettings: () => void;
}

const NAV_ITEMS: { id: ActiveTab; label: string }[] = [
  { id: 'studio', label: 'Outreach' },
  { id: 'jobs', label: 'Jobs' },
  { id: 'resume', label: 'Resume' },
  { id: 'tracker', label: 'Sent' },
];

export function Header({
  activeTab,
  onChangeTab,
  apiKey,
  gmailConfigured,
  trackerCount,
  dueFollowUpCount = 0,
  authRequired,
  onLock,
  onOpenSettings,
}: HeaderProps) {
  return (
    <header className="border-b border-zinc-200 bg-white sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="h-13 sm:h-14 flex items-center justify-between gap-3 sm:gap-6">
          {/* Left: Simple Brand */}
          <button
            type="button"
            onClick={() => onChangeTab('studio')}
            className="flex items-center gap-2.5 shrink-0 text-left"
          >
            <div className="h-8 w-8 rounded-lg bg-zinc-900 flex items-center justify-center">
              <Mail className="h-4 w-4 text-white" />
            </div>
            <span className="font-bold text-sm sm:text-base text-zinc-900 tracking-tight">
              HireReach AI
            </span>
          </button>

          {/* Desktop Center: Clean Flat Text Links */}
          <nav className="hidden sm:flex items-center gap-6 lg:gap-7">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeTab(item.id)}
                  className={`py-1 flex items-center gap-1.5 text-sm whitespace-nowrap border-b-2 transition ${
                    isActive
                      ? 'border-zinc-900 text-zinc-900 font-semibold'
                      : 'border-transparent text-zinc-500 hover:text-zinc-900 font-medium'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.id === 'tracker' && trackerCount > 0 && (
                    <span className="text-[11px] text-zinc-500 font-normal">
                      ({trackerCount})
                    </span>
                  )}
                  {item.id === 'tracker' && dueFollowUpCount > 0 && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                      {dueFollowUpCount} due
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Fixed Settings & Optional Lock Button */}
          <div className="shrink-0 flex items-center gap-2">
            {authRequired && onLock && (
              <button
                onClick={onLock}
                type="button"
                title="Lock Workspace"
                className="p-1.5 rounded-lg border border-zinc-200 bg-white text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50 transition"
              >
                <Lock className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={onOpenSettings}
              type="button"
              className={`text-xs font-medium px-2.5 sm:px-3 py-1.5 rounded-lg border transition flex items-center gap-1.5 ${
                apiKey || gmailConfigured
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100/80'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:text-zinc-900 hover:bg-zinc-50'
              }`}
            >
              <Settings
                className={`w-3.5 h-3.5 ${
                  apiKey || gmailConfigured ? 'text-emerald-600' : 'text-zinc-500'
                }`}
              />
              <span>Settings</span>
            </button>
          </div>
        </div>

        {/* Mobile Nav Row: Clean 4-Column Flat Links */}
        <nav className="grid grid-cols-4 sm:hidden border-t border-zinc-100 -mx-3 px-1">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                className={`py-2.5 flex items-center justify-center gap-1 text-xs border-b-2 transition ${
                  isActive
                    ? 'border-zinc-900 text-zinc-900 font-semibold'
                    : 'border-transparent text-zinc-500 font-medium'
                }`}
              >
                <span>{item.label}</span>
                {item.id === 'tracker' && trackerCount > 0 && (
                  <span className="text-[10px] text-zinc-500">({trackerCount})</span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
