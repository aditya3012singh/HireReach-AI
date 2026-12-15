import { NextRequest, NextResponse } from 'next/server';
import { requireAppAuth } from '@/lib/auth';
import {
  fetchGreenhouseBoard,
  fetchLeverBoard,
  fetchRemotiveJobs,
  importJobFromUrl,
} from '@/lib/job-discovery';
import { getQueuedJobs, saveQueuedJobs } from '@/lib/storage';
import { DiscoveredJob } from '@/types';

export async function GET(req: NextRequest) {
  const authErr = requireAppAuth(req);
  if (authErr) return authErr;

  try {
    const source = req.nextUrl.searchParams.get('source');
    const query = req.nextUrl.searchParams.get('q') || '';
    const company = req.nextUrl.searchParams.get('company') || '';
    const maxAgeParam = req.nextUrl.searchParams.get('maxAgeHours');
    const maxAgeHours = maxAgeParam ? Number(maxAgeParam) : undefined;

    if (!source || source === 'queue') {
      const jobs = await getQueuedJobs();
      return NextResponse.json({ jobs });
    }

    if (source === 'greenhouse') {
      if (!company) {
        return NextResponse.json({ error: 'Enter a Greenhouse company slug (e.g. stripe, figma, vercel).' }, { status: 400 });
      }
      const jobs = await fetchGreenhouseBoard(company, query, maxAgeHours);
      return NextResponse.json({ jobs });
    }

    if (source === 'lever') {
      if (!company) {
        return NextResponse.json({ error: 'Enter a Lever company slug (e.g. netflix, spotify).' }, { status: 400 });
      }
      const jobs = await fetchLeverBoard(company, query, maxAgeHours);
      return NextResponse.json({ jobs });
    }

    if (source === 'remotive') {
      const jobs = await fetchRemotiveJobs(query || 'software engineer', maxAgeHours);
      return NextResponse.json({ jobs });
    }

    return NextResponse.json({ error: 'Unsupported job source' }, { status: 400 });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to fetch jobs';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function POST(req: NextRequest) {
  const authErr = requireAppAuth(req);
  if (authErr) return authErr;

  try {
    const body = await req.json();

    let jobToSave: DiscoveredJob;
    if (body.importUrl) {
      jobToSave = await importJobFromUrl(body.importUrl);
    } else if (body.job) {
      jobToSave = { ...body.job, queued: true };
    } else {
      return NextResponse.json({ error: 'Provide importUrl or job payload' }, { status: 400 });
    }

    const existing = await getQueuedJobs();
    const deduped = existing.filter((j) => j.id !== jobToSave.id);
    const updated = [jobToSave, ...deduped];
    await saveQueuedJobs(updated);

    return NextResponse.json({ job: jobToSave, queue: updated });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to import/save job';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  const authErr = requireAppAuth(req);
  if (authErr) return authErr;

  try {
    const id = req.nextUrl.searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Missing id' }, { status: 400 });
    }
    const existing = await getQueuedJobs();
    const updated = existing.filter((j) => j.id !== id);
    await saveQueuedJobs(updated);
    return NextResponse.json({ queue: updated });
  } catch (error: unknown) {
    console.error('Error deleting queued job:', error);
    return NextResponse.json({ error: 'Failed to delete job' }, { status: 500 });
  }
}
