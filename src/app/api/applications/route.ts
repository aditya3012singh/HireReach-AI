import { NextRequest, NextResponse } from 'next/server';
import { ApplicationStatus } from '@/types';
import { requireAppAuth } from '@/lib/auth';
import { getApplications, saveApplications } from '@/lib/storage';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-hirereach-key',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  const authErr = requireAppAuth(req, CORS_HEADERS);
  if (authErr) return authErr;

  try {
    const applications = await getApplications();
    return NextResponse.json({ applications }, { headers: CORS_HEADERS });
  } catch (error: unknown) {
    console.error('Error reading applications:', error);
    return NextResponse.json(
      { error: 'Failed to load applications' },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const authErr = requireAppAuth(req);
  if (authErr) return authErr;

  try {
    const body = (await req.json()) as { id: string; status: ApplicationStatus };
    const applications = await getApplications();
    const updated = applications.map((app) =>
      app.id === body.id ? { ...app, status: body.status } : app
    );
    await saveApplications(updated);
    return NextResponse.json({ applications: updated });
  } catch (error: unknown) {
    console.error('Error updating application:', error);
    return NextResponse.json({ error: 'Failed to update application' }, { status: 500 });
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
    const applications = await getApplications();
    const updated = applications.filter((app) => app.id !== id);
    await saveApplications(updated);
    return NextResponse.json({ applications: updated });
  } catch (error: unknown) {
    console.error('Error deleting application:', error);
    return NextResponse.json({ error: 'Failed to delete application' }, { status: 500 });
  }
}
