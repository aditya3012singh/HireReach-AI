'use client';

import React from 'react';
import { OutreachMode } from '@/types';
import { UserCheck, Users, Briefcase, RefreshCw } from 'lucide-react';

interface OutreachModeSelectorProps {
  mode: OutreachMode;
  onChange: (mode: OutreachMode) => void;
}

const MODES: {
  id: OutreachMode;
  title: string;
  hint: string;
  icon: React.ElementType;
}[] = [
  {
    id: 'recruiter',
    title: 'Recruiter',
    hint: 'Direct application matching your achievements to the JD with a short intro call CTA.',
    icon: UserCheck,
  },
  {
    id: 'referral',
    title: 'Referral Ask',
    hint: 'Warm, respectful peer note highlighting mutual ground to ask for an internal referral.',
    icon: Users,
  },
  {
    id: 'hiring_manager',
    title: 'Hiring Manager',
    hint: 'Value-first technical pitch showing how you can solve team priorities right away.',
    icon: Briefcase,
  },
  {
    id: 'follow_up',
    title: 'Follow-Up',
    hint: 'Ultra-short 4-day check-in nudge to bump the thread without pressure.',
    icon: RefreshCw,
  },
];

export function OutreachModeSelector({ mode, onChange }: OutreachModeSelectorProps) {
  const activeMode = MODES.find((m) => m.id === mode) || MODES[0];

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 bg-zinc-100 p-1 rounded-xl border border-zinc-200">
        {MODES.map((item) => {
          const Icon = item.icon;
          const isActive = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange(item.id)}
              className={`px-2.5 sm:px-3 py-2.5 sm:py-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition ${
                isActive
                  ? 'bg-zinc-900 text-white shadow-2xs'
                  : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{item.title}</span>
            </button>
          );
        })}
      </div>
      <p className="text-[11px] text-zinc-500 px-0.5">{activeMode.hint}</p>
    </div>
  );
}
