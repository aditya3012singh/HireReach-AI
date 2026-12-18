'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  BatchPostItem,
  DiscoveredJob,
  ParsedHiringPost,
  ScannedFeedPost,
} from '@/types';
import {
  Search,
  Globe,
  Link2,
  BookmarkPlus,
  Trash2,
  Sparkles,
  ExternalLink,
  Building2,
  MapPin,
  Loader2,
  Clock,
  MessageSquareText,
  RefreshCw,
} from 'lucide-react';

interface JobDiscoveryTabProps {
  apiKey?: string;
  onAutoPrepareJob: (job: DiscoveredJob) => void;
  onAutoPrepareParsedPost: (parsed: ParsedHiringPost) => void;
  onBatchLaunch?: (items: BatchPostItem[]) => void;
}

const POPULAR_GREENHOUSE_BOARDS = ['stripe', 'figma', 'vercel', 'discord', 'coinbase', 'databricks'];

const FRESHNESS_OPTIONS: { label: string; hours: number }[] = [
  { label: 'Last 24 hours', hours: 24 },
  { label: 'Last 3 days', hours: 72 },
  { label: 'Last 7 days', hours: 168 },
  { label: 'Any time', hours: 0 },
];

function formatRelativeTime(isoDate: string | undefined, nowMs: number): string | null {
  if (!isoDate) return null;
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return null;
  const diffHours = Math.max(0, Math.floor((nowMs - ts) / (1000 * 60 * 60)));
  if (diffHours < 1) return 'Just now';
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(isoDate).toLocaleDateString();
}

