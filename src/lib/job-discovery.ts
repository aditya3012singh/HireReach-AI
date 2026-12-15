import { DiscoveredJob } from '@/types';

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|br)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Sorts jobs newest-first by postedAt and optionally filters to jobs posted within maxAgeHours.
 */
function sortAndFilterJobs(
  jobs: DiscoveredJob[],
  maxAgeHours?: number,
  limit = 20
): DiscoveredJob[] {
  const cutoff =
    maxAgeHours && maxAgeHours > 0
      ? Date.now() - maxAgeHours * 60 * 60 * 1000
      : null;

  return jobs
    .filter((job) => {
      if (!cutoff) return true;
      if (!job.postedAt) return false;
      const ts = new Date(job.postedAt).getTime();
      return !Number.isNaN(ts) && ts >= cutoff;
    })
    .sort((a, b) => {
      const ta = a.postedAt ? new Date(a.postedAt).getTime() : 0;
      const tb = b.postedAt ? new Date(b.postedAt).getTime() : 0;
      return (Number.isNaN(tb) ? 0 : tb) - (Number.isNaN(ta) ? 0 : ta);
    })
    .slice(0, limit);
}

export async function fetchGreenhouseBoard(
  boardSlug: string,
  keyword?: string,
  maxAgeHours?: number
): Promise<DiscoveredJob[]> {
  const slug = boardSlug.trim().toLowerCase();
  const res = await fetch(
    `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}/jobs?content=true`,
    { next: { revalidate: 0 } }
  );
  if (!res.ok) {
    throw new Error(`Greenhouse board "${slug}" not found (HTTP ${res.status}).`);
  }
  const data = await res.json();
  const jobs = (data.jobs || []) as Array<{
    id: number;
    title: string;
    location?: { name?: string };
    absolute_url: string;
    content?: string;
    updated_at?: string;
  }>;

  const kw = keyword?.trim().toLowerCase() || '';
  const filtered = kw
    ? jobs.filter(
        (j) =>
          j.title.toLowerCase().includes(kw) ||
          (j.content || '').toLowerCase().includes(kw)
      )
    : jobs;

  const mapped: DiscoveredJob[] = filtered.map((j) => ({
    id: `gh_${slug}_${j.id}`,
    title: j.title,
    company: slug.charAt(0).toUpperCase() + slug.slice(1),
    location: j.location?.name || 'Remote / Hybrid',
    url: j.absolute_url,
    source: 'greenhouse',
    description: stripHtml(j.content || '').slice(0, 4000),
    postedAt: j.updated_at,
    companyDomain: `${slug}.com`,
  }));

  return sortAndFilterJobs(mapped, maxAgeHours, 20);
}

export async function fetchLeverBoard(
  companySlug: string,
  keyword?: string,
  maxAgeHours?: number
): Promise<DiscoveredJob[]> {
  const slug = companySlug.trim().toLowerCase();
  const res = await fetch(
    `https://api.lever.co/v0/postings/${encodeURIComponent(slug)}?mode=json`,
    { next: { revalidate: 0 } }
  );
  if (!res.ok) {
    throw new Error(`Lever board "${slug}" not found (HTTP ${res.status}).`);
  }
  const jobs = (await res.json()) as Array<{
    id: string;
    text: string;
    categories?: { location?: string; team?: string };
    hostedUrl: string;
    descriptionPlain?: string;
    lists?: Array<{ text: string; content: string }>;
    createdAt?: number;
  }>;

  const kw = keyword?.trim().toLowerCase() || '';
  const filtered = kw
    ? jobs.filter(
        (j) =>
          j.text.toLowerCase().includes(kw) ||
          (j.descriptionPlain || '').toLowerCase().includes(kw)
      )
    : jobs;

  const mapped: DiscoveredJob[] = filtered.map((j) => {
    const extraLists = (j.lists || [])
      .map((l) => `${l.text}\n${stripHtml(l.content)}`)
      .join('\n\n');
    return {
      id: `lever_${slug}_${j.id}`,
      title: j.text,
      company: slug.charAt(0).toUpperCase() + slug.slice(1),
      location: j.categories?.location || 'Remote',
      url: j.hostedUrl,
      source: 'lever',
      description: `${j.descriptionPlain || ''}\n\n${extraLists}`.trim().slice(0, 4000),
      postedAt: j.createdAt ? new Date(j.createdAt).toISOString() : undefined,
      tags: j.categories?.team ? [j.categories.team] : [],
      companyDomain: `${slug}.com`,
    };
  });

  return sortAndFilterJobs(mapped, maxAgeHours, 20);
}

export async function fetchRemotiveJobs(
  keyword = 'node',
  maxAgeHours?: number
): Promise<DiscoveredJob[]> {
  const res = await fetch(
    `https://remotive.com/api/remote-jobs?search=${encodeURIComponent(keyword)}&limit=50`,
    { next: { revalidate: 0 } }
  );
  if (!res.ok) {
    throw new Error(`Remotive API returned HTTP ${res.status}`);
  }
  const data = await res.json();
  const jobs = (data.jobs || []) as Array<{
    id: number;
    title: string;
    company_name: string;
    candidate_required_location?: string;
    url: string;
    description?: string;
    publication_date?: string;
    tags?: string[];
  }>;

  const mapped: DiscoveredJob[] = jobs.map((j) => ({
    id: `remotive_${j.id}`,
    title: j.title,
    company: j.company_name,
    location: j.candidate_required_location || 'Remote',
    url: j.url,
    source: 'remotive',
    description: stripHtml(j.description || '').slice(0, 4000),
    postedAt: j.publication_date,
    tags: (j.tags || []).slice(0, 4),
  }));

  return sortAndFilterJobs(mapped, maxAgeHours, 20);
}

export async function importJobFromUrl(rawUrl: string): Promise<DiscoveredJob> {
  const parsed = new URL(rawUrl.trim());
  const host = parsed.hostname.toLowerCase();
  const parts = parsed.pathname.split('/').filter(Boolean);

  if (host.includes('greenhouse.io') && parts.length >= 3 && parts[1] === 'jobs') {
    const slug = parts[0];
    const jobId = parts[2];
    const res = await fetch(
      `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}/jobs/${encodeURIComponent(jobId)}`
    );
    if (!res.ok) throw new Error('Could not fetch that Greenhouse job posting.');
    const j = await res.json();
    return {
      id: `gh_${slug}_${j.id}`,
      title: j.title,
      company: slug.charAt(0).toUpperCase() + slug.slice(1),
      location: j.location?.name || 'Remote',
      url: j.absolute_url || rawUrl,
      source: 'greenhouse',
      description: stripHtml(j.content || '').slice(0, 4500),
      postedAt: j.updated_at,
      companyDomain: `${slug}.com`,
      queued: true,
    };
  }

  if (host.includes('lever.co') && parts.length >= 2) {
    const slug = parts[0];
    const jobId = parts[1];
    const res = await fetch(
      `https://api.lever.co/v0/postings/${encodeURIComponent(slug)}/${encodeURIComponent(jobId)}`
    );
    if (!res.ok) throw new Error('Could not fetch that Lever job posting.');
    const j = await res.json();
    const extraLists = ((j.lists || []) as Array<{ text: string; content: string }>)
      .map((l) => `${l.text}\n${stripHtml(l.content)}`)
      .join('\n\n');
    return {
      id: `lever_${slug}_${j.id}`,
      title: j.text,
      company: slug.charAt(0).toUpperCase() + slug.slice(1),
      location: j.categories?.location || 'Remote',
      url: j.hostedUrl || rawUrl,
      source: 'lever',
      description: `${j.descriptionPlain || ''}\n\n${extraLists}`.trim().slice(0, 4500),
      postedAt: j.createdAt ? new Date(j.createdAt).toISOString() : undefined,
      companyDomain: `${slug}.com`,
      queued: true,
    };
  }

  throw new Error(
    'Direct URL import currently supports public Greenhouse (boards.greenhouse.io / job-boards.greenhouse.io) and Lever (jobs.lever.co) URLs. For LinkedIn posts, use the Hiring Post Parser below.'
  );
}