export function JobDiscoveryTab({
  apiKey,
  onAutoPrepareJob,
  onAutoPrepareParsedPost,
  onBatchLaunch,
}: JobDiscoveryTabProps) {
  const [nowMs] = useState(() => Date.now());
  const [source, setSource] = useState<'remotive' | 'greenhouse' | 'lever'>('remotive');
  const [companySlug, setCompanySlug] = useState('stripe');
  const [keyword, setKeyword] = useState('Node');
  const [maxAgeHours, setMaxAgeHours] = useState<number>(72);
  const [importUrl, setImportUrl] = useState('');

  const [postText, setPostText] = useState('');
  const [postAuthor, setPostAuthor] = useState('');
  const [parsingPost, setParsingPost] = useState(false);

  const [results, setResults] = useState<DiscoveredJob[]>([]);
  const [queue, setQueue] = useState<DiscoveredJob[]>([]);
  const [feedQueue, setFeedQueue] = useState<ScannedFeedPost[]>([]);
  const [feedStorageBackend, setFeedStorageBackend] = useState('');
  const [showSeniorFeed, setShowSeniorFeed] = useState(false);
  const [expandedFeedId, setExpandedFeedId] = useState<string | null>(null);
  const [selectedFeedIds, setSelectedFeedIds] = useState<Set<string>>(() => new Set());
  const [pitchingFeedId, setPitchingFeedId] = useState<string | null>(null);
  const [loadingFeed, setLoadingFeed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');

  const loadFeedQueue = useCallback(async () => {
    setLoadingFeed(true);
    try {
      const res = await fetch('/api/feed-queue');
      if (res.ok) {
        const data = await res.json();
        setFeedQueue(Array.isArray(data.queue) ? data.queue : []);
        if (data.storageBackend) setFeedStorageBackend(data.storageBackend);
      }
    } catch {
      // ignore
    } finally {
      setLoadingFeed(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/jobs?source=queue')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) setQueue(data.jobs || []);
      })
      .catch(() => {});

    fetch('/api/feed-queue')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          setFeedQueue(Array.isArray(data.queue) ? data.queue : []);
          if (data.storageBackend) setFeedStorageBackend(data.storageBackend);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const params = new URLSearchParams({ source, q: keyword });
      if (source !== 'remotive') {
        params.set('company', companySlug);
      }
      if (maxAgeHours > 0) {
        params.set('maxAgeHours', String(maxAgeHours));
      }
      const res = await fetch(`/api/jobs?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to fetch jobs');
      setResults(data.jobs || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Search failed');
    } finally {
      setLoading(false);
    }
  };

  const handleImportUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importUrl.trim()) return;
    setError('');
    setImporting(true);
    try {
      const res = await fetch('/api/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ importUrl: importUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to import job URL');
      setQueue(data.queue || []);
      setImportUrl('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'URL import failed');
    } finally {
      setImporting(false);
    }
  };

  const handleParsePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postText.trim()) return;
    setError('');
    setParsingPost(true);
    try {
      const res = await fetch('/api/parse-post', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          postText: postText.trim(),
          authorName: postAuthor.trim(),
          apiKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to parse hiring post');
      onAutoPrepareParsedPost(data as ParsedHiringPost);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to parse hiring post');
    } finally {
      setParsingPost(false);
    }
  };

  const handleSaveToQueue = async (job: DiscoveredJob) => {
    try {
      const res = await fetch('/api/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ job }),
      });
      const data = await res.json();
      if (res.ok) setQueue(data.queue || []);
    } catch {
      // ignore
    }
  };

  const handleRemoveFromQueue = async (id: string) => {
    try {
      const res = await fetch(`/api/jobs?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok) setQueue(data.queue || []);
    } catch {
      // ignore
    }
  };

  const handleDeleteFeedItem = async (id: string) => {
    setSelectedFeedIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    setFeedQueue((prev) => prev.filter((item) => item.id !== id));
    try {
      const res = await fetch(`/api/feed-queue?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        const data = await res.json();
        setFeedQueue(Array.isArray(data.queue) ? data.queue : []);
      }
    } catch {
      // ignore
    }
  };

  const handleClearFeedQueue = async () => {
    setSelectedFeedIds(new Set());
    setFeedQueue([]);
    try {
      await fetch('/api/feed-queue?clear=1', { method: 'DELETE' });
    } catch {
      // ignore
    }
  };

  const handlePitchFeedItem = async (item: ScannedFeedPost) => {
    setError('');
    setPitchingFeedId(item.id);
    try {
      const res = await fetch('/api/parse-post', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          postText: item.text,
          authorName: item.authorName || '',
          apiKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to parse post');
      onAutoPrepareParsedPost(data as ParsedHiringPost);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load post in Studio');
    } finally {
      setPitchingFeedId(null);
    }
  };

  const visibleFeed = feedQueue.filter(
    (item) =>
      showSeniorFeed || item.category === 'direct_intern' || item.category === 'convertible_sde'
  );

  return (
    <div className="space-y-6">
      {/* Synced Scanned LinkedIn Feed Posts (from Extension / Upstash Redis) */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-200">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-zinc-900">
                Scanned LinkedIn Feed Queue ({visibleFeed.length})
              </h2>
              {feedStorageBackend && (
                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 border border-zinc-200">
                  {feedStorageBackend}
                </span>
              )}
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              Synced from your Chrome Extension scans—review posts, delete unwanted ones, or batch prepare from any device.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-zinc-700 cursor-pointer mr-1">
              <input
                type="checkbox"
                checked={showSeniorFeed}
                onChange={(e) => setShowSeniorFeed(e.target.checked)}
                className="w-3.5 h-3.5 rounded accent-zinc-900"
              />
              <span>Show Senior / Unrelated ({feedQueue.length - feedQueue.filter((i) => i.category === 'direct_intern' || i.category === 'convertible_sde').length})</span>
            </label>

            <button
              type="button"
              onClick={loadFeedQueue}
              disabled={loadingFeed}
              className="px-2.5 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 border border-zinc-200 text-xs font-medium flex items-center gap-1 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingFeed ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </button>

            {onBatchLaunch && selectedFeedIds.size > 0 && (
              <button
                type="button"
                onClick={() => {
                  const chosen = visibleFeed
                    .filter((i) => selectedFeedIds.has(i.id))
                    .slice(0, 10)
                    .map((i) => ({
                      id: i.id,
                      url: i.url,
                      authorName: i.authorName,
                      email: i.email,
                      category:
                        i.category === 'unrelated_track' ? ('convertible_sde' as const) : i.category,
                      text: i.text,
                    }));
                  if (chosen.length > 0) onBatchLaunch(chosen);
                }}
                className="px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold flex items-center gap-1.5 transition"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Batch Prepare ({selectedFeedIds.size}) →</span>
              </button>
            )}

            {feedQueue.length > 0 && (
              <button
                type="button"
                onClick={handleClearFeedQueue}
                className="text-xs text-zinc-500 hover:text-rose-600 underline ml-1"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {visibleFeed.length === 0 ? (
          <div className="p-6 rounded-xl bg-zinc-50 border border-dashed border-zinc-300 text-center text-xs text-zinc-500">
            {feedQueue.length === 0
              ? 'No scanned LinkedIn feed posts queued yet. Use "Scan Feed" in the HireReach Chrome Extension to sync matching posts here.'
              : 'All currently visible posts are filtered as Senior / Non-SDE Track. Check "Show Senior / Unrelated" above to inspect them.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {visibleFeed.map((item) => {
              const isExpanded = expandedFeedId === item.id;
              const isPitching = pitchingFeedId === item.id;
              const badgeCls =
                item.category === 'direct_intern'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : item.category === 'convertible_sde'
                    ? 'bg-sky-50 text-sky-800 border-sky-200'
                    : item.category === 'spam_warning'
                      ? 'bg-rose-50 text-rose-800 border-rose-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200';
              const badgeText =
                item.category === 'direct_intern'
                  ? 'Direct Intern'
                  : item.category === 'convertible_sde'
                    ? 'SDE → Intern-Pivot'
                    : item.category === 'spam_warning'
                      ? 'Flagged'
                      : 'Senior / Non-SDE';

              return (
                <div
                  key={item.id}
                  className="border border-zinc-200 rounded-xl p-3.5 bg-zinc-50/50 space-y-2.5 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <label className="flex items-center gap-2 text-xs font-semibold text-zinc-900 cursor-pointer min-w-0">
                        <input
                          type="checkbox"
                          checked={selectedFeedIds.has(item.id)}
                          onChange={(e) =>
                            setSelectedFeedIds((prev) => {
                              const next = new Set(prev);
                              if (e.target.checked) next.add(item.id);
                              else next.delete(item.id);
                              return next;
                            })
                          }
                          className="w-3.5 h-3.5 rounded accent-zinc-900 shrink-0"
                        />
                        <span className="truncate">{item.authorName || 'LinkedIn Hiring Post'}</span>
                      </label>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {typeof item.fitScore === 'number' && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-white border border-zinc-200 text-zinc-700">
                            {item.fitScore}%
                          </span>
                        )}
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${badgeCls}`}>
                          {badgeText}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteFeedItem(item.id)}
                          className="p-1 text-zinc-400 hover:text-rose-600 rounded transition"
                          title="Delete from synced queue"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedFeedId(isExpanded ? null : item.id)}
                      className="w-full text-left"
                    >
                      {isExpanded ? (
                        <div className="bg-white border border-zinc-200 rounded-lg p-2.5 text-xs text-zinc-700 whitespace-pre-wrap max-h-48 overflow-y-auto leading-relaxed">
                          {item.text || item.snippet}
                        </div>
                      ) : (
                        <p className="text-xs text-zinc-600 line-clamp-2 leading-relaxed">
                          {item.snippet}
                        </p>
                      )}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="font-mono text-[11px] bg-white border border-zinc-200 px-2 py-0.5 rounded-md text-zinc-700 truncate">
                      {item.email}
                    </span>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="p-1.5 rounded-lg bg-white border border-zinc-200 text-zinc-500 hover:text-zinc-900"
                        title="Open original post"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      <button
                        type="button"
                        disabled={isPitching}
                        onClick={() => handlePitchFeedItem(item)}
                        className="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium flex items-center gap-1 transition disabled:opacity-50"
                      >
                        {isPitching ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Sparkles className="w-3 h-3" />
                        )}
                        <span>{isPitching ? 'Parsing…' : 'Verify & Pitch'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* LinkedIn / X Informal Hiring Post Parser */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-zinc-900 flex items-center gap-2">
              <MessageSquareText className="w-5 h-5 text-zinc-800" />
              Hiring Post & Link Parser (URL or Text)
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Paste a hiring link (career page, Greenhouse, Lever, X, or public LinkedIn post) or raw post text to extract emails, phone numbers, company, role, tailor <code className="text-zinc-800 bg-zinc-100 px-1 rounded">resume.tex</code>, and draft your outreach.
            </p>
          </div>
        </div>

        <form onSubmit={handleParsePost} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-1">
              <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                Post Author Name (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Rohan Mehta (Founder)"
                value={postAuthor}
                onChange={(e) => setPostAuthor(e.target.value)}
                className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-2 text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-900"
              />
            </div>
            <div className="sm:col-span-2 flex items-end justify-end">
              <button
                type="button"
                onClick={() => {
                  setPostAuthor('Rohan Mehta');
                  setPostText(
                    `We're hiring a Backend Engineer Intern at FinStack! Looking for someone strong in Node.js, TypeScript, PostgreSQL, and Redis who has shipped real systems. Send your resume + GitHub to rohan@finstack.io with subject "Backend Intern".`
                  );
                }}
                className="text-xs text-zinc-700 hover:text-zinc-950 px-3 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 border border-zinc-200 font-medium transition"
              >
                Load Sample Hiring Post
              </button>
            </div>
          </div>

          <textarea
            rows={4}
            placeholder='Paste a hiring link (https://...) or post text (e.g. "Hiring a Node.js + React intern at Acme! Email founder@acme.io or WhatsApp +91 9876543210")'
            value={postText}
            onChange={(e) => setPostText(e.target.value)}
            className="w-full bg-zinc-50 border border-zinc-300 rounded-xl p-3 text-xs text-zinc-900 placeholder-zinc-400 focus:bg-white focus:outline-none focus:border-zinc-900 resize-y"
          />

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={parsingPost || !postText.trim()}
              className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-40"
            >
              {parsingPost ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Extracting & Preparing...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Parse Post, Tailor Resume & Draft Email</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Public ATS Job Discovery & Freshness Filter */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-zinc-900 flex items-center gap-2">
              <Globe className="w-5 h-5 text-zinc-800" />
              Latest Jobs Feed (Sorted Newest-First)
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Pulls directly from public ATS boards (Greenhouse, Lever, Remotive) with a 24h / 3d / 7d freshness filter.
            </p>
          </div>
        </div>

        <form onSubmit={handleSearch} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-3">
            <label className="block text-[11px] font-medium text-zinc-600 mb-1">Job Source</label>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value as 'remotive' | 'greenhouse' | 'lever')}
              className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-2 text-xs text-zinc-900 focus:outline-none focus:border-zinc-900"
            >
              <option value="remotive">Remotive Remote Jobs</option>
              <option value="greenhouse">Greenhouse Company Board</option>
              <option value="lever">Lever Company Board</option>
            </select>
          </div>

          {source !== 'remotive' && (
            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-zinc-600 mb-1">Company Slug</label>
              <input
                type="text"
                placeholder="stripe, figma..."
                value={companySlug}
                onChange={(e) => setCompanySlug(e.target.value)}
                className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-2 text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-900"
              />
            </div>
          )}

          <div className={source === 'remotive' ? 'md:col-span-4' : 'md:col-span-3'}>
            <label className="block text-[11px] font-medium text-zinc-600 mb-1">Role / Skill Filter</label>
            <input
              type="text"
              placeholder="e.g. Node, React, Backend, Intern"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-2 text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-900"
            />
          </div>

          <div className={source === 'remotive' ? 'md:col-span-3' : 'md:col-span-2'}>
            <label className="block text-[11px] font-medium text-zinc-600 mb-1">Freshness Filter</label>
            <select
              value={maxAgeHours}
              onChange={(e) => setMaxAgeHours(Number(e.target.value))}
              className="w-full bg-white border border-zinc-300 rounded-xl px-3 py-2 text-xs text-zinc-900 focus:outline-none focus:border-zinc-900"
            >
              {FRESHNESS_OPTIONS.map((opt) => (
                <option key={opt.hours} value={opt.hours}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition disabled:opacity-50"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
              <span>Fetch Latest</span>
            </button>
          </div>
        </form>

        {/* Quick Greenhouse Chips */}
        {source === 'greenhouse' && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-zinc-500">Quick boards:</span>
            {POPULAR_GREENHOUSE_BOARDS.map((slug) => (
              <button
                key={slug}
                type="button"
                onClick={() => setCompanySlug(slug)}
                className={`text-[11px] px-2.5 py-0.5 rounded-lg border transition capitalize ${
                  companySlug === slug
                    ? 'bg-zinc-900 border-zinc-900 text-white font-medium'
                    : 'bg-zinc-50 border-zinc-200 text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100'
                }`}
              >
                {slug}
              </button>
            ))}
          </div>
        )}

        {/* Direct URL Import */}
        <form onSubmit={handleImportUrl} className="pt-3 border-t border-zinc-200 flex flex-col sm:flex-row gap-2">
          <div className="flex-1 min-w-0 relative">
            <Link2 className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-2.5" />
            <input
              type="url"
              placeholder="Paste a Greenhouse or Lever job URL to import..."
              value={importUrl}
              onChange={(e) => setImportUrl(e.target.value)}
              className="w-full bg-white border border-zinc-300 rounded-xl pl-8 pr-3 py-2 text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-900"
            />
          </div>
          <button
            type="submit"
            disabled={importing || !importUrl.trim()}
            className="w-full sm:w-auto px-4 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 border border-zinc-200 text-xs font-medium flex items-center justify-center gap-1.5 transition disabled:opacity-40"
          >
            {importing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BookmarkPlus className="w-3.5 h-3.5 text-emerald-600" />}
            <span>Import URL</span>
          </button>
        </form>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
            {error}
          </div>
        )}
      </div>

      {/* Two-Column: Search Results vs Saved Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-900">
              Discovered Roles ({results.length})
            </h3>
          </div>

          {results.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-8 text-center text-xs text-zinc-500">
              Click <strong>Fetch Latest</strong> above to pull newest jobs matching your freshness filter (if 0 appear for Last 24h, switch to Last 3 days or Any time).
            </div>
          ) : (
            <div className="space-y-3">
              {results.map((job) => {
                const ageLabel = formatRelativeTime(job.postedAt, nowMs);
                return (
                  <div
                    key={job.id}
                    className="bg-white border border-zinc-200 rounded-2xl p-4 space-y-2.5 hover:border-zinc-300 shadow-2xs transition"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h4 className="font-semibold text-sm text-zinc-900">{job.title}</h4>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500 mt-1">
                          <span className="flex items-center gap-1 text-zinc-800 font-medium">
                            <Building2 className="w-3.5 h-3.5 text-zinc-500" /> {job.company}
                          </span>
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-zinc-400" /> {job.location}
                          </span>
                          {ageLabel && (
                            <span className="flex items-center gap-1 text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded text-[10px] font-medium">
                              <Clock className="w-3 h-3" /> {ageLabel}
                            </span>
                          )}
                          <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-600 border border-zinc-200">
                            {job.source}
                          </span>
                        </div>
                      </div>

                      <a
                        href={job.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-zinc-400 hover:text-zinc-900 p-1.5 rounded-lg hover:bg-zinc-100"
                        title="Open original posting"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    </div>

                    <p className="text-xs text-zinc-600 line-clamp-2 leading-relaxed">
                      {job.description}
                    </p>

                    <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onAutoPrepareJob(job)}
                        className="w-full sm:w-auto px-3 py-2 sm:py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium flex items-center justify-center gap-1.5 transition"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Auto-Prepare Tailored Resume & Email</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveToQueue(job)}
                        className="w-full sm:w-auto px-3 py-2 sm:py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 border border-zinc-200 text-xs font-medium flex items-center justify-center gap-1.5 transition"
                      >
                        <BookmarkPlus className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Queue</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Saved Queue (5 cols) */}
        <div className="lg:col-span-5 space-y-3">
          <h3 className="text-sm font-semibold text-zinc-900">
            Saved Job Queue ({queue.length})
          </h3>

          {queue.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-6 text-center text-xs text-zinc-500">
              Your saved jobs queue is empty. Import a Greenhouse/Lever URL or queue jobs from the left.
            </div>
          ) : (
            <div className="space-y-2.5">
              {queue.map((job) => (
                <div
                  key={job.id}
                  className="bg-white border border-zinc-200 rounded-xl p-3.5 space-y-2 shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-xs text-zinc-900">{job.title}</div>
                      <div className="text-[11px] text-zinc-500">
                        {job.company} • {job.location}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveFromQueue(job.id)}
                      className="text-zinc-400 hover:text-rose-600 p-1"
                      title="Remove from queue"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onAutoPrepareJob(job)}
                      className="flex-1 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium flex items-center justify-center gap-1.5 transition"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Auto-Prepare</span>
                    </button>
                    <a
                      href={job.url}
                      target="_blank"
                      rel="noreferrer"
                      className="px-2.5 py-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-700 border border-zinc-200 text-xs"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
